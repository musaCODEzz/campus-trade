from datetime import timedelta
from decimal import Decimal
from django.db import models
from django.contrib.auth.models import User
from django.utils import timezone

FREE_LISTING_LIMIT = 2
SEMESTER_PASS_PRICE = Decimal('150.00')
SEMESTER_PASS_DAYS = 120  # 4 months (1 university semester)


class SellerProfile(models.Model):
    """
    Tracks a student's seller tier and 4-month Semester Pass expiration.
    """
    user = models.OneToOneField(
        User,
        on_delete=models.CASCADE,
        related_name='seller_profile',
    )
    pass_expires_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    @property
    def has_active_pass(self):
        return bool(self.pass_expires_at and self.pass_expires_at > timezone.now())

    def activate_semester_pass(self):
        now = timezone.now()
        base = self.pass_expires_at if (self.pass_expires_at and self.pass_expires_at > now) else now
        self.pass_expires_at = base + timedelta(days=SEMESTER_PASS_DAYS)
        self.save(update_fields=['pass_expires_at', 'updated_at'])
        return self.pass_expires_at

    def __str__(self):
        state = 'Semester Pass' if self.has_active_pass else 'Free Tier'
        return f"{self.user.username} ({state})"


def get_seller_quota_status(user):
    """
    Computes live listing quota and Semester Pass state for any authenticated user.
    """
    profile, _ = SellerProfile.objects.get_or_create(user=user)
    active_count = user.products.filter(is_sold=False).count()
    has_pass = profile.has_active_pass
    is_exempt = bool(user.is_staff)
    can_post = is_exempt or has_pass or active_count < FREE_LISTING_LIMIT

    return {
        'active_listings': active_count,
        'free_limit': FREE_LISTING_LIMIT,
        'remaining_free': max(0, FREE_LISTING_LIMIT - active_count),
        'has_semester_pass': has_pass,
        'pass_expires_at': profile.pass_expires_at,
        'is_exempt': is_exempt,
        'can_post': can_post,
        'requires_pass': not can_post,
        'pass_price': f'{SEMESTER_PASS_PRICE:.2f}',
        'pass_days': SEMESTER_PASS_DAYS,
    }
