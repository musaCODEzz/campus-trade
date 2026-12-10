from django.contrib import admin
from .models import SellerProfile


@admin.register(SellerProfile)
class SellerProfileAdmin(admin.ModelAdmin):
    list_display = ('user', 'total_listings_created', 'pass_expires_at', 'has_active_pass', 'updated_at')
    search_fields = ('user__username', 'user__email')
