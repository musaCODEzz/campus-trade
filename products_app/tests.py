import io
import tempfile
from PIL import Image
from django.contrib.auth.models import User
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from rest_framework.test import APITestCase


def make_test_image(name='test.jpg'):
    buf = io.BytesIO()
    Image.new('RGB', (10, 10), color='green').save(buf, format='JPEG')
    return SimpleUploadedFile(name, buf.getvalue(), content_type='image/jpeg')


class ProductImagesAndPermissionsTests(APITestCase):
    def setUp(self):
        self.seller = User.objects.create_user(username='seller1', password='password123')
        self.other_user = User.objects.create_user(username='buyer1', password='password123')

    def test_create_edit_and_delete_product_with_multiple_images(self):
        with tempfile.TemporaryDirectory() as tmp_media:
            with override_settings(MEDIA_ROOT=tmp_media):
                self.client.force_authenticate(user=self.seller)

                # 1. Create product with 2 images
                res = self.client.post(
                    '/api/products/',
                    {
                        'title': 'Calculus Textbook',
                        'description': 'Clean copy with solutions',
                        'price': '1200.00',
                        'category': 'textbooks',
                        'condition': 'like_new',
                        'images': [make_test_image('p1.jpg'), make_test_image('p2.jpg')],
                    },
                    format='multipart',
                )
                self.assertEqual(res.status_code, 201)
                self.assertEqual(len(res.data['images']), 2)
                product_id = res.data['id']
                first_img_id = res.data['images'][0]['id']

                # 2. Other user cannot edit or delete
                self.client.force_authenticate(user=self.other_user)
                self.assertEqual(
                    self.client.patch(f'/api/products/{product_id}/', {'title': 'Hacked'}).status_code,
                    403,
                )
                self.assertEqual(
                    self.client.delete(f'/api/products/{product_id}/').status_code,
                    403,
                )

                # 3. Seller can edit title, remove 1 photo, and upload 1 new photo
                self.client.force_authenticate(user=self.seller)
                edit_res = self.client.patch(
                    f'/api/products/{product_id}/',
                    {
                        'title': 'Calculus Textbook Updated',
                        'delete_image_ids': [first_img_id],
                        'images': [make_test_image('p3.jpg')],
                    },
                    format='multipart',
                )
                self.assertEqual(edit_res.status_code, 200)
                self.assertEqual(edit_res.data['title'], 'Calculus Textbook Updated')
                self.assertEqual(len(edit_res.data['images']), 2)

                # 4. Seller can delete product
                del_res = self.client.delete(f'/api/products/{product_id}/')
                self.assertEqual(del_res.status_code, 204)

    def test_rejects_zero_or_negative_price(self):
        self.client.force_authenticate(user=self.seller)
        for bad_price in ['0.00', '-500.00']:
            res = self.client.post(
                '/api/products/',
                {
                    'title': 'Invalid Price Item',
                    'description': 'Should be rejected',
                    'price': bad_price,
                    'category': 'other',
                    'condition': 'fair',
                },
            )
            self.assertEqual(res.status_code, 400)
            self.assertIn('price', res.data)
