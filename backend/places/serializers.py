from decimal import Decimal
from urllib.parse import urlencode

from django.core import signing
from django.db import transaction
from django.db.models import Avg, Q
from django.urls import reverse
from django.utils import timezone

from rest_framework import serializers

from .models import (
    Place,
    PlaceItem,
    ItemPriceSubmission,
    ItemStatus,
    PlaceReview,
    PlacePhoto,
    Favorite,
    VisitSubmission,
    VisitSubmissionItem,
    PlaceItemVote,
    ItemPriceVote,
)


class PlaceChildSerializer(serializers.ModelSerializer):
    class Meta:
        model = Place
        fields = [
            "id",
            "name",
            "category",
            "area",
            "address",
        ]


class PlaceSerializer(serializers.ModelSerializer):
    location_name = serializers.CharField(
        source="location.name",
        read_only=True,
    )

    parent_name = serializers.CharField(
        source="parent.name",
        read_only=True,
    )

    children = PlaceChildSerializer(
        many=True,
        read_only=True,
    )

    average_rating = serializers.DecimalField(
        max_digits=3,
        decimal_places=2,
        read_only=True,
        allow_null=True,
        default=None,
    )

    review_count = serializers.IntegerField(
        read_only=True,
        default=0,
    )

    average_spend_per_visit = serializers.DecimalField(
        max_digits=12,
        decimal_places=2,
        read_only=True,
        allow_null=True,
        default=None,
    )

    approved_visit_count = serializers.IntegerField(
        read_only=True,
        default=0,
    )

    class Meta:
        model = Place
        fields = "__all__"
        read_only_fields = ["id", "created_at"]

    def validate(self, attrs):
        attrs = super().validate(attrs)

        latitude = attrs.get(
            "latitude",
            getattr(self.instance, "latitude", None),
        )
        longitude = attrs.get(
            "longitude",
            getattr(self.instance, "longitude", None),
        )

        if (latitude is None) != (longitude is None):
            raise serializers.ValidationError({
                "coordinates": (
                    "Latitude and longitude must either both be provided "
                    "or both be empty."
                )
            })

        if latitude is not None:
            if not -90 <= latitude <= 90:
                raise serializers.ValidationError({
                    "latitude": "Latitude must be between -90 and 90."
                })

            if not -180 <= longitude <= 180:
                raise serializers.ValidationError({
                    "longitude": "Longitude must be between -180 and 180."
                })

        return attrs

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

    def to_representation(self, instance):
        representation = super().to_representation(instance)
        location = instance.location

        if location is None or location.status != "approved":
            representation["location"] = None
            representation["location_name"] = None

        return representation


class PlaceItemSerializer(serializers.ModelSerializer):
    average_price = serializers.DecimalField(
        max_digits=10,
        decimal_places=2,
        read_only=True,
        allow_null=True,
    )

    place_name = serializers.CharField(
        source="place.name",
        read_only=True,
    )

    class Meta:
        model = PlaceItem
        fields = [
            "id",
            "place",
            "place_name",
            "name",
            "category",
            "description",
            "average_price",
            "created_at",
        ]
        read_only_fields = fields


class CommunityPlaceItemSerializer(PlaceItemSerializer):
    vote_count = serializers.IntegerField(
        read_only=True,
        default=0,
    )

    has_voted = serializers.SerializerMethodField()

    class Meta(PlaceItemSerializer.Meta):
        fields = PlaceItemSerializer.Meta.fields + [
            "vote_count",
            "has_voted",
        ]

    def get_has_voted(self, obj):
        request = self.context.get("request")

        if not request or not request.user.is_authenticated:
            return False

        return PlaceItemVote.objects.filter(
            item=obj,
            user=request.user,
        ).exists()


