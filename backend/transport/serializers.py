
from django.db import transaction
from places.models import Place
from rest_framework import serializers

from .models import (
    FareStatus,
    FareSubmission,
    Location,
    LocationStatus,
    TransportMode,
)
from .routing import describes_endpoint, is_walking, pairs_for, route_problem


class LocationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Location
        fields = [
            "id",
            "name",
            "area",
            "description",
            "latitude",
            "longitude",
        ]
        extra_kwargs = {
            "latitude": {"coerce_to_string": False},
            "longitude": {"coerce_to_string": False},
        }


class TransportModeSerializer(serializers.ModelSerializer):
    endpoint_pairs = serializers.SerializerMethodField()
    free = serializers.SerializerMethodField()

    class Meta:
        model = TransportMode
        fields = ["id", "name", "endpoint_pairs", "free"]

    def get_endpoint_pairs(self, obj):
        return list(pairs_for(obj))

    def get_free(self, obj):
        return is_walking(obj)


class NewLocationInputSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=200)
    area = serializers.CharField(max_length=150)
    latitude = serializers.DecimalField(
        max_digits=8,
        decimal_places=6,
        min_value=-90,
        max_value=90,
    )
    longitude = serializers.DecimalField(
        max_digits=9,
        decimal_places=6,
        min_value=-180,
        max_value=180,
    )

    def validate_name(self, value):
        value = value.strip()
        if not value:
            raise serializers.ValidationError("Enter a location name.")
        return value

    def validate_area(self, value):
        value = value.strip()
        if not value:
            raise serializers.ValidationError("Enter an area.")
        return value


def validate_ends(values, required):
    for side in ("origin", "destination"):
        stop = values.get(side)
        place = values.get(side + "_place")

        if stop is not None and place is not None:
            raise serializers.ValidationError({
                side: "Choose either a place or a location."
            })

        if required and stop is None and place is None:
            raise serializers.ValidationError({
                side: "Choose a place or a location."
            })

    for suffix in ("", "_place"):
        start = values.get("origin" + suffix)

        if start is not None and start == values.get("destination" + suffix):
            raise serializers.ValidationError({
                "destination": "Choose a different destination."
            })


