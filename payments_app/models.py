from django.db import models
from django.contrib.auth.models import User
from products_app.models import Product


class MpesaTransaction(models.Model):
    STATUS_CHOICES = [
        ('PENDING', 'Pending'),
        ('PAID', 'Paid'),
        ('FAILED', 'Failed'),
    ]
    CHANNEL_CHOICES = [
        ('DIRECT', 'Direct'),
        ('CART', 'Cart'),
        ('CHATBOT', 'CampusBot'),
        ('PASS', 'Semester Pass'),
    ]
    PAYOUT_STATUS_CHOICES = [
        ('NOT_REQUIRED', 'Platform Revenue'),
        ('PENDING', 'Pending Payout'),
        ('SETTLED', 'Settled to Seller'),
    ]

    product = models.ForeignKey(
        Product,
        on_delete=models.CASCADE,
        related_name='transactions',
        null=True,
        blank=True,
    )
    items = models.ManyToManyField(Product, blank=True, related_name='mpesa_orders')
    seller = models.ForeignKey(User, on_delete=models.CASCADE, related_name='mpesa_requests')
    buyer = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='mpesa_purchases',
    )
    buyer_phone = models.CharField(max_length=15)
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    channel = models.CharField(max_length=20, choices=CHANNEL_CHOICES, default='DIRECT')
    payout_status = models.CharField(
        max_length=20,
        choices=PAYOUT_STATUS_CHOICES,
        default='PENDING',
    )
    merchant_request_id = models.CharField(max_length=100, blank=True)
    checkout_request_id = models.CharField(max_length=100, unique=True)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='PENDING')
    mpesa_receipt_number = models.CharField(max_length=50, blank=True, null=True)
    result_desc = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        if self.channel == 'PASS':
            label = f"Semester Pass (@{self.seller.username})"
        elif self.product:
            label = self.product.title
        else:
            label = f"Cart Order ({self.items.count()} items)"
        return f"{label} - {self.buyer_phone} ({self.status})"
