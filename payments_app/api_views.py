from decimal import Decimal, InvalidOperation
from django.shortcuts import get_object_or_404
from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from products_app.models import Product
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
            merchant_request_id=daraja_res.get('MerchantRequestID', ''),
            checkout_request_id=daraja_res['CheckoutRequestID'],
            status='PENDING',
            result_desc=daraja_res.get('CustomerMessage', ''),
        )

        return Response(
            {
                'transaction_id': transaction.id,
                'checkout_request_id': transaction.checkout_request_id,
                'customer_message': daraja_res.get('CustomerMessage', 'Check phone to enter M-Pesa PIN.'),
            },
            status=status.HTTP_201_CREATED,
        )


class MpesaCallbackAPIView(APIView):
    """
    POST /api/mpesa/callback/
    Webhook called by Safaricom after buyer enters or cancels their M-Pesa PIN.
    """
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        stk_callback = request.data.get('Body', {}).get('stkCallback', {})
        checkout_request_id = stk_callback.get('CheckoutRequestID')
        result_code = stk_callback.get('ResultCode')
        result_desc = stk_callback.get('ResultDesc', '')

        if not checkout_request_id:
            return Response({'ResultCode': 0, 'ResultDesc': 'Ignored empty callback'})

        transaction = MpesaTransaction.objects.filter(
            checkout_request_id=checkout_request_id
        ).first()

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
                transaction.save()

                transaction.product.is_sold = True
                transaction.product.save()
        else:
            transaction.status = 'FAILED'
            transaction.result_desc = result_desc
            transaction.save()

        return Response({'ResultCode': 0, 'ResultDesc': 'Accepted'})


class TransactionStatusAPIView(APIView):
    """
    GET /api/mpesa/status/<checkout_request_id>/
    Polled by React to show live confirmation when buyer completes payment.
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, checkout_request_id):
        transaction = get_object_or_404(
            MpesaTransaction,
            checkout_request_id=checkout_request_id,
        )

        if transaction.seller != request.user and not request.user.is_staff:
            return Response(
                {'error': 'Not authorized to view this transaction.'},
                status=status.HTTP_403_FORBIDDEN,
            )

        return Response({
            'status': transaction.status,
            'mpesa_receipt_number': transaction.mpesa_receipt_number,
            'result_desc': transaction.result_desc,
            'amount': str(transaction.amount),
            'buyer_phone': transaction.buyer_phone,
            'product_is_sold': transaction.product.is_sold,
        })