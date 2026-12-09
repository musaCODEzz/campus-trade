from django.contrib import admin
from .models import MpesaTransaction


@admin.register(MpesaTransaction)
class MpesaTransactionAdmin(admin.ModelAdmin):
    list_display = (
        'product',
        'channel',
        'seller',
        'buyer_phone',
        'amount',
        'status',
        'payout_status',
        'mpesa_receipt_number',
        'created_at',
    )
    list_filter = ('status', 'channel', 'payout_status', 'created_at')
    search_fields = ('buyer_phone', 'checkout_request_id', 'mpesa_receipt_number')
