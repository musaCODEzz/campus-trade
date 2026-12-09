from django.urls import path
from .api_views import (
    MpesaCallbackAPIView,
    SemesterPassSTKPushAPIView,
    STKPushAPIView,
    TransactionStatusAPIView,
)

urlpatterns = [
    path('stk-push/', STKPushAPIView.as_view(), name='mpesa_stk_push'),
    path('semester-pass/', SemesterPassSTKPushAPIView.as_view(), name='mpesa_semester_pass'),
    path('callback/', MpesaCallbackAPIView.as_view(), name='mpesa_callback'),
    path('status/<str:checkout_request_id>/', TransactionStatusAPIView.as_view(), name='mpesa_status'),
]
