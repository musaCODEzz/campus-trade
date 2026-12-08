from django.contrib.auth.models import User
from rest_framework.test import APITestCase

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
