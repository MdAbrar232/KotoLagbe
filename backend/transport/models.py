from decimal import Decimal

from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models


class LocationStatus(models.TextChoices):
    PENDING = "pending", "Pending"
    APPROVED = "approved", "Approved"
    REJECTED = "rejected", "Rejected"


class Location(models.Model):
    name = models.CharField(max_length=200)
    area = models.CharField(max_length=150)
    description = models.TextField(blank=True)
    submitted_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL,
        null=True, blank=True, related_name="location_submissions",
    )
    submitted_at = models.DateTimeField(auto_now_add=True)
    status = models.CharField(
        max_length=8, choices=LocationStatus.choices,
        default=LocationStatus.PENDING, db_index=True,
    )
    latitude = models.DecimalField(
        max_digits=8, decimal_places=6,
        validators=[MinValueValidator(-90), MaxValueValidator(90)],
    )
    longitude = models.DecimalField(
        max_digits=9, decimal_places=6,
        validators=[MinValueValidator(-180), MaxValueValidator(180)],
    )

    class Meta:
        ordering = ["name", "pk"]
        constraints = [
            models.CheckConstraint(condition=models.Q(latitude__range=(-90, 90)), name="transport_latitude_range"),
            models.CheckConstraint(condition=models.Q(longitude__range=(-180, 180)), name="transport_longitude_range"),
        ]

    def __str__(self):
        return f"{self.name} ({self.area})"


class TransportMode(models.Model):
    name = models.CharField(max_length=80, unique=True)
    # Added for administrative availability control. Existing modes stay active.
    is_active = models.BooleanField(default=True, db_index=True)

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return self.name


class FareStatus(models.TextChoices):
    PENDING = "pending", "Pending"
    APPROVED = "approved", "Approved"
    REJECTED = "rejected", "Rejected"


class FareSubmission(models.Model):
    origin = models.ForeignKey(Location, null=True, blank=True, on_delete=models.PROTECT, related_name="outgoing_fares")
    destination = models.ForeignKey(Location, null=True, blank=True, on_delete=models.PROTECT, related_name="incoming_fares")
    origin_place = models.ForeignKey(
        "places.Place", null=True, blank=True, on_delete=models.PROTECT, related_name="outgoing_fares",
    )
    destination_place = models.ForeignKey(
        "places.Place", null=True, blank=True, on_delete=models.PROTECT, related_name="incoming_fares",
    )
    route_notes = models.CharField(max_length=500, blank=True)
    transport_mode = models.ForeignKey(TransportMode, on_delete=models.PROTECT, related_name="fares")
    fare = models.DecimalField(
        max_digits=10, decimal_places=2, null=True, blank=True,
        validators=[MinValueValidator(Decimal("0.01"))],
        help_text="Fare paid in Bangladeshi taka (BDT).",
    )
    submitted_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, related_name="fare_submissions",
    )
    submitted_at = models.DateTimeField(auto_now_add=True)
    status = models.CharField(max_length=8, choices=FareStatus.choices, default=FareStatus.PENDING, db_index=True)

    class Meta:
        ordering = ["-submitted_at", "-pk"]
        constraints = [
            models.CheckConstraint(
                condition=(models.Q(origin__isnull=False, origin_place__isnull=True)
                           | models.Q(origin__isnull=True, origin_place__isnull=False)),
                name="fare_exactly_one_origin",
            ),
            models.CheckConstraint(
                condition=(models.Q(destination__isnull=False, destination_place__isnull=True)
                           | models.Q(destination__isnull=True, destination_place__isnull=False)),
                name="fare_exactly_one_destination",
            ),
            models.CheckConstraint(
                condition=~models.Q(origin_place=models.F("destination_place")),
                name="fare_distinct_places",
            ),
            models.CheckConstraint(condition=~models.Q(origin=models.F("destination")), name="transport_distinct_stops",
                                    violation_error_message="Choose a destination different from the origin."),
            models.CheckConstraint(condition=models.Q(fare__gt=0), name="transport_positive_fare"),
            models.CheckConstraint(condition=models.Q(status__in=FareStatus.values), name="transport_valid_fare_status"),
        ]

    @property
    def fare_amount(self):
        # Walking has no payment. Keep its public amount consistent across API views.
        return self.fare if self.fare is not None else Decimal("0.00")

    @property
    def origin_object(self):
        return self.origin_place if self.origin_place_id else self.origin

    @property
    def destination_object(self):
        return self.destination_place if self.destination_place_id else self.destination

    def __str__(self):
        return f"{self.origin_object} to {self.destination_object} ({self.transport_mode})"


class FareVote(models.Model):
    submission = models.ForeignKey(FareSubmission, on_delete=models.CASCADE, related_name="votes")
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="fare_votes")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["submission", "user"], name="transport_one_fare_vote"),
        ]
