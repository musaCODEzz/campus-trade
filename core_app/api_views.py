from datetime import timedelta
from decimal import Decimal
from zoneinfo import ZoneInfo

from django.contrib.auth.models import User
from django.db.models import Count, Sum
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from payments_app.models import MpesaTransaction
from products_app.models import Product
from products_app.serializers import ProductSerializer
from .models import ContactMessage


CATEGORY_LABELS = {
    'textbooks': 'Textbooks',
    'electronics': 'Electronics',
    'hostel': 'Hostel',
    'appliances': 'Kitchen',
    'fashion': 'Fashion',
    'other': 'Other',
}

CHANNEL_LABELS = {
    'DIRECT': 'Direct Seller',
    'CART': 'Campus Cart',
    'CHATBOT': 'CampusBot AI',
}

HIGH_PRICE_OUTLIER_THRESHOLD = Decimal('150000.00')


class AdminDashboardAPIView(APIView):
    """
    GET /api/admin/dashboard/
    Staff-only telemetry endpoint returning KPIs, interactive chart series,
    smart outlier moderation flags, live activity timeline, and full records.
    """
    permission_classes = [permissions.IsAdminUser]

    def get(self, request):
        products_list = list(
            Product.objects.prefetch_related('images')
            .select_related('seller')
            .order_by('-created_at')
        )
        products_data = ProductSerializer(
            products_list, many=True, context={'request': request}
        ).data

        users_list = list(
            User.objects.annotate(listing_count=Count('products')).order_by('-date_joined')
        )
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
            for u in users_list
        ]

        messages_data = list(
            ContactMessage.objects.order_by('-created_at').values(
                'id', 'name', 'email', 'message', 'created_at'
            )
        )

        transactions_list = list(
            MpesaTransaction.objects.select_related('product', 'seller', 'buyer')
            .prefetch_related('items')
            .order_by('-created_at')
        )
        transactions_data = []
        for t in transactions_list:
            linked_items = list(t.items.all())
            items_count = len(linked_items) if linked_items else (1 if t.product_id else 0)
            if t.product:
                product_title = t.product.title
            elif linked_items:
                product_title = (
                    linked_items[0].title
                    if len(linked_items) == 1
                    else f'Cart Order ({len(linked_items)} items)'
                )
            else:
                product_title = 'Campus Order'

            transactions_data.append({
                'id': t.id,
                'product_id': t.product_id,
                'product_title': product_title,
                'seller': t.seller.username,
                'buyer': t.buyer.username if t.buyer else None,
                'buyer_phone': t.buyer_phone,
                'amount': str(t.amount),
                'status': t.status,
                'channel': t.channel,
                'items_count': items_count,
                'mpesa_receipt_number': t.mpesa_receipt_number,
                'result_desc': t.result_desc,
                'created_at': t.created_at,
            })

        paid_sum = (
            MpesaTransaction.objects.filter(status='PAID').aggregate(total=Sum('amount'))['total']
            or Decimal('0.00')
        )
        active_products = [p for p in products_list if not p.is_sold]
        sold_products = [p for p in products_list if p.is_sold]
        inventory_value = sum((p.price for p in active_products), Decimal('0.00'))

        paid_count = sum(1 for t in transactions_list if t.status == 'PAID')
        total_txns = len(transactions_list)
        conversion_rate = round((paid_count / total_txns) * 100, 1) if total_txns else 0.0

        # Category Breakdown (for Bar Chart)
        category_breakdown = []
        for code, label in CATEGORY_LABELS.items():
            cat_items = [p for p in products_list if p.category == code]
            cat_active = sum(1 for p in cat_items if not p.is_sold)
            cat_sold = sum(1 for p in cat_items if p.is_sold)
            cat_val = sum((p.price for p in cat_items if not p.is_sold), Decimal('0.00'))
            category_breakdown.append({
                'code': code,
                'label': label,
                'active': cat_active,
                'sold': cat_sold,
                'total': len(cat_items),
                'value': float(cat_val),
            })

        # M-Pesa Status Breakdown (for Donut Chart)
        payment_status_breakdown = []
        for status_key, status_label in [('PAID', 'Paid'), ('PENDING', 'Pending'), ('FAILED', 'Failed')]:
            matching = [t for t in transactions_list if t.status == status_key]
            payment_status_breakdown.append({
                'key': status_key,
                'name': status_label,
                'count': len(matching),
                'amount': float(sum((t.amount for t in matching), Decimal('0.00'))),
            })

        # Checkout Channel Attribution (Direct vs Cart vs CampusBot AI)
        channel_breakdown = []
        for ch_key, ch_label in CHANNEL_LABELS.items():
            matching = [t for t in transactions_list if t.channel == ch_key]
            channel_breakdown.append({
                'channel': ch_key,
                'label': ch_label,
                'count': len(matching),
                'paid_count': sum(1 for t in matching if t.status == 'PAID'),
                'amount': float(sum((t.amount for t in matching if t.status == 'PAID'), Decimal('0.00'))),
            })

        # 7-Day Activity Trend in Africa/Nairobi timezone (for Area Chart)
        nairobi_tz = ZoneInfo('Africa/Nairobi')
        today = timezone.now().astimezone(nairobi_tz).date()
        daily_map = {}
        daily_trend = []
        for offset in range(6, -1, -1):
            day = today - timedelta(days=offset)
            entry = {
                'date': day.isoformat(),
                'label': day.strftime('%b %d'),
                'listings': 0,
                'prompts': 0,
                'revenue': 0.0,
            }
            daily_map[day] = entry
            daily_trend.append(entry)

        for p in products_list:
            d = p.created_at.astimezone(nairobi_tz).date()
            if d in daily_map:
                daily_map[d]['listings'] += 1

        for t in transactions_list:
            d = t.created_at.astimezone(nairobi_tz).date()
            if d in daily_map:
                daily_map[d]['prompts'] += 1
                if t.status == 'PAID':
                    daily_map[d]['revenue'] += float(t.amount)

        # Smart Price-Outlier Moderation Guard
        flagged_listings = [
            {
                'id': p.id,
                'title': p.title,
                'price': str(p.price),
                'seller': p.seller.username,
                'category': p.category,
                'reason': f'Unusually high campus price (above Ksh {HIGH_PRICE_OUTLIER_THRESHOLD:,.0f})',
            }
            for p in active_products
            if p.price >= HIGH_PRICE_OUTLIER_THRESHOLD
        ]

        # Unified Chronological Live Activity Feed (top 10 events)
        raw_events = []
        for p in products_list[:8]:
            raw_events.append({
                'id': f'prod-{p.id}',
                'type': 'listing',
                'title': f'New listing: {p.title}',
                'subtitle': f'@{p.seller.username} · Ksh {p.price}',
                'timestamp': p.created_at,
            })
        for t in transactions_list[:8]:
            raw_events.append({
                'id': f'txn-{t.id}',
                'type': 'payment',
                'title': f'M-Pesa {t.status} · Ksh {t.amount}',
                'subtitle': f'{CHANNEL_LABELS.get(t.channel, t.channel)} · {t.buyer_phone}',
                'timestamp': t.created_at,
            })
        for u in users_list[:6]:
            raw_events.append({
                'id': f'user-{u.id}',
                'type': 'signup',
                'title': f'Student joined: @{u.username}',
                'subtitle': u.email or 'Campus account',
                'timestamp': u.date_joined,
            })
        for m in messages_data[:5]:
            raw_events.append({
                'id': f'msg-{m["id"]}',
                'type': 'message',
                'title': f'Message from {m["name"]}',
                'subtitle': m['message'][:64] + ('...' if len(m['message']) > 64 else ''),
                'timestamp': m['created_at'],
            })
        raw_events.sort(key=lambda ev: ev['timestamp'], reverse=True)
        activity_feed = raw_events[:10]

        stats = {
            'total_users': len(users_list),
            'active_products': len(active_products),
            'sold_products': len(sold_products),
            'total_messages': len(messages_data),
            'total_transactions': total_txns,
            'paid_revenue': f'{paid_sum:.2f}',
        }

        return Response({
            'stats': stats,
            'analytics': {
                'inventory_value': f'{inventory_value:.2f}',
                'conversion_rate': conversion_rate,
                'paid_count': paid_count,
                'category_breakdown': category_breakdown,
                'payment_status_breakdown': payment_status_breakdown,
                'channel_breakdown': channel_breakdown,
                'daily_trend': daily_trend,
                'flagged_listings': flagged_listings,
                'activity_feed': activity_feed,
            },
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
