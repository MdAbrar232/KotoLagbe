from decimal import Decimal

from django.conf import settings
from django.db import transaction
from django.db.models import Avg, BooleanField, Count, Exists, Max, Min, OuterRef, Value
from places.models import Place
from rest_framework.exceptions import ValidationError
from rest_framework.views import APIView
from django.shortcuts import get_object_or_404

from rest_framework import generics, viewsets
from rest_framework.permissions import (
    AllowAny,
    IsAuthenticated,
    IsAuthenticatedOrReadOnly,
)
from rest_framework.response import Response

from .models import (
    FareStatus,
    FareVote,
    FareSubmission,
    Location,
    LocationStatus,
    TransportMode,
)
from .routing import ALL_PAIRS, describes_endpoint, pairs_for, routable
from .serializers import (
    FareSubmissionSerializer,
    LocationSerializer,
    RouteFareSummaryQuerySerializer,
    RouteFilterSerializer,
    TransportModeSerializer,
)


class LocationViewSet(viewsets.ModelViewSet):
    serializer_class = LocationSerializer
    pagination_class = None
    http_method_names = ["get", "post", "head", "options"]

    def get_queryset(self):
        return Location.objects.filter(
            status=LocationStatus.APPROVED
        )

    def get_permissions(self):
        if self.action == "create":
            return [IsAuthenticated()]

        return [AllowAny()]

    def perform_create(self, serializer):
        serializer.save(
            submitted_by=self.request.user,
            status=LocationStatus.PENDING,
        )


class TransportModeList(generics.ListAPIView):
    serializer_class = TransportModeSerializer
    permission_classes = [AllowAny]
    pagination_class = None

    def get_queryset(self):
        modes = TransportMode.objects.filter(is_active=True)
        start = self.request.query_params.get("origin_type")
        end = self.request.query_params.get("destination_type")
        if start is None and end is None:
            return [mode for mode in modes if pairs_for(mode)]
        pair = f"{start}-{end}"
        if pair not in ALL_PAIRS:
            raise ValidationError({"detail": "Specify a place or location for both endpoint types."})
        return [mode for mode in modes if pair in pairs_for(mode)]


def fare_rows(user, statuses):
    votes = FareVote.objects.filter(submission_id=OuterRef("pk"))
    has_voted = Exists(votes.filter(user=user)) if user.is_authenticated else Value(False, BooleanField())
    return routable(FareSubmission.objects.filter(status__in=statuses)).select_related(
        "origin", "origin_place", "destination", "destination_place", "transport_mode"
    ).annotate(vote_count=Count("votes"), has_voted=has_voted)


class FareListCreate(generics.ListCreateAPIView):
    serializer_class = FareSubmissionSerializer
    permission_classes = [IsAuthenticatedOrReadOnly]
    pagination_class = None
    statuses = (FareStatus.APPROVED,)

    def get_queryset(self):
        filters = RouteFilterSerializer(data=self.request.query_params)
        filters.is_valid(raise_exception=True)
        return fare_rows(self.request.user, self.statuses).filter(**filters.validated_data)

    def perform_create(self, serializer):
        serializer.save(submitted_by=self.request.user, status=FareStatus.PENDING)


class CommunityFares(FareListCreate):
    http_method_names = ["get", "head", "options"]
    statuses = (FareStatus.APPROVED, FareStatus.PENDING)


class FareVoteView(APIView):
    permission_classes = [IsAuthenticated]

    @transaction.atomic
    def post(self, request, pk):
        # Lock the fare before changing its vote set or moderation decision.
        fare = get_object_or_404(FareSubmission.objects.select_for_update(), pk=pk)
        if fare.submitted_by_id == request.user.pk:
            raise ValidationError({"detail": "You cannot upvote your own submission."})
        if fare.status == FareStatus.REJECTED or not routable(FareSubmission.objects.filter(pk=pk)).exists():
            raise ValidationError({"detail": "This submission is no longer available for voting."})
        FareVote.objects.get_or_create(submission=fare, user=request.user)
        count = fare.votes.count()
        if fare.status == FareStatus.PENDING and count >= settings.FARE_APPROVAL_THRESHOLD:
            fare.status = FareStatus.APPROVED
            fare.save(update_fields=["status"])
        return Response({"vote_count": count, "has_voted": True, "status": fare.status})

    @transaction.atomic
    def delete(self, request, pk):
        fare = get_object_or_404(FareSubmission.objects.select_for_update(), pk=pk)
        fare.votes.filter(user=request.user).delete()
        return Response({"vote_count": fare.votes.count(), "has_voted": False, "status": fare.status})


class RouteFareSummary(generics.GenericAPIView):
    serializer_class = RouteFareSummaryQuerySerializer
    permission_classes = [AllowAny]

    def get(self, request):
        query = self.get_serializer(data=request.query_params)
        query.is_valid(raise_exception=True)
        filters = query.validated_data
        endpoints = {}
        for side in ("origin", "destination"):
            if side + "_place" in filters:
                obj = get_object_or_404(Place, pk=filters[side + "_place"])
            else:
                obj = get_object_or_404(Location, pk=filters[side], status=LocationStatus.APPROVED)
            endpoints[side] = describes_endpoint(obj)

        groups = routable(FareSubmission.objects.filter(**filters, status=FareStatus.APPROVED)).values(
            "transport_mode_id", "transport_mode__name"
        ).annotate(average=Avg("fare"), minimum=Min("fare"), maximum=Max("fare"),
                   samples=Count("pk")).order_by("transport_mode__name")
        options = [{
            "transport_mode": row["transport_mode__name"],
            "average_fare": format(row["average"] or Decimal(0), ".2f"),
            "minimum_fare": format(row["minimum"] or Decimal(0), ".2f"),
            "maximum_fare": format(row["maximum"] or Decimal(0), ".2f"),
            "submission_count": row["samples"],
        } for row in groups]
        return Response({**endpoints, "transport_options": options})
