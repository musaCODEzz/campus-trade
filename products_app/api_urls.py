from django.urls import path
from . import api_views

urlpatterns = [
    path('', api_views.ProductListCreateView.as_view(), name='api_product_list'),
    path('mine/', api_views.MyProductsListView.as_view(), name='api_my_products'),
    path('<int:pk>/', api_views.ProductDetailView.as_view(), name='api_product_detail'),
]
