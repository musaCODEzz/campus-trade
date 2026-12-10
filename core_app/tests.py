from unittest.mock import patch
from django.contrib.auth.models import User
from rest_framework.test import APITestCase

from payments_app.models import MpesaTransaction
from products_app.models import CartItem, Product
from .models import ContactMessage


class AdminDashboardAPITests(APITestCase):
    def setUp(self):
        self.admin = User.objects.create_user(
            username='admin_user', password='password123', is_staff=True
        )
        self.student = User.objects.create_user(
            username='student_user', password='password123', is_staff=False
        )
        self.msg = ContactMessage.objects.create(
            name='Faith', email='faith@campus.ke', message='Need help with listing.'
        )

    def test_non_staff_blocked_from_admin_endpoints(self):
        self.client.force_authenticate(user=self.student)
        self.assertEqual(self.client.get('/api/admin/dashboard/').status_code, 403)
        self.assertEqual(
            self.client.patch(f'/api/admin/users/{self.admin.id}/toggle-active/').status_code,
            403,
        )
        self.assertEqual(
            self.client.delete(f'/api/admin/messages/{self.msg.id}/').status_code,
            403,
        )

    def test_staff_can_view_dashboard_toggle_user_and_delete_message(self):
        self.client.force_authenticate(user=self.admin)

        res = self.client.get('/api/admin/dashboard/')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data['stats']['total_users'], 2)
        self.assertEqual(res.data['stats']['total_messages'], 1)

        # Cannot deactivate self
        self_toggle = self.client.patch(f'/api/admin/users/{self.admin.id}/toggle-active/')
        self.assertEqual(self_toggle.status_code, 400)

        # Can toggle student active state
        toggle_res = self.client.patch(f'/api/admin/users/{self.student.id}/toggle-active/')
        self.assertEqual(toggle_res.status_code, 200)
        self.assertFalse(toggle_res.data['is_active'])

        # Can delete message
        del_res = self.client.delete(f'/api/admin/messages/{self.msg.id}/')
        self.assertEqual(del_res.status_code, 204)

    def test_admin_analytics_and_outlier_moderation_radar(self):
        Product.objects.create(
            title='Suspicious Car',
            description='Way too expensive for campus',
            price='20000000.00',
            category='other',
            condition='like_new',
            seller=self.student,
        )
        self.client.force_authenticate(user=self.admin)
        res = self.client.get('/api/admin/dashboard/')
        self.assertEqual(res.status_code, 200)
        analytics = res.data['analytics']
        self.assertEqual(len(analytics['flagged_listings']), 1)
        self.assertEqual(analytics['flagged_listings'][0]['title'], 'Suspicious Car')
        self.assertEqual(len(analytics['category_breakdown']), 6)
        self.assertEqual(len(analytics['daily_trend']), 7)

    def test_admin_settle_payout_toggle_and_pass_rejection(self):
        order_txn = MpesaTransaction.objects.create(
            seller=self.student,
            buyer=self.student,
            buyer_phone='254712345678',
            amount='1500.00',
            channel='CART',
            status='PAID',
            payout_status='PENDING',
            checkout_request_id='ws_CO_SETTLE_1',
        )
        pass_txn = MpesaTransaction.objects.create(
            seller=self.student,
            buyer=self.student,
            buyer_phone='254712345678',
            amount='150.00',
            channel='PASS',
            status='PAID',
            payout_status='NOT_REQUIRED',
            checkout_request_id='ws_CO_SETTLE_PASS',
        )

        self.client.force_authenticate(user=self.admin)
        dash = self.client.get('/api/admin/dashboard/')
        self.assertEqual(dash.data['analytics']['pass_revenue'], '150.00')
        self.assertEqual(dash.data['analytics']['pending_payouts_total'], '1500.00')

        # Item order settles cleanly
        settle_res = self.client.patch(f'/api/admin/transactions/{order_txn.id}/settle/')
        self.assertEqual(settle_res.status_code, 200)
        self.assertEqual(settle_res.data['payout_status'], 'SETTLED')

        # Semester Pass rejects payout toggle
        pass_res = self.client.patch(f'/api/admin/transactions/{pass_txn.id}/settle/')
        self.assertEqual(pass_res.status_code, 400)


