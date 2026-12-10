import io
import tempfile
from unittest.mock import patch
from PIL import Image
from django.contrib.auth.models import User
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from rest_framework.test import APITestCase

from accounts_app.models import get_seller_quota_status
from payments_app.models import MpesaTransaction
from .models import CartItem, Product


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


class CartAndMultiItemCheckoutTests(APITestCase):
    def setUp(self):
        self.seller = User.objects.create_user(username='cart_seller', password='password123')
        self.buyer = User.objects.create_user(username='cart_buyer', password='password123')
        self.p1 = Product.objects.create(
            title='Electric Kettle',
            description='Fast boil',
            price='1500.00',
            category='appliances',
            condition='like_new',
            seller=self.seller,
        )
        self.p2 = Product.objects.create(
            title='Study Lamp',
            description='Rechargeable LED',
            price='1200.00',
            category='hostel',
            condition='brand_new',
            seller=self.seller,
        )

    @patch('products_app.cart_views.initiate_stk_push')
    def test_cart_add_checkout_and_callback_marks_all_items_sold(self, mock_stk):
        mock_stk.return_value = {
            'ResponseCode': '0',
            'MerchantRequestID': 'M-CART-1',
            'CheckoutRequestID': 'ws_CO_CART_001',
            'CustomerMessage': 'Enter PIN',
        }

        self.client.force_authenticate(user=self.buyer)

        # Add both products to cart
        res1 = self.client.post('/api/cart/', {'product_id': self.p1.id})
        self.assertEqual(res1.status_code, 201)
        res2 = self.client.post('/api/cart/', {'product_id': self.p2.id})
        self.assertEqual(res2.status_code, 201)
        self.assertEqual(res2.data['count'], 2)
        self.assertEqual(res2.data['total'], '2700.00')

        # Checkout entire cart via M-Pesa
        checkout_res = self.client.post('/api/cart/checkout/', {'phone_number': '0712345678'})
        self.assertEqual(checkout_res.status_code, 201)
        self.assertEqual(checkout_res.data['amount'], '2700.00')
        self.assertEqual(checkout_res.data['item_count'], 2)

        txn = MpesaTransaction.objects.get(checkout_request_id='ws_CO_CART_001')
        self.assertEqual(txn.channel, 'CART')
        self.assertEqual(txn.items.count(), 2)

        # Buyer can poll transaction status
        status_res = self.client.get('/api/mpesa/status/ws_CO_CART_001/')
        self.assertEqual(status_res.status_code, 200)
        self.assertEqual(status_res.data['channel'], 'CART')

        # Safaricom callback confirms full Ksh 2700 payment
        cb_res = self.client.post(
            '/api/mpesa/callback/',
            {
                'Body': {
                    'stkCallback': {
                        'CheckoutRequestID': 'ws_CO_CART_001',
                        'ResultCode': 0,
                        'ResultDesc': 'Success',
                        'CallbackMetadata': {
                            'Item': [
                                {'Name': 'Amount', 'Value': 2700},
                                {'Name': 'MpesaReceiptNumber', 'Value': 'CART999XYZ'},
                            ]
                        },
                    }
                }
            },
            format='json',
        )
        self.assertEqual(cb_res.status_code, 200)

        self.p1.refresh_from_db()
        self.p2.refresh_from_db()
        self.assertTrue(self.p1.is_sold)
        self.assertTrue(self.p2.is_sold)
        self.assertEqual(CartItem.objects.filter(user=self.buyer).count(), 0)


class ProductSecurityAndMineTests(APITestCase):
    def setUp(self):
        self.seller = User.objects.create_user(username='mine_seller', password='password123')
        self.other = User.objects.create_user(username='mine_other', password='password123')

    def test_rejects_corrupt_image_without_consuming_listing_quota(self):
        self.client.force_authenticate(user=self.seller)
        bad_file = SimpleUploadedFile('not_an_image.jpg', b'not-valid-image-bytes', content_type='image/jpeg')
        res = self.client.post(
            '/api/products/',
            {
                'title': 'Corrupt Photo Listing',
                'description': 'Should fail validation cleanly',
                'price': '1500.00',
                'category': 'electronics',
                'condition': 'good',
                'images': [bad_file],
            },
            format='multipart',
        )
        self.assertEqual(res.status_code, 400)
        self.assertIn('images', res.data)
        self.assertEqual(Product.objects.count(), 0)
        self.assertEqual(get_seller_quota_status(self.seller)['listings_used'], 0)

    def test_my_products_endpoint_includes_active_sold_and_quota(self):
        Product.objects.create(
            title='Active Lab Coat',
            description='Size M',
            price='1100.00',
            category='other',
            condition='like_new',
            seller=self.seller,
            is_sold=False,
        )
        Product.objects.create(
            title='Sold Textbook',
            description='Discrete Math',
            price='900.00',
            category='textbooks',
            condition='good',
            seller=self.seller,
            is_sold=True,
        )
        Product.objects.create(
            title='Other Seller Lamp',
            description='Should not appear',
            price='800.00',
            category='hostel',
            condition='fair',
            seller=self.other,
            is_sold=False,
        )

        self.client.force_authenticate(user=self.seller)
        res = self.client.get('/api/products/mine/')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data['counts']['total'], 2)
        self.assertEqual(res.data['counts']['active'], 1)
        self.assertEqual(res.data['counts']['sold'], 1)
        self.assertEqual(len(res.data['products']), 2)
        self.assertIn('quota', res.data)

        sold_only = self.client.get('/api/products/mine/?status=sold')
        self.assertEqual(sold_only.status_code, 200)
        self.assertEqual(len(sold_only.data['products']), 1)
        self.assertTrue(sold_only.data['products'][0]['is_sold'])

    def test_legacy_mvt_routes_removed_and_api_root_json(self):
        self.assertEqual(self.client.get('/products/add/').status_code, 404)
        root_res = self.client.get('/')
        self.assertEqual(root_res.status_code, 200)
        self.assertEqual(root_res.json()['service'], 'CampusTrade REST API')