class FareSubmissionSerializer(serializers.ModelSerializer):
    origin = serializers.PrimaryKeyRelatedField(
        queryset=Location.objects.filter(status=LocationStatus.APPROVED),
        required=False,
        allow_null=True,
    )
    destination = serializers.PrimaryKeyRelatedField(
        queryset=Location.objects.filter(status=LocationStatus.APPROVED),
        required=False,
        allow_null=True,
    )
    origin_place = serializers.PrimaryKeyRelatedField(
        queryset=Place.objects.all(),
        required=False,
        allow_null=True,
    )
    destination_place = serializers.PrimaryKeyRelatedField(
        queryset=Place.objects.all(),
        required=False,
        allow_null=True,
    )

    origin_new_location = NewLocationInputSerializer(
        required=False,
        write_only=True,
    )
    destination_new_location = NewLocationInputSerializer(
        required=False,
        write_only=True,
    )

    fare = serializers.DecimalField(
        max_digits=10,
        decimal_places=2,
        required=False,
        allow_null=True,
    )

    origin_endpoint = serializers.SerializerMethodField()
    destination_endpoint = serializers.SerializerMethodField()
    mode_name = serializers.CharField(
        source="transport_mode.name",
        read_only=True,
    )
    vote_count = serializers.IntegerField(read_only=True, default=0)
    can_vote = serializers.SerializerMethodField()
    has_voted = serializers.BooleanField(read_only=True, default=False)

    class Meta:
        model = FareSubmission
        fields = [
            "id",
            "origin",
            "destination",
            "origin_place",
            "destination_place",
            "origin_new_location",
            "destination_new_location",
            "origin_endpoint",
            "destination_endpoint",
            "transport_mode",
            "mode_name",
            "fare",
            "route_notes",
            "submitted_by",
            "submitted_at",
            "status",
            "vote_count",
            "has_voted",
            "can_vote",
        ]
        read_only_fields = [
            "submitted_by",
            "submitted_at",
            "status",
        ]

    def validate(self, attrs):
        new_origin = attrs.get("origin_new_location")
        new_destination = attrs.get("destination_new_location")

        for side in ("origin", "destination"):
            existing_location = attrs.get(side)
            existing_place = attrs.get(side + "_place")
            new_location = attrs.get(side + "_new_location")

            selected_count = sum(
                value is not None
                for value in (
                    existing_location,
                    existing_place,
                    new_location,
                )
            )

            if selected_count != 1:
                raise serializers.ValidationError({
                    side: (
                        "Choose exactly one existing endpoint or provide "
                        "a new location."
                    )
                })

        origin = attrs.get("origin_place") or attrs.get("origin")
        destination = (
            attrs.get("destination_place") or attrs.get("destination")
        )

        if origin is not None and destination is not None:
            if origin == destination:
                raise serializers.ValidationError({
                    "destination": "Choose a different destination."
                })

        if new_origin is not None and new_destination is not None:
            same_coordinates = (
                new_origin["latitude"] == new_destination["latitude"]
                and new_origin["longitude"] == new_destination["longitude"]
            )

            if same_coordinates:
                raise serializers.ValidationError({
                    "destination_new_location": (
                        "Choose a different destination."
                    )
                })

        mode = attrs["transport_mode"]

        if not mode.is_active:
            raise serializers.ValidationError({
                "transport_mode": "This transport mode is inactive."
            })

        origin_kind = (
            "place" if attrs.get("origin_place") is not None
            else "location"
        )
        destination_kind = (
            "place" if attrs.get("destination_place") is not None
            else "location"
        )

        pair = f"{origin_kind}-{destination_kind}"

        if pair not in pairs_for(mode):
            raise serializers.ValidationError({
                "transport_mode": (
                    "This mode does not serve this combination of endpoints."
                )
            })

        if new_origin is None and new_destination is None:
            problem = route_problem(
                attrs.get("origin_place") or attrs.get("origin"),
                attrs.get("destination_place") or attrs.get("destination"),
                mode,
            )

            if problem:
                raise serializers.ValidationError({
                    "transport_mode": problem
                })

        amount = attrs.get("fare")

        if is_walking(mode):
            if amount not in (0, None):
                raise serializers.ValidationError({
                    "fare": "A walking route is free."
                })
            attrs["fare"] = None

        elif amount is None or amount <= 0:
            raise serializers.ValidationError({
                "fare": "Enter a fare greater than zero."
            })

        return attrs

    @transaction.atomic
    def create(self, validated_data):
        new_origin = validated_data.pop("origin_new_location", None)
        new_destination = validated_data.pop(
            "destination_new_location",
            None,
        )

        submitted_by = validated_data.pop(
            "submitted_by",
            self.context["request"].user,
        )
        status = validated_data.pop("status", FareStatus.PENDING)

        if new_origin is not None:
            validated_data["origin"] = Location.objects.create(
                **new_origin,
                submitted_by=submitted_by,
                status=LocationStatus.PENDING,
            )

        if new_destination is not None:
            validated_data["destination"] = Location.objects.create(
                **new_destination,
                submitted_by=submitted_by,
                status=LocationStatus.PENDING,
            )

        return FareSubmission.objects.create(
            **validated_data,
            submitted_by=submitted_by,
            status=status,
        )

    def get_can_vote(self, obj):
        user = self.context["request"].user

        return (
            user.is_authenticated
            and user.pk != obj.submitted_by_id
            and obj.status != FareStatus.REJECTED
        )

    def get_origin_endpoint(self, obj):
        return describes_endpoint(obj.origin_object)

    def get_destination_endpoint(self, obj):
        return describes_endpoint(obj.destination_object)

    def to_representation(self, instance):
        data = super().to_representation(instance)

        if instance.fare is None:
            data["fare"] = "0.00"

        return data


class RouteFilterSerializer(serializers.Serializer):
    origin = serializers.IntegerField(min_value=1, required=False)
    destination = serializers.IntegerField(min_value=1, required=False)
    origin_place = serializers.IntegerField(min_value=1, required=False)
    destination_place = serializers.IntegerField(min_value=1, required=False)
    transport_mode = serializers.IntegerField(min_value=1, required=False)

    require_both = False

    def validate(self, attrs):
        validate_ends(attrs, required=self.require_both)
        return attrs


class RouteFareSummaryQuerySerializer(RouteFilterSerializer):
    require_both = True
