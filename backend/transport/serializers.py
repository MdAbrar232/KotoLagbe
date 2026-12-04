from places.models import Place
from rest_framework import serializers

from .routing import describes_endpoint, is_walking, pairs_for, route_problem

from .models import (
    FareSubmission,
    Location,
    LocationStatus,
    TransportMode,
)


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


def validate_ends(values, required):
    for side in ("origin", "destination"):
        stop = values.get(side)
        place = values.get(side + "_place")
        if stop is not None and place is not None:
            raise serializers.ValidationError({side: "Choose either a place or a location."})
        if required and stop is None and place is None:
            raise serializers.ValidationError({side: "Choose a place or a location."})
    for suffix in ("", "_place"):
        start = values.get("origin" + suffix)
        if start is not None and start == values.get("destination" + suffix):
            raise serializers.ValidationError({"destination": "Choose a different destination."})


class FareSubmissionSerializer(serializers.ModelSerializer):
    origin = serializers.PrimaryKeyRelatedField(queryset=Location.objects.filter(status=LocationStatus.APPROVED),
                                               required=False, allow_null=True)
    destination = serializers.PrimaryKeyRelatedField(queryset=Location.objects.filter(status=LocationStatus.APPROVED),
                                                    required=False, allow_null=True)
    origin_place = serializers.PrimaryKeyRelatedField(queryset=Place.objects.all(), required=False, allow_null=True)
    destination_place = serializers.PrimaryKeyRelatedField(queryset=Place.objects.all(), required=False, allow_null=True)
    fare = serializers.DecimalField(max_digits=10, decimal_places=2, required=False, allow_null=True)
    origin_endpoint = serializers.SerializerMethodField()
    destination_endpoint = serializers.SerializerMethodField()
    mode_name = serializers.CharField(source="transport_mode.name", read_only=True)
    vote_count = serializers.IntegerField(read_only=True, default=0)
    can_vote = serializers.SerializerMethodField()
    has_voted = serializers.BooleanField(read_only=True, default=False)

    class Meta:
        model = FareSubmission
        fields = ["id", "origin", "destination", "origin_place", "destination_place",
                  "origin_endpoint", "destination_endpoint", "transport_mode", "mode_name",
                  "fare", "route_notes", "submitted_by", "submitted_at", "status", "vote_count", "has_voted", "can_vote"]
        read_only_fields = ["submitted_by", "submitted_at", "status"]

    def validate(self, attrs):
        validate_ends(attrs, required=True)
        mode = attrs["transport_mode"]
        problem = route_problem(attrs.get("origin_place") or attrs.get("origin"),
                                attrs.get("destination_place") or attrs.get("destination"), mode)
        if problem:
            raise serializers.ValidationError({"transport_mode": problem})
        amount = attrs.get("fare")
        if is_walking(mode):
            if amount not in (0, None):
                raise serializers.ValidationError({"fare": "A walking route is free."})
            attrs["fare"] = None
        elif amount is None or amount <= 0:
            raise serializers.ValidationError({"fare": "Enter a fare greater than zero."})
        return attrs

    def get_can_vote(self, obj):
        user = self.context["request"].user
        return user.is_authenticated and user.pk != obj.submitted_by_id and obj.status != "rejected"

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
