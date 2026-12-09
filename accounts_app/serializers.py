from rest_framework import serializers
from django.contrib.auth.models import User
from .models import get_seller_quota_status


class UserSerializer(serializers.ModelSerializer):
    """
    Serializes user profile info including admin flag and live listing quota.
    """
    quota = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = ['id', 'username', 'email', 'is_staff', 'quota']

    def get_quota(self, obj):
        return get_seller_quota_status(obj)


class RegisterSerializer(serializers.ModelSerializer):
    """
    Handles student registration via the API.
    Ensures passwords are saved securely using create_user.
    """
    password = serializers.CharField(write_only=True, min_length=6)

    class Meta:
        model = User
        fields = ['id', 'username', 'email', 'password']

    def validate_email(self, value):
        """Ensure email is unique across accounts."""
        if User.objects.filter(email=value).exists():
            raise serializers.ValidationError("An account with this email already exists.")
        return value

    def create(self, validated_data):
        """
        create_user hashes the password with PBKDF2 algorithm automatically!
        Never save raw passwords directly.
        """
        user = User.objects.create_user(
            username=validated_data['username'],
            email=validated_data.get('email', ''),
            password=validated_data['password']
        )
        return user