class CampusBotAPITests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(username='bot_tester', password='password123')
        self.calc = Product.objects.create(
            title='Casio FX-991EX Calculator',
            description='Solar engineering calculator',
            price='2200.00',
            category='electronics',
            condition='like_new',
            seller=self.user,
        )
        self.laptop = Product.objects.create(
            title='HP EliteBook 840',
            description='16GB RAM laptop',
            price='38500.00',
            category='electronics',
            condition='like_new',
            seller=self.user,
        )

    def test_chatbot_queries_products_with_budget_filter(self):
        res = self.client.post('/api/chat/', {'message': 'electronics under 3000'}, format='json')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data['intent'], 'search_products')
        titles = [p['title'] for p in res.data['products']]
        self.assertIn('Casio FX-991EX Calculator', titles)
        self.assertNotIn('HP EliteBook 840', titles)

    @patch('core_app.chatbot.initiate_stk_push')
    def test_chatbot_add_to_cart_and_in_chat_mpesa_payment(self, mock_stk):
        mock_stk.return_value = {
            'ResponseCode': '0',
            'MerchantRequestID': 'M-BOT-1',
            'CheckoutRequestID': 'ws_CO_BOT_001',
            'CustomerMessage': 'Check your phone',
        }
        self.client.force_authenticate(user=self.user)

        # Add item via chat
        add_res = self.client.post(
            '/api/chat/', {'message': 'add Casio calculator to my cart'}, format='json'
        )
        self.assertEqual(add_res.status_code, 200)
        self.assertTrue(add_res.data['cart_updated'])
        self.assertEqual(CartItem.objects.filter(user=self.user, product=self.calc).count(), 1)

        # Item payment intent guides buyers to direct on-campus meetup
        item_pay_res = self.client.post(
            '/api/chat/',
            {'message': 'pay for Casio calculator with 0719328248'},
            format='json',
        )
        self.assertEqual(item_pay_res.status_code, 200)
        self.assertEqual(item_pay_res.data['intent'], 'direct_meetup_info')
        mock_stk.assert_not_called()

        # Semester Pass payment inside chat fires real Ksh 150 STK Push
        pass_pay_res = self.client.post(
            '/api/chat/',
            {'message': 'unlock semester pass with 0719328248'},
            format='json',
        )
        self.assertEqual(pass_pay_res.status_code, 200)
        self.assertEqual(pass_pay_res.data['intent'], 'mpesa_payment')
        self.assertEqual(pass_pay_res.data['payment']['amount'], '150.00')
        self.assertEqual(pass_pay_res.data['payment']['checkout_request_id'], 'ws_CO_BOT_001')
        txn = MpesaTransaction.objects.get(checkout_request_id='ws_CO_BOT_001')
        self.assertEqual(txn.channel, 'PASS')
        self.assertEqual(txn.payout_status, 'NOT_REQUIRED')
        self.assertEqual(txn.buyer, self.user)

    def test_chatbot_budget_and_edition_queries_do_not_trigger_semester_pass(self):
        Product.objects.create(
            title='CLRS Algorithms 3rd Edition',
            description='Classic algorithms textbook',
            price='1400.00',
            category='textbooks',
            condition='good',
            seller=self.user,
        )

        budget_res = self.client.post('/api/chat/', {'message': 'items under 1500'}, format='json')
        self.assertEqual(budget_res.status_code, 200)
        self.assertEqual(budget_res.data['intent'], 'search_products')
        self.assertEqual([p['title'] for p in budget_res.data['products']], ['CLRS Algorithms 3rd Edition'])

        edition_res = self.client.post('/api/chat/', {'message': 'CLRS 3rd edition'}, format='json')
        self.assertEqual(edition_res.status_code, 200)
        self.assertEqual(edition_res.data['intent'], 'search_products')
        self.assertEqual([p['title'] for p in edition_res.data['products']], ['CLRS Algorithms 3rd Edition'])

    def test_chatbot_staff_user_receives_exempt_pass_message(self):
        staff = User.objects.create_user(username='bot_staff', password='password123', is_staff=True)
        self.client.force_authenticate(user=staff)
        res = self.client.post('/api/chat/', {'message': 'unlock semester pass'}, format='json')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data['intent'], 'semester_pass_status')
        self.assertIn('Staff Admin', res.data['reply'])
        self.assertIsNone(res.data['payment'])
