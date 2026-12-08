from django.contrib import admin
from .models import MpesaTransaction
# Register your models here.
@admin.register(MpesaTransaction)
class MpesaTransactionAdmin(admin.ModelAdmin):
    list_display = ('product', 'seller', 'buyer_phone', 'amount', 'status', 'mpesa_receipt_number', 'created_at')
    list_filter = ('status', 'created_at')
    search_fields = ('buyer_phone', 'checkout_request_id', 'mpesa_receipt_number')