class SuggestPlaceItemSerializer(serializers.Serializer):
    id = serializers.IntegerField(read_only=True)
    status = serializers.CharField(read_only=True)

    place = serializers.PrimaryKeyRelatedField(
        queryset=Place.objects.all()
    )

    name = serializers.CharField(max_length=200)
    category = serializers.CharField(max_length=80)

    description = serializers.CharField(
        required=False,
        allow_blank=True,
    )

    price = serializers.DecimalField(
        max_digits=10,
        decimal_places=2,
        min_value=Decimal("0.01"),
        write_only=True,
    )

    def validate_name(self, value):
        value = value.strip()

        if not value:
            raise serializers.ValidationError(
                "Item name cannot be empty."
            )

        return value

    def validate_category(self, value):
        value = value.strip()

        if not value:
            raise serializers.ValidationError(
                "Item category cannot be empty."
            )

        return value

    def validate(self, attrs):
        attrs = super().validate(attrs)

        duplicate = PlaceItem.objects.filter(
            place=attrs["place"],
            name__iexact=attrs["name"],
            status__in=[
                ItemStatus.PENDING,
                ItemStatus.APPROVED,
            ],
        ).exists()

        if duplicate:
            raise serializers.ValidationError({
                "name": (
                    "This item already exists or is awaiting approval. "
                    "Find the existing suggestion and vote for it instead."
                )
            })

        return attrs

    @transaction.atomic
    def create(self, validated_data):
        request = self.context["request"]
        price = validated_data.pop("price")

        is_admin = request.user.is_staff

        submission_status = (
            ItemStatus.APPROVED
            if is_admin
            else ItemStatus.PENDING
        )

        reviewed_by = request.user if is_admin else None
        reviewed_at = timezone.now() if is_admin else None

        item = PlaceItem.objects.create(
            **validated_data,
            submitted_by=request.user,
            status=submission_status,
            reviewed_by=reviewed_by,
            reviewed_at=reviewed_at,
            rejection_reason="",
        )

        ItemPriceSubmission.objects.create(
            item=item,
            submitted_by=request.user,
            price=price,
            status=submission_status,
            reviewed_by=reviewed_by,
            reviewed_at=reviewed_at,
            rejection_reason="",
        )

        return item


class ItemPriceSubmissionSerializer(serializers.ModelSerializer):
    class Meta:
        model = ItemPriceSubmission
        fields = [
            "id",
            "item",
            "submitted_by",
            "price",
            "status",
            "submitted_at",
        ]
        read_only_fields = [
            "id",
            "item",
            "submitted_by",
            "status",
            "submitted_at",
        ]

    def validate_price(self, value):
        if value <= 0:
            raise serializers.ValidationError(
                "Price must be greater than zero."
            )
        return value


class CommunityItemPriceSerializer(ItemPriceSubmissionSerializer):
    vote_count = serializers.IntegerField(
        read_only=True,
        default=0,
    )

    has_voted = serializers.SerializerMethodField()

    class Meta(ItemPriceSubmissionSerializer.Meta):
        fields = ItemPriceSubmissionSerializer.Meta.fields + [
            "vote_count",
            "has_voted",
        ]

    def get_has_voted(self, obj):
        request = self.context.get("request")

        if not request or not request.user.is_authenticated:
            return False

        return ItemPriceVote.objects.filter(
            price_submission=obj,
            user=request.user,
        ).exists()


