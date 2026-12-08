from rest_framework import permissions


class IsSellerOrReadOnly(permissions.BasePermission):
    """
    Allows anyone to view a product, but only the product seller (or staff)
    can update or delete it.
    """

    def has_object_permission(self, request, view, obj):
        if request.method in permissions.SAFE_METHODS:
            return True
        return obj.seller == request.user or request.user.is_staff
