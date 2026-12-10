from decimal import Decimal
from unittest.mock import patch
from django.contrib.auth.models import User
from rest_framework.test import APITestCase

from products_app.models import Product
from .models import MpesaTransaction
from .mpesa import format_kenyan_phone


class MpesaIntegrationTests(APITestCase):
    def setUp(self):
        self.seller = User.objects.create_user(username='seller_mpesa', password='password123')
        self.other = User.objects.create_user(username='other_student', password='password123')
        self.product = Product.objects.create(
            title='Casio Calculator',
            description='Scientific calculator',
            price=Decimal('1500.00'),
            category='electronics',
            condition='like_new',
            seller=self.seller,
        )

    def test_phone_number_formatting_and_validation(self):
        self.assertEqual(format_kenyan_phone('0712345678'), '254712345678')
        self.assertEqual(format_kenyan_phone('0112345678'), '254112345678')
        self.assertEqual(format_kenyan_phone('+254 712-345-678'), '254712345678')
        self.assertEqual(format_kenyan_phone('712345678'), '254712345678')

        with self.assertRaises(ValueError):
            format_kenyan_phone('12345')
        with self.assertRaises(ValueError):
            format_kenyan_phone('254812345678')

    def test_only_seller_can_trigger_stk_push(self):
        self.client.force_authenticate(user=self.other)
        res = self.client.post(
            '/api/mpesa/stk-push/',
            {'product_id': self.product.id, 'phone_number': '0712345678'},
        )
        self.assertEqual(res.status_code, 403)

    @patch('payments_app.api_views.initiate_stk_push')
    def test_stk_push_callback_paid_and_idempotency(self, mock_stk):
        mock_stk.return_value = {
            'MerchantRequestID': 'merch-123',
            'CheckoutRequestID': 'ws_CO_TEST_PAID_01',
            'ResponseCode': '0',
            'CustomerMessage': 'Success. Request accepted for processing',
        }

        self.client.force_authenticate(user=self.seller)
        res = self.client.post(
            '/api/mpesa/stk-push/',
            {'product_id': self.product.id, 'phone_number': '0712345678'},
        )
        self.assertEqual(res.status_code, 201)
        self.assertEqual(res.data['checkout_request_id'], 'ws_CO_TEST_PAID_01')

        # Safaricom callback succeeds with matching amount
        self.client.force_authenticate(user=None)
        cb_payload = {
            'Body': {
                'stkCallback': {
                    'CheckoutRequestID': 'ws_CO_TEST_PAID_01',
                    'ResultCode': 0,
                    'ResultDesc': 'The service request is processed successfully.',
                    'CallbackMetadata': {
                        'Item': [
                            {'Name': 'Amount', 'Value': 1500.0},
                            {'Name': 'MpesaReceiptNumber', 'Value': 'UL8TEST999'},
                        ]
                    },
                }
            }
        }
        cb_res = self.client.post('/api/mpesa/callback/', cb_payload, format='json')
        self.assertEqual(cb_res.status_code, 200)

        txn = MpesaTransaction.objects.get(checkout_request_id='ws_CO_TEST_PAID_01')
        self.product.refresh_from_db()
        self.assertEqual(txn.status, 'PAID')
        self.assertEqual(txn.mpesa_receipt_number, 'UL8TEST999')
        self.assertTrue(self.product.is_sold)

        # Duplicate retry callback does not overwrite receipt
        dup_payload = {
            'Body': {
                'stkCallback': {
                    'CheckoutRequestID': 'ws_CO_TEST_PAID_01',
                    'ResultCode': 1032,
                    'ResultDesc': 'Late duplicate retry',
                }
            }
        }
        dup_res = self.client.post('/api/mpesa/callback/', dup_payload, format='json')
        self.assertEqual(dup_res.status_code, 200)
        txn.refresh_from_db()
        self.assertEqual(txn.status, 'PAID')
        self.assertEqual(txn.mpesa_receipt_number, 'UL8TEST999')

        # Status endpoint: seller allowed, other student blocked
        self.client.force_authenticate(user=self.seller)
        status_res = self.client.get('/api/mpesa/status/ws_CO_TEST_PAID_01/')
        self.assertEqual(status_res.status_code, 200)
        self.assertEqual(status_res.data['mpesa_receipt_number'], 'UL8TEST999')

        self.client.force_authenticate(user=self.other)
        blocked_res = self.client.get('/api/mpesa/status/ws_CO_TEST_PAID_01/')
        self.assertEqual(blocked_res.status_code, 403)

    def test_callback_rejects_underpaid_amount(self):
        txn = MpesaTransaction.objects.create(
            product=self.product,
            seller=self.seller,
            buyer_phone='254712345678',
            amount=self.product.price,
            checkout_request_id='ws_CO_TEST_UNDERPAID',
            status='PENDING',
        )
        cb_res = self.client.post(
            '/api/mpesa/callback/',
            {
                'Body': {
                    'stkCallback': {
                        'CheckoutRequestID': 'ws_CO_TEST_UNDERPAID',
                        'ResultCode': 0,
                        'ResultDesc': 'Processed',
                        'CallbackMetadata': {
                            'Item': [
                                {'Name': 'Amount', 'Value': 1.0},
                                {'Name': 'MpesaReceiptNumber', 'Value': 'FAKE123'},
                            ]
                        },
                    }
                }
            },
            format='json',
        )
        self.assertEqual(cb_res.status_code, 200)
        txn.refresh_from_db()
        self.product.refresh_from_db()
        self.assertEqual(txn.status, 'FAILED')
        self.assertIsNone(txn.mpesa_receipt_number)
        self.assertFalse(self.product.is_sold)

    def test_callback_handles_cancelled_payment(self):
        txn = MpesaTransaction.objects.create(
            product=self.product,
            seller=self.seller,
            buyer_phone='254712345678',
            amount=self.product.price,
            checkout_request_id='ws_CO_TEST_CANCELLED',
            status='PENDING',
        )
        self.client.post(
            '/api/mpesa/callback/',
            {
                'Body': {
                    'stkCallback': {
                        'CheckoutRequestID': 'ws_CO_TEST_CANCELLED',
                        'ResultCode': 1032,
                        'ResultDesc': 'Request cancelled by user',
                    }
                }
            },
            format='json',
        )
        txn.refresh_from_db()
        self.product.refresh_from_db()
        self.assertEqual(txn.status, 'FAILED')
        self.assertFalse(self.product.is_sold)

    @patch('payments_app.api_views.initiate_stk_push')
    def test_semester_pass_quota_blocks_third_item_until_mpesa_paid(self, mock_stk):
        mock_stk.return_value = {
            'MerchantRequestID': 'M-PASS-1',
            'CheckoutRequestID': 'ws_CO_PASS_150',
            'ResponseCode': '0',
            'CustomerMessage': 'Check phone to pay Ksh 150',
        }

        student = User.objects.create_user(username='quota_student', password='password123')
        self.client.force_authenticate(user=student)

        # Items 1 & 2 succeed on Free Tier
        created_ids = []
        for idx in (1, 2):
            r = self.client.post(
                '/api/products/',
                {
                    'title': f'Free Item {idx}',
                    'description': 'Campus item',
                    'price': '500.00',
                    'category': 'textbooks',
                    'condition': 'like_new',
                },
            )
            self.assertEqual(r.status_code, 201)
            created_ids.append(r.data['id'])

        # Marking items as Sold or deleting them does NOT reset the 2-free limit
        self.assertEqual(
            self.client.patch(f'/api/products/{created_ids[0]}/', {'is_sold': True}).status_code,
            200,
        )
        self.assertEqual(
            self.client.delete(f'/api/products/{created_ids[1]}/').status_code,
            204,
        )
        me_res = self.client.get('/api/auth/user/')
        self.assertEqual(me_res.data['quota']['listings_used'], 2)
        self.assertEqual(me_res.data['quota']['remaining_free'], 0)
        self.assertTrue(me_res.data['quota']['requires_pass'])

        # Item 3 blocked with 402 QUOTA_EXCEEDED even after selling & deleting prior items
        blocked = self.client.post(
            '/api/products/',
            {
                'title': 'Third Item Blocked',
                'description': 'Should require Semester Pass',
                'price': '800.00',
                'category': 'other',
                'condition': 'like_new',
            },
        )
        self.assertEqual(blocked.status_code, 402)
        self.assertEqual(blocked.data['code'], 'QUOTA_EXCEEDED')
        self.assertEqual(blocked.data['quota']['pass_price'], '150.00')

        # Student triggers Ksh 150 Semester Pass STK Push
        pass_res = self.client.post('/api/mpesa/semester-pass/', {'phone_number': '0719328248'})
        self.assertEqual(pass_res.status_code, 201)
        self.assertEqual(pass_res.data['amount'], '150.00')
        txn = MpesaTransaction.objects.get(checkout_request_id='ws_CO_PASS_150')
        self.assertEqual(txn.channel, 'PASS')
        self.assertEqual(txn.payout_status, 'NOT_REQUIRED')

        # Safaricom callback confirms Ksh 150 payment
        self.client.force_authenticate(user=None)
        cb_res = self.client.post(
            '/api/mpesa/callback/',
            {
                'Body': {
                    'stkCallback': {
                        'CheckoutRequestID': 'ws_CO_PASS_150',
                        'ResultCode': 0,
                        'ResultDesc': 'Processed successfully',
                        'CallbackMetadata': {
                            'Item': [
                                {'Name': 'Amount', 'Value': 150},
                                {'Name': 'MpesaReceiptNumber', 'Value': 'PASS150OK'},
                            ]
                        },
                    }
                }
            },
            format='json',
        )
        self.assertEqual(cb_res.status_code, 200)

        # Poll confirms Semester Pass active; Item 3 now publishes cleanly!
        self.client.force_authenticate(user=student)
        poll_res = self.client.get('/api/mpesa/status/ws_CO_PASS_150/')
        self.assertEqual(poll_res.status_code, 200)
        self.assertTrue(poll_res.data['pass_active'])

        third_ok = self.client.post(
            '/api/products/',
            {
                'title': 'Third Item Unlocked',
                'description': 'Posted with Semester Pass',
                'price': '800.00',
                'category': 'other',
                'condition': 'like_new',
            },
        )
        self.assertEqual(third_ok.status_code, 201)
