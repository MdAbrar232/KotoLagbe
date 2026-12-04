from django.db import transaction
from django.db.models import Count, IntegerField, Max, OuterRef, Subquery
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import generics, mixins, serializers, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from places.models import Place, PlaceItem, PlacePhoto
from places.serializers import place_photo_image_url
from transport.models import Location

from .models import ContentReport, ReportEvent, ReportStatus, ReportTarget
from .permissions import IsAdmin
from .views import record_activity


TARGETS = {"place": Place, "location": Location, "item": PlaceItem, "photo": PlacePhoto}
CLOSED = {ReportStatus.DISMISSED, ReportStatus.ACTION_TAKEN}


def target_rows(kind, public=False):
    rows = TARGETS[kind].objects.all()
    if public and kind != ReportTarget.PLACE:
        rows = rows.filter(status="approved")
    return rows


def target_details(kind, obj):
    field = "caption" if kind == ReportTarget.PHOTO else "description"
    return {
        "id": obj.pk, "type": kind,
        "name": getattr(obj, "name", "") or getattr(obj, "caption", "") or f"Photo #{obj.pk}",
        "text": getattr(obj, field), "text_field": field,
        "area": getattr(obj, "area", ""),
        "address": getattr(obj, "address", ""),
        "category": getattr(obj, "category", ""),
        "place": str(obj.place) if kind in ("item", "photo") else "",
        "status": getattr(obj, "status", ""),
    }


class UserReportSerializer(serializers.ModelSerializer):
    target_id = serializers.IntegerField(min_value=1)

    class Meta:
        model = ContentReport
        fields = ["id", "target_type", "target_id", "reason", "description", "snapshot", "status", "created_at"]
        read_only_fields = ["snapshot", "status", "created_at"]

    @transaction.atomic
    def create(self, validated_data):
        kind = validated_data["target_type"]
        obj = get_object_or_404(target_rows(kind, public=True).select_for_update(), pk=validated_data["target_id"])
        user = self.context["request"].user
        report = ContentReport.objects.create(**validated_data, reporter=user, snapshot=target_details(kind, obj))
        ReportEvent.objects.create(report=report, actor=user, status=report.status)
        return report


