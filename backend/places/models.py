
from decimal import Decimal

from django.conf import settings
from django.core.exceptions import ValidationError
from django.core.validators import MinValueValidator, MaxValueValidator
from django.db import models


class Place(models.Model):
    name = models.CharField(max_length=200)
    category = models.CharField(max_length=100)
    area = models.CharField(max_length=150)
    address = models.CharField(max_length=255, blank=True)
    description = models.TextField(blank=True)

    # Transport location associated with this place.
    location = models.ForeignKey(
        "transport.Location",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="places",
    )

    # Parent place for hierarchical places.
    parent = models.ForeignKey(
        "self",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="children",
    )

    # Actual geographical coordinates of this establishment.
    latitude = models.DecimalField(
        max_digits=9,
        decimal_places=6,
        null=True,
        blank=True,
    )

    longitude = models.DecimalField(
        max_digits=9,
        decimal_places=6,
        null=True,
        blank=True,
    )

    average_price = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        null=True,
        blank=True,
    )

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["name", "pk"]
        indexes = [
            models.Index(fields=["location"]),
            models.Index(fields=["parent"]),
        ]

    def clean(self):
        super().clean()

        # Coordinates must be supplied together.
        if (self.latitude is None) != (self.longitude is None):
            raise ValidationError(
                "Latitude and longitude must either both be provided or both be empty."
            )

        if self.latitude is not None:
            if not -90 <= self.latitude <= 90:
                raise ValidationError({
                    "latitude": "Latitude must be between -90 and 90."
                })

            if not -180 <= self.longitude <= 180:
                raise ValidationError({
                    "longitude": "Longitude must be between -180 and 180."
                })

        # A place cannot be its own parent.
        if self.parent_id:
            if self.pk and self.parent_id == self.pk:
                raise ValidationError({
                    "parent": "A place cannot be its own parent."
                })

            # Prevent circular parent-child relationships.
            ancestor = self.parent
            visited = set()

            while ancestor is not None:
                if self.pk and ancestor.pk == self.pk:
                    raise ValidationError({
                        "parent": "Circular parent-child relationships are not allowed."
                    })

                if ancestor.pk in visited:
                    raise ValidationError({
                        "parent": "The existing place hierarchy contains a cycle."
                    })

                visited.add(ancestor.pk)
                ancestor = ancestor.parent

            # Inherit the transport location if one is not specified.
            if self.location_id is None:
                self.location = self.parent.location

    def save(self, *args, **kwargs):
        self.full_clean()
        super().save(*args, **kwargs)

    def __str__(self):
        return self.name


class ItemStatus(models.TextChoices):
    PENDING = "pending", "Pending"
    APPROVED = "approved", "Approved"
    REJECTED = "rejected", "Rejected"


class PlacePhoto(models.Model):
    place = models.ForeignKey(
        Place,
        on_delete=models.CASCADE,
        related_name="photos",
    )

    submitted_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="place_photo_submissions",
    )

    image = models.ImageField(
        upload_to="private_place_photos/%Y/%m/",
        max_length=255,
    )

    caption = models.CharField(max_length=255, blank=True)

    status = models.CharField(
        max_length=8,
        choices=ItemStatus.choices,
        default=ItemStatus.PENDING,
        db_index=True,
    )

    reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="moderated_place_photos",
    )

    reviewed_at = models.DateTimeField(null=True, blank=True)
    rejection_reason = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-pk"]
        indexes = [
            models.Index(fields=["place", "status"]),
            models.Index(fields=["submitted_by", "created_at"]),
        ]

    def __str__(self):
        return f"Photo #{self.pk} - {self.place.name}"


class PlaceItem(models.Model):
    place = models.ForeignKey(
        Place,
        on_delete=models.CASCADE,
        related_name="items",
    )

    name = models.CharField(max_length=200)
    category = models.CharField(max_length=80)
    description = models.TextField(blank=True)

    submitted_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="item_suggestions",
    )

    status = models.CharField(
        max_length=8,
        choices=ItemStatus.choices,
        default=ItemStatus.PENDING,
        db_index=True,
    )

    reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="reviewed_item_suggestions",
    )

    reviewed_at = models.DateTimeField(null=True, blank=True)
    rejection_reason = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["name", "pk"]
        indexes = [
            models.Index(fields=["place", "status"]),
        ]

    def __str__(self):
        return f"{self.name} - {self.place.name}"


class ItemPriceSubmission(models.Model):
    item = models.ForeignKey(
        PlaceItem,
        on_delete=models.CASCADE,
        related_name="price_submissions",
    )

    submitted_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="item_price_submissions",
    )

    price = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        validators=[MinValueValidator(Decimal("0.01"))],
    )

    status = models.CharField(
        max_length=8,
        choices=ItemStatus.choices,
        default=ItemStatus.PENDING,
        db_index=True,
    )

    reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="reviewed_item_prices",
    )

    reviewed_at = models.DateTimeField(null=True, blank=True)
    rejection_reason = models.TextField(blank=True)
    submitted_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-submitted_at", "-pk"]
        indexes = [
            models.Index(fields=["item", "status"]),
        ]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(price__gt=0),
                name="places_positive_item_price",
            ),
        ]

    def __str__(self):
        return f"{self.item.name}: {self.price} BDT"


