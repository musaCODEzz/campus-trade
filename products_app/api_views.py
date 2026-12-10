from rest_framework import generics, permissions, filters, status
from rest_framework.parsers import MultiPartParser, FormParser, JSONParser
from rest_framework.response import Response
from accounts_app.models import get_seller_quota_status, record_listing_created
from .models import Product, ProductImage
from .serializers import ProductSerializer
from .permissions import IsSellerOrReadOnly


class ProductListCreateView(generics.ListCreateAPIView):
    """
    GET  /api/products/ -> List all unsold products (paginated)
    POST /api/products/ -> Create a new product with optional multiple images (must be logged in)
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
        return super().create(request, *args, **kwargs)

    def perform_create(self, serializer):
        product = serializer.save(seller=self.request.user)
        record_listing_created(self.request.user)
        for image_file in self.request.FILES.getlist('images'):
            ProductImage.objects.create(product=product, image=image_file)


class ProductDetailView(generics.RetrieveUpdateDestroyAPIView):
    """
    GET    /api/products/5/ -> Get product #5 details
    PUT    /api/products/5/ -> Update product #5 (seller only)
    PATCH  /api/products/5/ -> Partially update product #5 (seller only)
    DELETE /api/products/5/ -> Delete product #5 (seller only)
    """
    queryset = Product.objects.prefetch_related('images').all()
    serializer_class = ProductSerializer
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get_permissions(self):
        if self.request.method in ['PUT', 'PATCH', 'DELETE']:
            return [permissions.IsAuthenticated(), IsSellerOrReadOnly()]
        return [permissions.AllowAny()]

    def perform_update(self, serializer):
        product = serializer.save()

        # Delete any existing images marked for removal during edit
        delete_ids = self.request.data.getlist('delete_image_ids') if hasattr(self.request.data, 'getlist') else self.request.data.get('delete_image_ids', [])
        if delete_ids:
            valid_ids = [int(img_id) for img_id in delete_ids if str(img_id).isdigit()]
            if valid_ids:
                product.images.filter(id__in=valid_ids).delete()

        # Add any newly uploaded images
        for image_file in self.request.FILES.getlist('images'):
            ProductImage.objects.create(product=product, image=image_file)