class VisitSubmissionItemSerializer(serializers.ModelSerializer):
    line_total = serializers.SerializerMethodField()

    item = serializers.PrimaryKeyRelatedField(
        queryset=PlaceItem.objects.filter(
            status=ItemStatus.APPROVED,
        ),
        required=False,
        allow_null=True,
    )

    item_name = serializers.CharField(
        max_length=200,
        required=False,
        allow_blank=True,
    )

    quantity = serializers.IntegerField(min_value=1)

    unit_price = serializers.DecimalField(
        max_digits=10,
        decimal_places=2,
        min_value=Decimal("0.01"),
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
        read_only_fields = [
            "id",
            "line_total",
        ]

    def validate_item_name(self, value):
        return value.strip()

    def validate(self, attrs):
        attrs = super().validate(attrs)

        item = attrs.get("item")
        item_name = attrs.get("item_name", "").strip()

        if item is None and not item_name:
            raise serializers.ValidationError({
                "item_name": (
                    "Provide an item name or select an existing approved item."
                )
            })

        if item is not None and not item_name:
            attrs["item_name"] = item.name

        return attrs

    def get_line_total(self, obj):
        return obj.quantity * obj.unit_price


class VisitSubmissionSerializer(serializers.ModelSerializer):
    items = VisitSubmissionItemSerializer(many=True)

    submitted_by_username = serializers.CharField(
        source="submitted_by.username",
        read_only=True,
    )

    class Meta:
        model = VisitSubmission
        fields = [
            "id",
            "place",
            "submitted_by",
            "submitted_by_username",
            "items",
            "total_spend",
            "status",
            "rejection_reason",
            "created_at",
        ]
        read_only_fields = [
            "id",
            "submitted_by",
            "submitted_by_username",
            "total_spend",
            "status",
            "rejection_reason",
            "created_at",
        ]

    def validate_items(self, items):
        if not items:
            raise serializers.ValidationError(
                "Add at least one item or activity to the visit."
            )

        return items

    def validate(self, attrs):
        attrs = super().validate(attrs)

        place = attrs.get("place")
        items = attrs.get("items", [])

        if place:
            for entry in items:
                item = entry.get("item")

                if item and item.place_id != place.pk:
                    raise serializers.ValidationError({
                        "items": (
                            f'"{item.name}" does not belong to the selected place.'
                        )
                    })

        return attrs

    @transaction.atomic
    def create(self, validated_data):
        request = self.context["request"]
        items_data = validated_data.pop("items")

        total_spend = sum(
            (
                entry["quantity"] * entry["unit_price"]
                for entry in items_data
            ),
            Decimal("0.00"),
        )

        is_admin = request.user.is_staff

        submission_status = (
            ItemStatus.APPROVED
            if is_admin
            else ItemStatus.PENDING
        )

        visit = VisitSubmission.objects.create(
            **validated_data,
            submitted_by=request.user,
            total_spend=total_spend,
            status=submission_status,
            reviewed_by=request.user if is_admin else None,
            reviewed_at=timezone.now() if is_admin else None,
            rejection_reason="",
        )

        for entry in items_data:
            VisitSubmissionItem.objects.create(
                visit=visit,
                **entry,
            )

        return visit


class PlaceReviewSerializer(serializers.ModelSerializer):
    username = serializers.CharField(
        source="user.username",
        read_only=True,
    )

    class Meta:
        model = PlaceReview
        fields = [
            "id",
            "place",
            "user",
            "username",
            "rating",
            "comment",
            "status",
            "rejection_reason",
            "created_at",
            "updated_at",
        ]

        read_only_fields = [
            "id",
            "place",
            "user",
            "username",
            "status",
            "rejection_reason",
            "created_at",
            "updated_at",
        ]

    def validate_rating(self, value):
        if not 1 <= value <= 5:
            raise serializers.ValidationError(
                "Rating must be between 1 and 5."
            )
        return value

    def validate_comment(self, value):
        return value.strip()


PLACE_PHOTO_URL_SALT = "kotolagbe.place-photo-preview"


def place_photo_image_url(photo, request=None):
    path = reverse("place-photo-image", args=[photo.pk])

    if photo.status != ItemStatus.APPROVED:
        user = getattr(request, "user", None)

        can_preview = bool(
            user
            and user.is_authenticated
            and (
                user.is_staff
                or photo.submitted_by_id == user.pk
            )
        )

        if not can_preview:
            return None

        token = signing.dumps(
            {"photo_id": photo.pk, "user_id": user.pk},
            salt=PLACE_PHOTO_URL_SALT,
        )

        path = f"{path}?{urlencode({'token': token})}"

    return request.build_absolute_uri(path) if request else path


class PlacePhotoSerializer(serializers.ModelSerializer):
    image = serializers.SerializerMethodField()
    image_upload = serializers.FileField(
        write_only=True,
        source="image",
    )
    place_name = serializers.CharField(
        source="place.name",
        read_only=True,
    )
    username = serializers.SerializerMethodField()

    class Meta:
        model = PlacePhoto
        fields = [
            "id",
            "place",
            "place_name",
            "submitted_by",
            "username",
            "image",
            "image_upload",
            "caption",
            "status",
            "rejection_reason",
            "created_at",
        ]
        read_only_fields = [
            "id",
            "place",
            "place_name",
            "submitted_by",
            "username",
            "status",
            "rejection_reason",
            "created_at",
        ]

    def get_username(self, obj):
        return (
            obj.submitted_by.username
            if obj.submitted_by
            else "Deleted user"
        )

    def get_image(self, obj):
        return place_photo_image_url(
            obj,
            self.context.get("request"),
        )

    def validate_caption(self, value):
        return value.strip()

    def validate_image_upload(self, value):
        from PIL import Image, UnidentifiedImageError

        max_size = 5 * 1024 * 1024

        if value.size > max_size:
            raise serializers.ValidationError(
                "Image must be 5 MB or smaller."
            )

        image_format = None

        try:
            value.seek(0)
            image = Image.open(value)
            image_format = image.format
            width, height = image.size

            if width * height > 25_000_000:
                raise serializers.ValidationError(
                    "Image dimensions must not exceed 25 megapixels."
                )

            image.verify()

        except (
            UnidentifiedImageError,
            OSError,
            ValueError,
            Image.DecompressionBombError,
        ):
            raise serializers.ValidationError(
                "Upload a valid JPEG, PNG, or WebP image."
            )

        finally:
            value.seek(0)

        if image_format not in {"JPEG", "PNG", "WEBP"}:
            raise serializers.ValidationError(
                "Only JPEG, PNG, and WebP images are allowed."
            )

        extension = (
            value.name.rsplit(".", 1)[-1].lower()
            if "." in value.name
            else ""
        )

        allowed_extensions = {
            "JPEG": {"jpg", "jpeg"},
            "PNG": {"png"},
            "WEBP": {"webp"},
        }

        if extension not in allowed_extensions[image_format]:
            raise serializers.ValidationError(
                "The file extension must match the image format."
            )

        return value


class FavoriteCreateSerializer(serializers.ModelSerializer):
    class Meta:
        model = Favorite
        fields = ["id", "place", "created_at"]
        read_only_fields = ["id", "created_at"]

    def validate_place(self, value):
        user = self.context["request"].user

        if Favorite.objects.filter(
            user=user,
            place=value,
        ).exists():
            raise serializers.ValidationError(
                "This place is already in your favorites."
            )

        return value

    def create(self, validated_data):
        return Favorite.objects.create(
            user=self.context["request"].user,
            **validated_data,
        )


class RecentPriceChangeSerializer(serializers.ModelSerializer):
    item_name = serializers.CharField(source="item.name", read_only=True)
    place_name = serializers.CharField(source="item.place.name", read_only=True)
    previous_price = serializers.SerializerMethodField()

    class Meta:
        model = ItemPriceSubmission
        fields = [
            "id",
            "item",
            "item_name",
            "place_name",
            "price",
            "previous_price",
            "reviewed_at",
            "submitted_at",
        ]
        read_only_fields = fields

    def get_previous_price(self, obj):
        previous = ItemPriceSubmission.objects.filter(
            item_id=obj.item_id,
            status=ItemStatus.APPROVED,
            submitted_at__lt=obj.submitted_at,
        ).order_by("-submitted_at", "-pk").first()

        return str(previous.price) if previous else None