from decimal import Decimal
from django.shortcuts import get_object_or_404
from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from payments_app.models import MpesaTransaction
from payments_app.mpesa import format_kenyan_phone, initiate_stk_push
from .models import CartItem, Product
from .serializers import ProductSerializer


def serialize_cart_response(user, request):
    """
    Auto-prunes any sold items from the user's cart and returns a clean JSON payload.
    """
    CartItem.objects.filter(user=user, product__is_sold=True).delete()
    cart_qs = (
        CartItem.objects.filter(user=user, product__is_sold=False)
        .select_related('product', 'product__seller')
        .prefetch_related('product__images')
    )
    items = []
    total = Decimal('0.00')
    for ci in cart_qs:
        total += ci.product.price
        items.append({
            'id': ci.id,
            'added_at': ci.added_at,
            'product': ProductSerializer(ci.product, context={'request': request}).data,
        })

    return {
        'items': items,
        'count': len(items),
        'total': f'{total:.2f}',
    }


class CartAPIView(APIView):
    """
    GET    /api/cart/ -> Fetch current user's cart
    POST   /api/cart/ -> Add a product to cart ({ "product_id": 5 })
    DELETE /api/cart/ -> Clear entire cart
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        return Response(serialize_cart_response(request.user, request))

    def post(self, request):
        product_id = request.data.get('product_id')
        if not product_id:
            return Response(
                {'error': 'product_id is required.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        product = get_object_or_404(Product, pk=product_id)
        if product.is_sold:
            return Response(
                {'error': 'This item has already been sold.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        _, created = CartItem.objects.get_or_create(user=request.user, product=product)
        payload = serialize_cart_response(request.user, request)
        payload['added'] = created
        return Response(
            payload,
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )

    def delete(self, request):
        CartItem.objects.filter(user=request.user).delete()
        return Response(serialize_cart_response(request.user, request))


class CartItemRemoveAPIView(APIView):
    """
    DELETE /api/cart/<product_id>/ -> Remove a single product from cart
    """
    permission_classes = [permissions.IsAuthenticated]

    def delete(self, request, product_id):
        CartItem.objects.filter(user=request.user, product_id=product_id).delete()
        return Response(serialize_cart_response(request.user, request))


class CartCheckoutAPIView(APIView):
    """
    POST /api/cart/checkout/
    Initiates a single M-Pesa STK Push for all unsold items in the user's cart.
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        phone_number = request.data.get('phone_number')
        channel = request.data.get('channel', 'CART')
        if channel not in ('CART', 'CHATBOT'):
            channel = 'CART'

        if not phone_number:
            return Response(
                {'error': 'Please enter your Safaricom M-Pesa phone number.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        CartItem.objects.filter(user=request.user, product__is_sold=True).delete()
        cart_items = list(
            CartItem.objects.filter(user=request.user, product__is_sold=False)
            .select_related('product', 'product__seller')
        )

        if not cart_items:
            return Response(
                {'error': 'Your cart is empty. Add an available item first.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        products = [ci.product for ci in cart_items]
        total_amount = sum((p.price for p in products), Decimal('0.00'))

        try:
            formatted_phone = format_kenyan_phone(phone_number)
            daraja_res = initiate_stk_push(
                phone=formatted_phone,
                amount=total_amount,
                account_reference=f'CT-CART-{request.user.id}',
                transaction_desc='Campus Cart',
            )
        except ValueError as err:
            return Response({'error': str(err)}, status=status.HTTP_400_BAD_REQUEST)
        except Exception as err:
            return Response(
                {'error': f'Failed to reach Safaricom: {err}'},
                status=status.HTTP_502_BAD_GATEWAY,
            )

        if daraja_res.get('ResponseCode') != '0':
            return Response(
                {'error': daraja_res.get('ResponseDescription', 'STK Push was rejected.')},
                status=status.HTTP_400_BAD_REQUEST,
            )

        primary_product = products[0]
        transaction = MpesaTransaction.objects.create(
            product=primary_product if len(products) == 1 else None,
            seller=primary_product.seller,
            buyer=request.user,
            buyer_phone=formatted_phone,
            amount=total_amount,
            channel=channel,
            merchant_request_id=daraja_res.get('MerchantRequestID', ''),
            checkout_request_id=daraja_res['CheckoutRequestID'],
            status='PENDING',
            result_desc=daraja_res.get('CustomerMessage', ''),
        )
        transaction.items.set(products)

        return Response(
            {
                'transaction_id': transaction.id,
                'checkout_request_id': transaction.checkout_request_id,
                'amount': f'{total_amount:.2f}',
                'item_count': len(products),
                'phone': formatted_phone,
                'customer_message': daraja_res.get(
                    'CustomerMessage', 'Check your phone to enter your M-Pesa PIN.'
                ),
            },
            status=status.HTTP_201_CREATED,
        )
