import os
from unittest.mock import patch

from django.contrib.auth.models import User
from django.core import mail
from django.test import override_settings
from rest_framework.test import APITestCase

from .models import PasswordResetCode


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
            {'username': 'other_student', 'email': 'FRESH@CAMPUS.KE', 'password': 'password123'},
        )
        self.assertEqual(dup.status_code, 400)
        self.assertIn('email', dup.data)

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


class PasswordResetTests(APITestCase):
    def setUp(self):
        self.student = User.objects.create_user(
            username='student_reset',
            email='student_reset@campus.ke',
            password='OldPassword123!',
        )
        self.staff = User.objects.create_user(
            username='staff_guard',
            email='staff_guard@campus.ke',
            password='AdminPassword123!',
            is_staff=True,
        )
        self.superuser = User.objects.create_superuser(
            username='super_guard',
            email='super_guard@campus.ke',
            password='SuperPassword123!',
        )

    @override_settings(DEBUG=True)
    def test_staff_and_superuser_blocked_from_password_reset(self):
        for account in (self.staff, self.superuser):
            mail.outbox.clear()
            req_res = self.client.post(
                '/api/auth/password-reset/request/',
                {'email': account.email.upper()},
                format='json',
            )
            self.assertEqual(req_res.status_code, 200)
            self.assertNotIn('dev_code', req_res.data)
            self.assertEqual(PasswordResetCode.objects.filter(user=account).count(), 0)
            self.assertEqual(len(mail.outbox), 0)

            confirm_res = self.client.post(
                '/api/auth/password-reset/confirm/',
                {
                    'email': account.email,
                    'code': '123456',
                    'new_password': 'HackedPassword#99',
                },
                format='json',
            )
            self.assertEqual(confirm_res.status_code, 403)
            account.refresh_from_db()
            self.assertFalse(account.check_password('HackedPassword#99'))

    @override_settings(DEBUG=True)
    def test_student_password_reset_flow_and_five_attempt_lockout(self):
        req_res = self.client.post(
            '/api/auth/password-reset/request/',
            {'email': 'Student_Reset@Campus.ke'},
            format='json',
        )
        self.assertEqual(req_res.status_code, 200)
        self.assertIn('dev_code', req_res.data)
        first_code = req_res.data['dev_code']

        # Five wrong attempts lock the OTP
        for _ in range(5):
            bad_res = self.client.post(
                '/api/auth/password-reset/confirm/',
                {
                    'email': 'student_reset@campus.ke',
                    'code': '000000',
                    'new_password': 'FreshCampus#2026',
                },
                format='json',
            )
            self.assertEqual(bad_res.status_code, 400)

        # Even the originally issued code is now burned
        locked_res = self.client.post(
            '/api/auth/password-reset/confirm/',
            {
                'email': 'student_reset@campus.ke',
                'code': first_code,
                'new_password': 'FreshCampus#2026',
            },
            format='json',
        )
        self.assertEqual(locked_res.status_code, 400)

        # Request a fresh code and reset cleanly
        req2 = self.client.post(
            '/api/auth/password-reset/request/',
            {'email': 'student_reset@campus.ke'},
            format='json',
        )
        self.assertEqual(req2.status_code, 200)
        second_code = req2.data['dev_code']

        ok_res = self.client.post(
            '/api/auth/password-reset/confirm/',
            {
                'email': 'student_reset@campus.ke',
                'code': second_code,
                'new_password': 'FreshCampus#2026',
            },
            format='json',
        )
        self.assertEqual(ok_res.status_code, 200)

        login_res = self.client.post(
            '/api/auth/login/',
            {'username': 'student_reset', 'password': 'FreshCampus#2026'},
            format='json',
        )
        self.assertEqual(login_res.status_code, 200)

    @override_settings(DEBUG=False)
    def test_production_without_email_host_returns_503(self):
        with patch.dict(os.environ, {'EMAIL_HOST': ''}, clear=False):
            res = self.client.post(
                '/api/auth/password-reset/request/',
                {'email': self.student.email},
                format='json',
            )
            self.assertEqual(res.status_code, 503)
