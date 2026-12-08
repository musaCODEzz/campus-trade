from decimal import Decimal
from django.contrib.auth.models import User
from django.db.models import Count, Sum
from django.shortcuts import get_object_or_404
from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from payments_app.models import MpesaTransaction
from products_app.models import Product
from products_app.serializers import ProductSerializer
from .models import ContactMessage


class AdminDashboardAPIView(APIView):
    """
    GET /api/admin/dashboard/
    Staff-only endpoint returning marketplace metrics, listings, users,
    contact messages, and M-Pesa payment records.
    """
    permission_classes = [permissions.IsAdminUser]

    def get(self, request):
        products_qs = (
            Product.objects.prefetch_related('images')
            .select_related('seller')
            .order_by('-created_at')
        )
        products_data = ProductSerializer(
            products_qs, many=True, context={'request': request}
        ).data

        users_qs = User.objects.annotate(listing_count=Count('products')).order_by('-date_joined')
        users_data = [
            {
                'id': u.id,
                'username': u.username,
                'email': u.email,
                'is_staff': u.is_staff,
                'is_active': u.is_active,
                'date_joined': u.date_joined,
                'listing_count': u.listing_count,
            }
            for u in users_qs
        ]

        messages_data = list(
            ContactMessage.objects.order_by('-created_at').values(
                'id', 'name', 'email', 'message', 'created_at'
            )
        )

        transactions_qs = MpesaTransaction.objects.select_related('product', 'seller').order_by('-created_at')
        transactions_data = [
            {
                'id': t.id,
                'product_id': t.product_id,
                'product_title': t.product.title,
                'seller': t.seller.username,
                'buyer_phone': t.buyer_phone,
                'amount': str(t.amount),
                'status': t.status,
                'mpesa_receipt_number': t.mpesa_receipt_number,
                'result_desc': t.result_desc,
                'created_at': t.created_at,
            }
            for t in transactions_qs
        ]

        paid_sum = (
            MpesaTransaction.objects.filter(status='PAID').aggregate(total=Sum('amount'))['total']
            or Decimal('0.00')
        )

        stats = {
            'total_users': users_qs.count(),
            'active_products': products_qs.filter(is_sold=False).count(),
            'sold_products': products_qs.filter(is_sold=True).count(),
            'total_messages': len(messages_data),
            'total_transactions': len(transactions_data),
            'paid_revenue': str(paid_sum),
        }

        return Response({
            'stats': stats,
            'products': products_data,
            'users': users_data,
            'messages': messages_data,
            'transactions': transactions_data,
        })


class AdminToggleUserActiveAPIView(APIView):
    """
    PATCH /api/admin/users/<pk>/toggle-active/
    Allows staff to suspend or reactivate a student account.
    """
    permission_classes = [permissions.IsAdminUser]

    def patch(self, request, pk):
        target_user = get_object_or_404(User, pk=pk)

        if target_user == request.user:
            return Response(
                {'error': 'You cannot deactivate your own admin account.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        target_user.is_active = not target_user.is_active
        target_user.save(update_fields=['is_active'])

        return Response({
            'id': target_user.id,
            'username': target_user.username,
            'is_active': target_user.is_active,
        })


class AdminDeleteMessageAPIView(APIView):
    """
    DELETE /api/admin/messages/<pk>/
    Allows staff to delete a resolved contact message.
    """
    permission_classes = [permissions.IsAdminUser]

    def delete(self, request, pk):
        msg = get_object_or_404(ContactMessage, pk=pk)
        msg.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
