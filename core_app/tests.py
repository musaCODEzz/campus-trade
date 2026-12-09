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

        # Pay via M-Pesa directly inside chat
        pay_res = self.client.post(
            '/api/chat/',
            {'message': 'pay for Casio calculator with 0719328248'},
            format='json',
        )
        self.assertEqual(pay_res.status_code, 200)
        self.assertEqual(pay_res.data['intent'], 'mpesa_payment')
        self.assertEqual(pay_res.data['payment']['checkout_request_id'], 'ws_CO_BOT_001')
        txn = MpesaTransaction.objects.get(checkout_request_id='ws_CO_BOT_001')
        self.assertEqual(txn.channel, 'CHATBOT')
        self.assertEqual(txn.buyer, self.user)
