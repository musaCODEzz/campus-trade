from django.contrib import admin
from django.urls import path, include
from django.conf import settings
from django.conf.urls.static import static

urlpatterns = [
    path('admin/', admin.site.urls),
    path('', include('core_app.urls')),
    path('accounts/', include('accounts_app.urls')),
    path('products/', include('products_app.urls')),
    path('api/products/', include('products_app.api_urls')), 
    path('api/auth/', include('accounts_app.api_urls')), 
    path('api/admin/', include('core_app.api_urls')),
    path('api-auth/', include('rest_framework.urls')),
    path('api/mpesa/', include('payments_app.api_urls')),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
