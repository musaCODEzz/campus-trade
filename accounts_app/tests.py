from django.contrib.auth.models import User
from rest_framework.test import APITestCase


class AccountsAuthTests(APITestCase):
    def test_register_hashes_password_and_rejects_duplicate_email(self):
        res = self.client.post(
            '/api/auth/register/',
            {'username': 'fresh_student', 'email': 'fresh@campus.ke', 'password': 'password123'},
        )
        self.assertEqual(res.status_code, 201)
        self.assertNotIn('password', res.data)

        user = User.objects.get(username='fresh_student')
        self.assertNotEqual(user.password, 'password123')
        self.assertTrue(user.check_password('password123'))

        dup = self.client.post(
            '/api/auth/register/',
            {'username': 'other_student', 'email': 'fresh@campus.ke', 'password': 'password123'},
        )
        self.assertEqual(dup.status_code, 400)

    def test_login_and_current_user_profile_includes_is_staff(self):
        User.objects.create_user(
            username='staff_demo',
            email='staff@campus.ke',
            password='password123',
            is_staff=True,
        )

        # Unauthenticated profile request rejected
        self.assertEqual(self.client.get('/api/auth/user/').status_code, 401)

        # Login returns JWT tokens
        login_res = self.client.post(
            '/api/auth/login/',
            {'username': 'staff_demo', 'password': 'password123'},
        )
        self.assertEqual(login_res.status_code, 200)
        self.assertIn('access', login_res.data)
        self.assertIn('refresh', login_res.data)

        # Authenticated /api/auth/user/ returns is_staff=True
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {login_res.data['access']}")
        me_res = self.client.get('/api/auth/user/')
        self.assertEqual(me_res.status_code, 200)
        self.assertEqual(me_res.data['username'], 'staff_demo')
        self.assertTrue(me_res.data['is_staff'])
        self.assertIn('quota', me_res.data)
        self.assertEqual(me_res.data['quota']['free_limit'], 2)
        self.assertEqual(me_res.data['quota']['pass_price'], '150.00')
        self.assertTrue(me_res.data['quota']['can_post'])
