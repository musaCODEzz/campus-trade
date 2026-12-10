from decimal import Decimal, InvalidOperation
from django.db import transaction as db_transaction
from django.shortcuts import get_object_or_404
from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts_app.models import SEMESTER_PASS_PRICE, SellerProfile, get_seller_quota_status
from products_app.models import CartItem, Product
from .models import MpesaTransaction
from .mpesa import format_kenyan_phone, initiate_stk_push


class STKPushAPIView(APIView):
    """
    POST /api/mpesa/stk-push/
    Seller enters buyer's M-Pesa number to prompt payment for their product.
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        product_id = request.data.get('product_id')
        phone_number = request.data.get('phone_number')

        if not product_id or not phone_number:
            return Response(
                {'error': 'Both product_id and phone_number are required.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        product = get_object_or_404(Product, id=product_id)

        if product.seller != request.user:
            return Response(
                {'error': 'Only the seller of this item can request payment.'},
                status=status.HTTP_403_FORBIDDEN,
            )

        if product.is_sold:
            return Response(
                {'error': 'This item has already been marked as sold.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            formatted_phone = format_kenyan_phone(phone_number)
            daraja_res = initiate_stk_push(
                phone=formatted_phone,
                amount=product.price,
                account_reference=f'CT-{product.id}',
                transaction_desc=f'Item {product.id}',
            )
        except ValueError as err:
            return Response({'error': str(err)}, status=status.HTTP_400_BAD_REQUEST)
        except Exception as err:
            return Response(
                {'error': f'Failed to reach Safaricom: {err}'},
                status=status.HTTP_502_BAD_GATEWAY,
            )

        if daraja_res.get('ResponseCode') != '0':
            return Response(
                {'error': daraja_res.get('ResponseDescription', 'STK Push was rejected.')},
                status=status.HTTP_400_BAD_REQUEST,
            )

        transaction = MpesaTransaction.objects.create(
            product=product,
            seller=request.user,
            buyer_phone=formatted_phone,
            amount=product.price,
            channel='DIRECT',
            payout_status='PENDING',
            merchant_request_id=daraja_res.get('MerchantRequestID', ''),
            checkout_request_id=daraja_res['CheckoutRequestID'],
            status='PENDING',
            result_desc=daraja_res.get('CustomerMessage', ''),
        )
        transaction.items.add(product)

        return Response(
            {
                'transaction_id': transaction.id,
                'checkout_request_id': transaction.checkout_request_id,
                'customer_message': daraja_res.get('CustomerMessage', 'Check phone to enter M-Pesa PIN.'),
            },
            status=status.HTTP_201_CREATED,
        )


class SemesterPassSTKPushAPIView(APIView):
    """
    POST /api/mpesa/semester-pass/
    Triggers a Ksh 150 M-Pesa STK Push to unlock unlimited active listings for 1 semester (4 months).
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        phone_number = request.data.get('phone_number')
        if not phone_number:
            return Response(
                {'error': 'Please enter your Safaricom M-Pesa phone number.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        profile, _ = SellerProfile.objects.get_or_create(user=request.user)
        if profile.has_active_pass:
            return Response(
                {'error': 'Your Semester Pass is already active.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            formatted_phone = format_kenyan_phone(phone_number)
            daraja_res = initiate_stk_push(
                phone=formatted_phone,
                amount=SEMESTER_PASS_PRICE,
                account_reference=f'CT-PASS-{request.user.id}',
                transaction_desc='Semester Pass',
            )
        except ValueError as err:
            return Response({'error': str(err)}, status=status.HTTP_400_BAD_REQUEST)
        except Exception as err:
            return Response(
                {'error': f'Failed to reach Safaricom: {err}'},
                status=status.HTTP_502_BAD_GATEWAY,
            )

        if daraja_res.get('ResponseCode') != '0':
            return Response(
                {'error': daraja_res.get('ResponseDescription', 'STK Push was rejected.')},
                status=status.HTTP_400_BAD_REQUEST,
            )

        transaction = MpesaTransaction.objects.create(
            product=None,
            seller=request.user,
            buyer=request.user,
            buyer_phone=formatted_phone,
            amount=SEMESTER_PASS_PRICE,
            channel='PASS',
            payout_status='NOT_REQUIRED',
            merchant_request_id=daraja_res.get('MerchantRequestID', ''),
            checkout_request_id=daraja_res['CheckoutRequestID'],
            status='PENDING',
            result_desc=daraja_res.get('CustomerMessage', ''),
        )

        return Response(
            {
                'transaction_id': transaction.id,
                'checkout_request_id': transaction.checkout_request_id,
                'amount': f'{SEMESTER_PASS_PRICE:.2f}',
                'customer_message': daraja_res.get(
                    'CustomerMessage',
                    'Check your phone to pay Ksh 150 and unlock your 4-month Semester Pass.',
                ),
            },
            status=status.HTTP_201_CREATED,
        )


class MpesaCallbackAPIView(APIView):
    """
    POST /api/mpesa/callback/
    Webhook called by Safaricom after user enters or cancels their M-Pesa PIN.
    Handles single-item orders, Cart/CampusBot orders, and Ksh 150 Semester Passes.
    """
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        stk_callback = request.data.get('Body', {}).get('stkCallback', {})
        checkout_request_id = stk_callback.get('CheckoutRequestID')
        result_code = stk_callback.get('ResultCode')
        result_desc = stk_callback.get('ResultDesc', '')

        if not checkout_request_id:
            return Response({'ResultCode': 0, 'ResultDesc': 'Ignored empty callback'})

        with db_transaction.atomic():
            transaction = (
                MpesaTransaction.objects.select_for_update()
                .filter(checkout_request_id=checkout_request_id)
                .first()
            )

            if not transaction:
                return Response({'ResultCode': 0, 'ResultDesc': 'Transaction not found'})

            # Prevent duplicate updates if Safaricom retries the webhook
            if transaction.status == 'PAID':
                return Response({'ResultCode': 0, 'ResultDesc': 'Already processed'})

            if result_code == 0:
                items = stk_callback.get('CallbackMetadata', {}).get('Item', [])
                metadata = {item.get('Name'): item.get('Value') for item in items}
                paid_amount = metadata.get('Amount')
                expected_amount = Decimal(max(1, int(transaction.amount)))

                try:
                    paid_decimal = Decimal(str(paid_amount)) if paid_amount is not None else None
                except InvalidOperation:
                    paid_decimal = None

                if paid_decimal is None or paid_decimal < expected_amount:
                    transaction.status = 'FAILED'
                    transaction.result_desc = (
                        f'Amount mismatch: expected Ksh {expected_amount}, received {paid_amount}.'
                    )
                    transaction.save()
                else:
                    transaction.status = 'PAID'
                    transaction.mpesa_receipt_number = metadata.get('MpesaReceiptNumber')
                    transaction.result_desc = result_desc
                    if transaction.channel == 'PASS':
                        transaction.payout_status = 'NOT_REQUIRED'
                    transaction.save()

                    if transaction.channel == 'PASS':
                        target_user = transaction.buyer or transaction.seller
                        profile, _ = SellerProfile.objects.get_or_create(user=target_user)
                        profile.activate_semester_pass()
                    else:
                        sold_ids = set(transaction.items.values_list('id', flat=True))
                        if transaction.product_id:
                            sold_ids.add(transaction.product_id)

                        if sold_ids:
                            Product.objects.filter(id__in=sold_ids).update(is_sold=True)
                            CartItem.objects.filter(product_id__in=sold_ids).delete()
            else:
                transaction.status = 'FAILED'
                transaction.result_desc = result_desc
                transaction.save()

        return Response({'ResultCode': 0, 'ResultDesc': 'Accepted'})


class TransactionStatusAPIView(APIView):
    """
    GET /api/mpesa/status/<checkout_request_id>/
    Polled by React (Direct, Cart, CampusBot, and Semester Pass) for live confirmation.
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, checkout_request_id):
        transaction = get_object_or_404(
            MpesaTransaction,
            checkout_request_id=checkout_request_id,
        )

        is_authorized = (
            transaction.seller == request.user
            or transaction.buyer == request.user
            or request.user.is_staff
        )
        if not is_authorized:
            return Response(
                {'error': 'Not authorized to view this transaction.'},
                status=status.HTTP_403_FORBIDDEN,
            )

        linked_items = list(transaction.items.all())
        if linked_items:
            all_sold = all(p.is_sold for p in linked_items)
            items_count = len(linked_items)
        elif transaction.product:
            all_sold = transaction.product.is_sold
            items_count = 1
        else:
            all_sold = transaction.status == 'PAID'
            items_count = 0

        payload = {
            'status': transaction.status,
            'mpesa_receipt_number': transaction.mpesa_receipt_number,
            'result_desc': transaction.result_desc,
            'amount': str(transaction.amount),
            'buyer_phone': transaction.buyer_phone,
            'channel': transaction.channel,
            'payout_status': transaction.payout_status,
            'items_count': items_count,
            'product_is_sold': all_sold,
        }

        if transaction.channel == 'PASS':
            quota = get_seller_quota_status(request.user)
            payload['pass_active'] = quota['has_semester_pass']
            payload['pass_expires_at'] = quota['pass_expires_at']

        return Response(payload)