class PlaceReview(models.Model):
    place = models.ForeignKey(
        Place,
        on_delete=models.CASCADE,
        related_name="reviews",
    )

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="place_reviews",
    )

    rating = models.PositiveSmallIntegerField(
        validators=[
            MinValueValidator(1),
            MaxValueValidator(5),
        ]
    )

    comment = models.TextField(blank=True)

    status = models.CharField(
        max_length=8,
        choices=ItemStatus.choices,
        default=ItemStatus.PENDING,
        db_index=True,
    )

    reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="moderated_place_reviews",
    )

    reviewed_at = models.DateTimeField(null=True, blank=True)
    rejection_reason = models.TextField(blank=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at", "-pk"]
        constraints = [
            models.UniqueConstraint(
                fields=["place", "user"],
                name="places_one_review_per_user",
            ),
            models.CheckConstraint(
                condition=models.Q(rating__gte=1, rating__lte=5),
                name="places_review_rating_range",
            ),
        ]
        indexes = [
            models.Index(fields=["place", "status"]),
        ]

    def __str__(self):
        return f"{self.user} - {self.place}: {self.rating}/5"


class Favorite(models.Model):
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="place_favorites",
    )

    place = models.ForeignKey(
        Place,
        on_delete=models.CASCADE,
        related_name="favorites",
    )

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-pk"]
        constraints = [
            models.UniqueConstraint(
                fields=["user", "place"],
                name="places_one_favorite_per_user",
            ),
        ]
        indexes = [
            models.Index(fields=["user", "created_at"]),
        ]

    def __str__(self):
        return f"{self.user} - {self.place}"


class PricingSettings(models.Model):
    """
    Singleton configuration for community pricing approval.
    The default approval threshold is 5 votes.
    """

    item_approval_threshold = models.PositiveIntegerField(default=5)
    price_approval_threshold = models.PositiveIntegerField(default=5)

    class Meta:
        verbose_name = "Pricing settings"
        verbose_name_plural = "Pricing settings"

    def save(self, *args, **kwargs):
        self.pk = 1
        super().save(*args, **kwargs)

    @classmethod
    def get_settings(cls):
        settings, _ = cls.objects.get_or_create(pk=1)
        return settings

    def __str__(self):
        return "Community Pricing Settings"


class VisitSubmission(models.Model):
    """
    One real-world visit to a place.
    A visit can contain multiple menu items or activities.
    """

    place = models.ForeignKey(
        Place,
        on_delete=models.CASCADE,
        related_name="visit_submissions",
    )

    submitted_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="visit_submissions",
    )

    total_spend = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=Decimal("0.00"),
    )

    status = models.CharField(
        max_length=8,
        choices=ItemStatus.choices,
        default=ItemStatus.PENDING,
        db_index=True,
    )

    reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="reviewed_visit_submissions",
    )

    reviewed_at = models.DateTimeField(null=True, blank=True)
    rejection_reason = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-pk"]
        indexes = [
            models.Index(fields=["place", "status"]),
            models.Index(fields=["submitted_by", "created_at"]),
        ]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(total_spend__gte=0),
                name="places_visit_total_nonnegative",
            ),
        ]

    def __str__(self):
        return f"Visit #{self.pk} - {self.place.name}"


class VisitSubmissionItem(models.Model):
    """
    An individual menu item, ride, or activity in a visit.
    """

    visit = models.ForeignKey(
        VisitSubmission,
        on_delete=models.CASCADE,
        related_name="items",
    )

    item = models.ForeignKey(
        PlaceItem,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="visit_records",
    )

    item_name = models.CharField(max_length=200)

    quantity = models.PositiveIntegerField(
        validators=[MinValueValidator(1)],
    )

    unit_price = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        validators=[MinValueValidator(Decimal("0.01"))],
    )

    class Meta:
        ordering = ["pk"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(quantity__gte=1),
                name="places_visit_item_quantity_positive",
            ),
            models.CheckConstraint(
                condition=models.Q(unit_price__gt=0),
                name="places_visit_item_price_positive",
            ),
        ]

    @property
    def line_total(self):
        return self.quantity * self.unit_price

    def __str__(self):
        return f"{self.item_name} x {self.quantity}"


class PlaceItemVote(models.Model):
    """
    A user's vote for a community item/activity suggestion.
    """

    item = models.ForeignKey(
        PlaceItem,
        on_delete=models.CASCADE,
        related_name="community_votes",
    )

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="place_item_votes",
    )

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["item", "user"],
                name="places_one_item_vote_per_user",
            ),
        ]
        indexes = [
            models.Index(fields=["item", "created_at"]),
        ]

    def __str__(self):
        return f"{self.user} voted for {self.item}"


class ItemPriceVote(models.Model):
    """
    A user's vote for an individual price submission.
    This is independent of item suggestion voting.
    """

    price_submission = models.ForeignKey(
        ItemPriceSubmission,
        on_delete=models.CASCADE,
        related_name="community_votes",
    )

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="item_price_votes",
    )

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["price_submission", "user"],
                name="places_one_price_vote_per_user",
            ),
        ]
        indexes = [
            models.Index(fields=["price_submission", "created_at"]),
        ]

    def __str__(self):
        return f"{self.user} voted for price #{self.price_submission_id}"