class MyReports(generics.ListCreateAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = UserReportSerializer

    def get_queryset(self):
        return ContentReport.objects.filter(reporter=self.request.user)


class ReportEventSerializer(serializers.ModelSerializer):
    actor_name = serializers.CharField(source="actor.username", default=None, read_only=True)

    class Meta:
        model = ReportEvent
        fields = ["status", "note", "actor_name", "created_at"]


class AdminReportSerializer(UserReportSerializer):
    reporter_name = serializers.CharField(source="reporter.username", default=None, read_only=True)
    handler_name = serializers.CharField(source="handled_by.username", default=None, read_only=True)
    report_count = serializers.IntegerField(read_only=True)

    class Meta(UserReportSerializer.Meta):
        fields = UserReportSerializer.Meta.fields + ["reporter", "reporter_name", "handled_by", "handler_name",
                                                    "handled_at", "report_count"]


class ReportDecision(serializers.Serializer):
    decision = serializers.ChoiceField(choices=[ReportStatus.REVIEWED, ReportStatus.DISMISSED, ReportStatus.ACTION_TAKEN])
    action = serializers.ChoiceField(choices=["correct", "hide"], required=False)
    replacement = serializers.CharField(max_length=4000, required=False, allow_blank=True)
    note = serializers.CharField(max_length=1000, required=False, allow_blank=True)


class AdminReports(mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet):
    permission_classes = [IsAdmin]
    serializer_class = AdminReportSerializer

    def get_queryset(self):
        totals = ContentReport.objects.filter(target_type=OuterRef("target_type"), target_id=OuterRef("target_id")
                    ).order_by().values("target_type", "target_id").annotate(n=Count("pk")).values("n")
        rows = ContentReport.objects.select_related("reporter", "handled_by").annotate(
            report_count=Subquery(totals, output_field=IntegerField()))
        if self.action == "list":
            query = self.request.query_params
            if query.get("status") in ReportStatus.values:
                rows = rows.filter(status=query["status"])
            if query.get("target_type") in ReportTarget.values:
                rows = rows.filter(target_type=query["target_type"])
            if query.get("target_id"):
                if not query["target_id"].isdigit():
                    raise ValidationError({"target_id": "Enter a numeric ID."})
                rows = rows.filter(target_id=query["target_id"])
        return rows

    def retrieve(self, request, *args, **kwargs):
        report = self.get_object()
        obj = target_rows(report.target_type).filter(pk=report.target_id).first()
        current = target_details(report.target_type, obj) if obj else None
        if obj and report.target_type == ReportTarget.PHOTO:
            current["image"] = place_photo_image_url(obj, request)
        return Response({
            **self.get_serializer(report).data,
            "current_content": current,
            "events": ReportEventSerializer(report.events.select_related("actor"), many=True).data,
        })

    @action(detail=False, methods=["get"])
    def frequent(self, request):
        # A type and ID identify a target; labels can change after a correction.
        latest = ContentReport.objects.filter(target_type=OuterRef("target_type"), target_id=OuterRef("target_id")
                     ).order_by("-created_at", "-pk").values("snapshot")[:1]
        groups = ContentReport.objects.order_by().values("target_type", "target_id").annotate(
            report_count=Count("pk"), last_reported=Max("created_at"), latest_snapshot=Subquery(latest),
        ).order_by("-report_count", "-last_reported", "target_type", "target_id")
        return Response(list(groups))

    @action(detail=True, methods=["post"])
    @transaction.atomic
    def decide(self, request, pk=None):
        form = ReportDecision(data=request.data)
        form.is_valid(raise_exception=True)
        data = form.validated_data
        report = get_object_or_404(ContentReport.objects.select_for_update(), pk=pk)
        decision = data["decision"]
        if report.status == decision:
            return self.retrieve(request, pk=pk)
        if report.status in CLOSED:
            raise ValidationError({"detail": "This report is already closed."})
        note = data.get("note", "")
        if decision == ReportStatus.ACTION_TAKEN:
            change = self.apply_action(report, data, request.user)
            note = (change + "\n" + note).strip()
        report.status = decision
        report.handled_by = request.user
        report.handled_at = timezone.now()
        report.save(update_fields=["status", "handled_by", "handled_at"])
        ReportEvent.objects.create(report=report, actor=request.user, status=decision, note=note)
        record_activity(request, decision, "content report", report,
                        f"Report #{report.pk} for {report.target_type} #{report.target_id}: {decision}")
        return self.retrieve(request, pk=pk)

    def apply_action(self, report, data, user):
        obj = target_rows(report.target_type).select_for_update().filter(pk=report.target_id).first()
        if not obj:
            raise ValidationError({"detail": "The original content has been removed. Review or dismiss this report."})
        if data.get("action") == "hide" and report.target_type != ReportTarget.PLACE:
            obj.status = "rejected"
            fields = ["status"]
            if report.target_type in (ReportTarget.ITEM, ReportTarget.PHOTO):
                obj.reviewed_by = user
                obj.reviewed_at = timezone.now()
                obj.rejection_reason = data.get("note") or f"Content report #{report.pk}"
                fields += ["reviewed_by", "reviewed_at", "rejection_reason"]
            obj.save(update_fields=fields)
            return "Removed from public listings."
        if data.get("action") != "correct" or "replacement" not in data:
            raise ValidationError({"action": "Choose a supported action and supply the correction."})
        field = "caption" if report.target_type == ReportTarget.PHOTO else "description"
        new_text = data["replacement"]
        if field == "caption" and len(new_text) > 255:
            raise ValidationError({"replacement": "A caption can contain at most 255 characters."})
        old_text = getattr(obj, field)
        if old_text == new_text:
            raise ValidationError({"replacement": "Enter a change to the current text."})
        setattr(obj, field, new_text)
        obj.save(update_fields=[field])
        return f"Corrected {field}. Before: {old_text}\nAfter: {new_text}"
