from rest_framework import serializers
from .models import Product, ProductImage


class ProductImageSerializer(serializers.ModelSerializer):
    """
    Serializes uploaded product images with their full URL.
    """
    class Meta:
        model = ProductImage
        fields = ['id', 'image', 'uploaded_at']


class ProductSerializer(serializers.ModelSerializer):
    """
    Translates Product model instances into JSON and back.
    Includes all uploaded images for each product.
    """
    seller = serializers.ReadOnlyField(source='seller.username')
    seller_email = serializers.ReadOnlyField(source='seller.email')
    images = ProductImageSerializer(many=True, read_only=True)

    class Meta:
        model = Product
        fields = [
            'id',
            'title',
            'description',
            'price',
            'category',
            'condition',
            'seller',
            'seller_email',
            'is_sold',
            'created_at',
            'images',
        ]
        read_only_fields = ['id', 'seller', 'seller_email', 'created_at']

    def validate_price(self, value):
        if value <= 0:
            raise serializers.ValidationError('Price must be greater than Ksh 0.')
        return value
