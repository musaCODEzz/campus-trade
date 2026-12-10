from django.contrib import admin
from .models import PasswordResetCode, SellerProfile


@admin.register(SellerProfile)
class SellerProfileAdmin(admin.ModelAdmin):
    list_display = ('user', 'total_listings_created', 'pass_expires_at', 'has_active_pass', 'updated_at')
    search_fields = ('user__username', 'user__email')


@admin.register(PasswordResetCode)
class PasswordResetCodeAdmin(admin.ModelAdmin):
    list_display = ('user', 'attempts', 'used', 'expires_at', 'created_at')
    list_filter = ('used', 'created_at')
    search_fields = ('user__username', 'user__email')
