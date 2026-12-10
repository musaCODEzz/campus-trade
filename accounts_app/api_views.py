from datetime import timedelta
import os
import secrets

from django.conf import settings
from django.contrib.auth.hashers import check_password, make_password
from django.contrib.auth.models import User
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.mail import send_mail
from django.db import transaction
from django.utils import timezone
from rest_framework import generics, permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import PasswordResetCode
from .serializers import RegisterSerializer, UserSerializer

RESET_CODE_TTL_MINUTES = 15
MAX_RESET_ATTEMPTS = 5
GENERIC_RESET_MSG = (
    'If an eligible student account matches that email, a 6-digit password reset code has been sent.'
)


class RegisterAPIView(generics.CreateAPIView):
    """
    POST /api/auth/register/
    Accepts: { "username": "...", "email": "...", "password": "..." }
    Creates the user and returns the new user data.
    """
    queryset = User.objects.all()
    permission_classes = [permissions.AllowAny]
    serializer_class = RegisterSerializer


class CurrentUserAPIView(generics.RetrieveAPIView):
    """
    GET /api/auth/user/
    Protected endpoint: returns profile info for the user whose token is attached.
    """
    serializer_class = UserSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_object(self):
        return self.request.user


class PasswordResetRequestAPIView(APIView):
    """
    POST /api/auth/password-reset/request/
    Generates and emails a 6-digit reset OTP for regular student accounts only.
    Admin and staff accounts (is_staff / is_superuser) are strictly excluded.
    """
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        email = (request.data.get('email') or '').strip().lower()
        if not email:
            return Response(
                {'error': 'Please enter your registered student email address.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if not settings.DEBUG and not os.getenv('EMAIL_HOST'):
            return Response(
                {
                    'error': (
                        'Email delivery is not configured on this server yet. '
                        'Please reach out via the Contact page for student account help.'
                    )
                },
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        user = User.objects.filter(email__iexact=email).first()

        # Strictly exclude missing, suspended, staff, and superuser accounts
        # while returning a generic 200 to prevent admin account enumeration.
        if not user or not user.is_active or user.is_staff or user.is_superuser:
            return Response({'message': GENERIC_RESET_MSG})

        raw_code = str(secrets.randbelow(900000) + 100000)
        expires_at = timezone.now() + timedelta(minutes=RESET_CODE_TTL_MINUTES)

        with transaction.atomic():
            PasswordResetCode.objects.filter(user=user, used=False).update(used=True)
            PasswordResetCode.objects.create(
                user=user,
                code_hash=make_password(raw_code),
                expires_at=expires_at,
            )

        try:
            send_mail(
                subject='CampusTrade Password Reset Code',
                message=(
                    f"Hi @{user.username},\n\n"
                    f"Your CampusTrade 6-digit password reset code is: {raw_code}\n\n"
                    f"This code expires in {RESET_CODE_TTL_MINUTES} minutes. "
                    "If you did not request a password reset, you can safely ignore this email."
                ),
                from_email=settings.DEFAULT_FROM_EMAIL,
                recipient_list=[user.email],
                fail_silently=False,
            )
        except Exception:
            PasswordResetCode.objects.filter(user=user, used=False).update(used=True)
            return Response(
                {'error': 'Could not send reset email right now. Please try again later.'},
                status=status.HTTP_502_BAD_GATEWAY,
            )

        payload = {'message': GENERIC_RESET_MSG}
        if settings.DEBUG:
            payload['dev_code'] = raw_code
        return Response(payload)


class PasswordResetConfirmAPIView(APIView):
    """
    POST /api/auth/password-reset/confirm/
    Verifies a student's 6-digit reset OTP and updates their password.
    Explicitly refuses staff and superuser accounts.
    """
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        email = (request.data.get('email') or '').strip().lower()
        code = (request.data.get('code') or '').strip()
        new_password = request.data.get('new_password') or ''

        if not email or not code or not new_password:
            return Response(
                {'error': 'Email, 6-digit code, and new password are required.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        user = User.objects.filter(email__iexact=email).first()
        if user and (user.is_staff or user.is_superuser):
            return Response(
                {'error': 'Admin and staff accounts cannot be reset through the public portal.'},
                status=status.HTTP_403_FORBIDDEN,
            )

        if not user or not user.is_active:
            return Response(
                {'error': 'Invalid or expired reset code.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if len(new_password) < 6:
            return Response(
                {'error': 'Password must be at least 6 characters long.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            validate_password(new_password, user=user)
        except DjangoValidationError as err:
            return Response(
                {'error': ' '.join(err.messages)},
                status=status.HTTP_400_BAD_REQUEST,
            )

        with transaction.atomic():
            reset_obj = (
                PasswordResetCode.objects.select_for_update()
                .filter(user=user, used=False)
                .order_by('-created_at')
                .first()
            )

            if not reset_obj or reset_obj.is_expired:
                if reset_obj and not reset_obj.used:
                    reset_obj.used = True
                    reset_obj.save(update_fields=['used'])
                return Response(
                    {'error': 'Invalid or expired reset code. Please request a new one.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            if reset_obj.attempts >= MAX_RESET_ATTEMPTS:
                reset_obj.used = True
                reset_obj.save(update_fields=['used'])
                return Response(
                    {'error': 'Too many incorrect attempts. Please request a new reset code.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            if not check_password(code, reset_obj.code_hash):
                reset_obj.attempts += 1
                if reset_obj.attempts >= MAX_RESET_ATTEMPTS:
                    reset_obj.used = True
                reset_obj.save(update_fields=['attempts', 'used'])
                return Response(
                    {'error': 'Incorrect reset code. Please check and try again.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            user.set_password(new_password)
            user.save(update_fields=['password'])
            PasswordResetCode.objects.filter(user=user, used=False).update(used=True)

        return Response({'message': 'Password reset successful! You can now log in with your new password.'})
