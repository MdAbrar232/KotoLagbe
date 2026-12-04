
from django.apps import apps
from django.contrib.auth import get_user_model
from django.db import transaction
from rest_framework import serializers

from places.models import (
    PlaceItem,
    ItemPriceSubmission,
    PlacePhoto,
    VisitSubmission,
    VisitSubmissionItem,
)
from places.serializers import place_photo_image_url
from transport.models import FareSubmission, Location, TransportMode
from .models import AdminActivityLog


Place = apps.get_model("places", "Place")
User = get_user_model()


class PlaceAdminSerializer(serializers.ModelSerializer):
    class Meta:
        model = Place
        fields = "__all__"

    def validate_parent(self, value):
        if value is None:
            return value

        if self.instance and value.pk == self.instance.pk:
            raise serializers.ValidationError(
                "A place cannot be its own parent."
            )

        current = value
        visited = set()

        while current is not None:
            if self.instance and current.pk == self.instance.pk:
                raise serializers.ValidationError(
                    "This relationship would create a circular hierarchy."
                )

            if current.pk in visited:
                raise serializers.ValidationError(
                    "The existing place hierarchy contains a cycle."
                )

            visited.add(current.pk)
            current = current.parent

        return value


class LocationAdminSerializer(serializers.ModelSerializer):
    contributor = serializers.CharField(
        source="submitted_by.username",
        read_only=True,
        default=None,
    )

    class Meta:
        model = Location
        fields = [
            "id", "name", "area", "description",
            "latitude", "longitude", "status",
            "submitted_by", "contributor", "submitted_at",
        ]
        read_only_fields = [
            "id", "submitted_by", "contributor",
            "submitted_at", "status",
        ]
        extra_kwargs = {
            "latitude": {"coerce_to_string": False},
            "longitude": {"coerce_to_string": False},
        }


class TransportModeAdminSerializer(serializers.ModelSerializer):
    class Meta:
        model = TransportMode
        fields = ["id", "name", "is_active"]

    def validate_name(self, value):
        value = value.strip()

        if not value:
            raise serializers.ValidationError("Name cannot be empty.")

        clash = TransportMode.objects.filter(name__iexact=value)

        if self.instance is not None:
            clash = clash.exclude(pk=self.instance.pk)

        if clash.exists():
            raise serializers.ValidationError(
                "A transport mode with this name already exists."
            )

        return value


class FareAdminSerializer(serializers.ModelSerializer):
    fare = serializers.DecimalField(source="fare_amount", max_digits=10, decimal_places=2, read_only=True)
    origin_name = serializers.CharField(
        source="origin_object.name", read_only=True
    )
    origin_area = serializers.CharField(
        source="origin_object.area", read_only=True
    )
    destination_name = serializers.CharField(
        source="destination_object.name", read_only=True
    )
    destination_area = serializers.CharField(
        source="destination_object.area", read_only=True
    )
    transport_mode_name = serializers.CharField(
        source="transport_mode.name", read_only=True
    )
    contributor = serializers.SerializerMethodField()

    class Meta:
        model = FareSubmission
        fields = [
            "id", "origin", "origin_place", "origin_name", "origin_area",
            "destination", "destination_place", "destination_name", "destination_area", "route_notes",
            "transport_mode", "transport_mode_name", "fare",
            "submitted_by", "contributor", "submitted_at", "status",
        ]
        read_only_fields = fields

    def get_contributor(self, obj):
        return (
            obj.submitted_by.username
            if obj.submitted_by
            else "Deleted user"
        )


class AdminActivityLogSerializer(serializers.ModelSerializer):
    actor_username = serializers.SerializerMethodField()

    def get_actor_username(self, obj):
        return obj.actor.username if obj.actor else "Deleted admin"

    class Meta:
        model = AdminActivityLog
        fields = [
            "id", "actor_username", "action",
            "entity", "entity_id", "summary", "created_at",
        ]
        read_only_fields = fields


UserProfile = apps.get_model("accounts", "UserProfile")

_USER_FIELDS = [
    "id", "username", "email", "is_active", "is_staff",
    "is_superuser", "date_joined", "last_login",
]
_existing = {f.name for f in User._meta.get_fields()}


def _profile_of(user):
    try:
        return user.profile
    except UserProfile.DoesNotExist:
        return None


class UserAdminSerializer(serializers.ModelSerializer):
    full_name = serializers.SerializerMethodField()
    gender = serializers.SerializerMethodField()
    location = serializers.SerializerMethodField()
    bio = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            f for f in _USER_FIELDS if f in _existing
        ] + ["full_name", "gender", "location", "bio"]
        read_only_fields = fields

    def _profile_value(self, user, name, empty=""):
        profile = _profile_of(user)
        return getattr(profile, name) if profile else empty

    def get_full_name(self, user):
        return self._profile_value(user, "full_name")

    def get_gender(self, user):
        return self._profile_value(user, "gender", "prefer_not_to_say")

    def get_location(self, user):
        return self._profile_value(user, "location")

    def get_bio(self, user):
        return self._profile_value(user, "bio")


