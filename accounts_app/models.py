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
    Tracks a student's free-tier listings used and 4-month Semester Pass expiration.
    """
    user = models.OneToOneField(
        User,
        on_delete=models.CASCADE,
        related_name='seller_profile',
    )
    total_listings_created = models.PositiveIntegerField(default=0)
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


class PasswordResetCode(models.Model):
    """
    Stores hashed 6-digit password reset OTP codes for regular student accounts only.
    Admin and staff accounts are never eligible for public password resets.
    """
    user = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name='password_reset_codes',
    )
    code_hash = models.CharField(max_length=128)
    attempts = models.PositiveSmallIntegerField(default=0)
    used = models.BooleanField(default=False)
    expires_at = models.DateTimeField()
    created_at = models.DateTimeField(auto_now_add=True)

    @property
    def is_expired(self):
        return timezone.now() > self.expires_at

    def __str__(self):
        return f"Reset code for {self.user.username} (used={self.used})"


def _sync_profile_listing_count(user):
    profile, _ = SellerProfile.objects.get_or_create(user=user)
    db_total = user.products.count()
    if db_total > profile.total_listings_created:
        profile.total_listings_created = db_total
        profile.save(update_fields=['total_listings_created', 'updated_at'])
    return profile


def record_listing_created(user):
    """
    Increments lifetime listings created so marking items sold or deleting them
    does not reset the 2-free-listings quota.
    """
    profile, _ = SellerProfile.objects.get_or_create(user=user)
    db_total = user.products.count()
    profile.total_listings_created = max(profile.total_listings_created + 1, db_total)
    profile.save(update_fields=['total_listings_created', 'updated_at'])
    return profile


def get_seller_quota_status(user):
    """
    Computes live listing quota and Semester Pass state for any authenticated user.
    Counts total listings posted (including sold and deleted items).
    """
    profile = _sync_profile_listing_count(user)
    listings_used = profile.total_listings_created
    active_count = user.products.filter(is_sold=False).count()
    has_pass = profile.has_active_pass
    is_exempt = bool(user.is_staff)
    can_post = is_exempt or has_pass or listings_used < FREE_LISTING_LIMIT

    return {
        'listings_used': listings_used,
        'active_listings': active_count,
        'free_limit': FREE_LISTING_LIMIT,
        'remaining_free': max(0, FREE_LISTING_LIMIT - listings_used),
        'has_semester_pass': has_pass,
        'pass_expires_at': profile.pass_expires_at,
        'is_exempt': is_exempt,
        'can_post': can_post,
        'requires_pass': not can_post,
        'pass_price': f'{SEMESTER_PASS_PRICE:.2f}',
        'pass_days': SEMESTER_PASS_DAYS,
    }
