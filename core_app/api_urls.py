from django.urls import path
from .api_views import (
    AdminDashboardAPIView,
    AdminDeleteMessageAPIView,
    AdminSettlePayoutAPIView,
    AdminToggleUserActiveAPIView,
)

urlpatterns = [
    path('dashboard/', AdminDashboardAPIView.as_view(), name='api_admin_dashboard'),
    path('users/<int:pk>/toggle-active/', AdminToggleUserActiveAPIView.as_view(), name='api_admin_toggle_user'),
    path('messages/<int:pk>/', AdminDeleteMessageAPIView.as_view(), name='api_admin_delete_message'),
    path('transactions/<int:pk>/settle/', AdminSettlePayoutAPIView.as_view(), name='api_admin_settle_payout'),
]