class UserAdminUpdateSerializer(serializers.Serializer):
    username = serializers.CharField(max_length=150, required=False)
    email = serializers.EmailField(required=False)
    full_name = serializers.CharField(max_length=120, required=False)
    gender = serializers.ChoiceField(
        choices=UserProfile.GENDER_CHOICES,
        required=False,
    )
    location = serializers.CharField(
        max_length=120, required=False, allow_blank=True
    )
    bio = serializers.CharField(
        max_length=300, required=False, allow_blank=True
    )

    def validate_username(self, value):
        value = value.strip()

        if not value:
            raise serializers.ValidationError("Username cannot be empty.")

        if User.objects.filter(
            username__iexact=value
        ).exclude(pk=self.instance.pk).exists():
            raise serializers.ValidationError(
                "This username is already taken."
            )

        return value

    def validate_email(self, value):
        if User.objects.filter(
            email__iexact=value
        ).exclude(pk=self.instance.pk).exists():
            raise serializers.ValidationError(
                "This email is already registered."
            )

        return value

    def validate_full_name(self, value):
        value = value.strip()

        if not value:
            raise serializers.ValidationError(
                "Full name cannot be empty."
            )

        return value

    @transaction.atomic
    def update(self, user, validated_data):
        for field in ("username", "email"):
            if field in validated_data:
                setattr(user, field, validated_data[field])

        user.save()

        profile_data = {
            k: v for k, v in validated_data.items()
            if k in ("full_name", "gender", "location", "bio")
        }

        if profile_data:
            profile, _ = UserProfile.objects.get_or_create(
                user=user,
                defaults={"full_name": user.username, "location": ""},
            )

            for key, value in profile_data.items():
                setattr(profile, key, value)

            profile.save()

        return user


class PlaceItemModerationSerializer(serializers.ModelSerializer):
    place_name = serializers.CharField(
        source="place.name", read_only=True
    )
    contributor = serializers.SerializerMethodField()
    reviewer = serializers.SerializerMethodField()

    class Meta:
        model = PlaceItem
        fields = [
            "id", "place", "place_name", "name", "category",
            "description", "submitted_by", "contributor",
            "status", "reviewed_by", "reviewer", "reviewed_at",
            "rejection_reason", "created_at",
        ]
        read_only_fields = fields

    def get_contributor(self, obj):
        return (
            obj.submitted_by.username
            if obj.submitted_by
            else "Deleted user"
        )

    def get_reviewer(self, obj):
        return obj.reviewed_by.username if obj.reviewed_by else None


class ItemPriceModerationSerializer(serializers.ModelSerializer):
    item_name = serializers.CharField(
        source="item.name", read_only=True
    )
    item_status = serializers.CharField(
        source="item.status", read_only=True
    )
    place_name = serializers.CharField(
        source="item.place.name", read_only=True
    )
    contributor = serializers.SerializerMethodField()
    reviewer = serializers.SerializerMethodField()

    class Meta:
        model = ItemPriceSubmission
        fields = [
            "id", "item", "item_name", "item_status", "place_name",
            "submitted_by", "contributor", "price", "status",
            "reviewed_by", "reviewer", "reviewed_at",
            "rejection_reason", "submitted_at",
        ]
        read_only_fields = fields

    def get_contributor(self, obj):
        return (
            obj.submitted_by.username
            if obj.submitted_by
            else "Deleted user"
        )

    def get_reviewer(self, obj):
        return obj.reviewed_by.username if obj.reviewed_by else None


class PlacePhotoModerationSerializer(serializers.ModelSerializer):
    image = serializers.SerializerMethodField()
    place_name = serializers.CharField(source="place.name", read_only=True)
    username = serializers.SerializerMethodField()
    reviewer = serializers.SerializerMethodField()

    class Meta:
        model = PlacePhoto
        fields = [
            "id",
            "place",
            "place_name",
            "submitted_by",
            "username",
            "image",
            "caption",
            "status",
            "reviewed_by",
            "reviewer",
            "reviewed_at",
            "rejection_reason",
            "created_at",
        ]
        read_only_fields = fields

    def get_username(self, obj):
        return (
            obj.submitted_by.username
            if obj.submitted_by
            else "Deleted user"
        )

    def get_image(self, obj):
        return place_photo_image_url(obj, self.context.get("request"))

    def get_reviewer(self, obj):
        return obj.reviewed_by.username if obj.reviewed_by else None


class VisitSubmissionItemModerationSerializer(serializers.ModelSerializer):
    line_total = serializers.DecimalField(
        max_digits=12,
        decimal_places=2,
        read_only=True,
    )

    class Meta:
        model = VisitSubmissionItem
        fields = [
            "id",
            "item",
            "item_name",
            "quantity",
            "unit_price",
            "line_total",
        ]
        read_only_fields = fields


class VisitSubmissionModerationSerializer(serializers.ModelSerializer):
    place_name = serializers.CharField(
        source="place.name",
        read_only=True,
    )
    contributor = serializers.SerializerMethodField()
    reviewer = serializers.SerializerMethodField()
    items = VisitSubmissionItemModerationSerializer(
        many=True,
        read_only=True,
    )

    class Meta:
        model = VisitSubmission
        fields = [
            "id",
            "place",
            "place_name",
            "submitted_by",
            "contributor",
            "items",
            "total_spend",
            "status",
            "reviewed_by",
            "reviewer",
            "reviewed_at",
            "rejection_reason",
            "created_at",
        ]
        read_only_fields = fields

    def get_contributor(self, obj):
        return (
            obj.submitted_by.username
            if obj.submitted_by
            else "Deleted user"
        )

    def get_reviewer(self, obj):
        return (
            obj.reviewed_by.username
            if obj.reviewed_by
            else None
        )
