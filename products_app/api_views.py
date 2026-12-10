from PIL import Image, UnidentifiedImageError
from django.db import transaction
from rest_framework import generics, permissions, filters, serializers, status
from rest_framework.parsers import MultiPartParser, FormParser, JSONParser
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts_app.models import get_seller_quota_status, record_listing_created
from .models import Product, ProductImage
from .serializers import ProductSerializer
from .permissions import IsSellerOrReadOnly

MAX_IMAGES_PER_UPLOAD = 8
MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024


def validate_uploaded_images(files):
    """
    Validates uploaded photos before touching the database or storage backend
    so corrupt/non-image files fail atomically without consuming seller quota.
    """
    if len(files) > MAX_IMAGES_PER_UPLOAD:
        raise serializers.ValidationError({
            'images': f'You can upload at most {MAX_IMAGES_PER_UPLOAD} photos at a time.',
        })

    for uploaded in files:
        if uploaded.size > MAX_IMAGE_SIZE_BYTES:
            raise serializers.ValidationError({
                'images': f'"{uploaded.name}" exceeds the 5 MB per-photo limit.',
            })
        try:
            img = Image.open(uploaded)
            img.verify()
            uploaded.seek(0)
        except (UnidentifiedImageError, Exception):
            raise serializers.ValidationError({
                'images': f'"{uploaded.name}" is not a valid image file.',
            })


class ProductListCreateView(generics.ListCreateAPIView):
    """
    GET  /api/products/ -> List all unsold products (paginated, filterable, sortable)
    POST /api/products/ -> Create a new product with optional validated photos
    """
    serializer_class = ProductSerializer
    parser_classes = [MultiPartParser, FormParser, JSONParser]
    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = ['title', 'description', 'category']
    ordering_fields = ['price', 'created_at']

    def get_queryset(self):
        queryset = (
            Product.objects.filter(is_sold=False)
            .prefetch_related('images')
            .select_related('seller')
            .order_by('-created_at')
        )
        category = self.request.query_params.get('category')
        if category:
            queryset = queryset.filter(category=category)
        return queryset

    def get_permissions(self):
        if self.request.method == 'POST':
            return [permissions.IsAuthenticated()]
        return [permissions.AllowAny()]

    @transaction.atomic
    def create(self, request, *args, **kwargs):
        quota = get_seller_quota_status(request.user)
        if not quota['can_post']:
            return Response(
                {
                    'code': 'QUOTA_EXCEEDED',
                    'error': (
                        f"Free limit reached ({quota['listings_used']}/{quota['free_limit']} free listings used). "
                        f"Activate your Semester Pass (Ksh {quota['pass_price']} for 4 months) via M-Pesa to post more items."
                    ),
                    'quota': quota,
                },
                status=status.HTTP_402_PAYMENT_REQUIRED,
            )

        validate_uploaded_images(request.FILES.getlist('images'))
        return super().create(request, *args, **kwargs)

    def perform_create(self, serializer):
        product = serializer.save(seller=self.request.user)
        for image_file in self.request.FILES.getlist('images'):
            ProductImage.objects.create(product=product, image=image_file)
        record_listing_created(self.request.user)


class MyProductsListView(APIView):
    """
    GET /api/products/mine/
    Returns all listings created by the logged-in student (both active and sold)
    along with their live listing quota / Semester Pass status.
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        qs = (
            Product.objects.filter(seller=request.user)
            .prefetch_related('images')
            .select_related('seller')
            .order_by('-created_at')
        )
        all_items = list(qs)
        active_count = sum(1 for p in all_items if not p.is_sold)
        sold_count = sum(1 for p in all_items if p.is_sold)

        status_filter = request.query_params.get('status')
        if status_filter == 'active':
            filtered = [p for p in all_items if not p.is_sold]
        elif status_filter == 'sold':
            filtered = [p for p in all_items if p.is_sold]
        else:
            filtered = all_items

        data = ProductSerializer(filtered, many=True, context={'request': request}).data
        return Response({
            'products': data,
            'counts': {
                'total': len(all_items),
                'active': active_count,
                'sold': sold_count,
            },
            'quota': get_seller_quota_status(request.user),
        })


class ProductDetailView(generics.RetrieveUpdateDestroyAPIView):
    """
    GET    /api/products/5/ -> Get product #5 details
    PUT    /api/products/5/ -> Update product #5 (seller or staff)
    PATCH  /api/products/5/ -> Partially update product #5 (seller or staff)
    DELETE /api/products/5/ -> Delete product #5 (seller or staff)
    """
    queryset = Product.objects.prefetch_related('images').all()
    serializer_class = ProductSerializer
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get_permissions(self):
        if self.request.method in ['PUT', 'PATCH', 'DELETE']:
            return [permissions.IsAuthenticated(), IsSellerOrReadOnly()]
        return [permissions.AllowAny()]

    @transaction.atomic
    def update(self, request, *args, **kwargs):
        validate_uploaded_images(request.FILES.getlist('images'))
        return super().update(request, *args, **kwargs)

    def perform_update(self, serializer):
        product = serializer.save()

        # Delete any existing images marked for removal during edit
        delete_ids = (
            self.request.data.getlist('delete_image_ids')
            if hasattr(self.request.data, 'getlist')
            else self.request.data.get('delete_image_ids', [])
        )
        if delete_ids:
            valid_ids = [int(img_id) for img_id in delete_ids if str(img_id).isdigit()]
            if valid_ids:
                product.images.filter(id__in=valid_ids).delete()

        # Add any newly uploaded images
        for image_file in self.request.FILES.getlist('images'):
            ProductImage.objects.create(product=product, image=image_file)
