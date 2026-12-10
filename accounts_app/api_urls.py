from django.urls import path
from rest_framework_simplejwt.views import (
    TokenObtainPairView,
    TokenRefreshView,
)
from . import api_views

urlpatterns = [
    path('register/', api_views.RegisterAPIView.as_view(), name='api_register'),
    path('login/', TokenObtainPairView.as_view(), name='api_login'),
    path('token/refresh/', TokenRefreshView.as_view(), name='api_token_refresh'),
    path('user/', api_views.CurrentUserAPIView.as_view(), name='api_current_user'),
    path(
        'password-reset/request/',
        api_views.PasswordResetRequestAPIView.as_view(),
        name='api_password_reset_request',
    ),
    path(
        'password-reset/confirm/',
        api_views.PasswordResetConfirmAPIView.as_view(),
        name='api_password_reset_confirm',
    ),
]
