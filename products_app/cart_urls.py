from django.urls import path
from .cart_views import CartAPIView, CartCheckoutAPIView, CartItemRemoveAPIView

urlpatterns = [
    path('', CartAPIView.as_view(), name='api_cart'),
    path('checkout/', CartCheckoutAPIView.as_view(), name='api_cart_checkout'),
    path('<int:product_id>/', CartItemRemoveAPIView.as_view(), name='api_cart_remove'),
]
