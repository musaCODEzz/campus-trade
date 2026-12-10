from django.contrib import admin
from django.http import JsonResponse
from django.urls import include, path
from django.conf import settings
from django.conf.urls.static import static

from core_app.chatbot import CampusBotAPIView
from core_app.views import api_contact


def api_root(request):
    return JsonResponse({
        'service': 'CampusTrade REST API',
        'status': 'ok',
        'endpoints': {
            'products': '/api/products/',
            'my_listings': '/api/products/mine/',
            'cart': '/api/cart/',
            'chat': '/api/chat/',
            'auth': '/api/auth/',
            'mpesa_pass': '/api/mpesa/semester-pass/',
            'contact': '/api/contact/',
            'admin_api': '/api/admin/',
        },
    })


urlpatterns = [
    path('', api_root, name='api_root'),
    path('admin/', admin.site.urls),
    path('api/contact/', api_contact, name='api_contact'),
    path('api/products/', include('products_app.api_urls')),
    path('api/cart/', include('products_app.cart_urls')),
    path('api/chat/', CampusBotAPIView.as_view(), name='api_chat'),
    path('api/auth/', include('accounts_app.api_urls')),
    path('api/admin/', include('core_app.api_urls')),
    path('api-auth/', include('rest_framework.urls')),
    path('api/mpesa/', include('payments_app.api_urls')),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
