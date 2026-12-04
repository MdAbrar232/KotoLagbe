from django.conf import settings
from django.db import models


class AdminActivityLog(models.Model):
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, related_name="admin_activity_logs")
    action = models.CharField(max_length=40)
    entity = models.CharField(max_length=40)
    entity_id = models.CharField(max_length=64, blank=True)
    summary = models.CharField(max_length=255)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-created_at", "-pk"]

    def __str__(self):
        return f"{self.actor or 'Unknown admin'}: {self.action} {self.entity} {self.entity_id}"


class ReportTarget(models.TextChoices):
    PLACE = "place", "Place"
    LOCATION = "location", "Transport location"
    ITEM = "item", "Menu item"
    PHOTO = "photo", "Photo"


class ReportStatus(models.TextChoices):
    PENDING = "pending", "Pending"
    REVIEWED = "reviewed", "Reviewed"
    DISMISSED = "dismissed", "Dismissed"
    ACTION_TAKEN = "action_taken", "Action taken"


class ReportReason(models.TextChoices):
    INCORRECT = "incorrect", "Incorrect information"
    OUTDATED = "outdated", "Outdated information"
    INAPPROPRIATE = "inappropriate", "Inappropriate content"
    DUPLICATE = "duplicate", "Duplicate"
    OTHER = "other", "Other"


class ContentReport(models.Model):
    # Keep the target identity and the original evidence even if another admin deletes the object.
    target_type = models.CharField(max_length=12, choices=ReportTarget.choices)
    target_id = models.PositiveBigIntegerField()
    snapshot = models.JSONField()
    reporter = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL,
                                 related_name="content_reports")
    reason = models.CharField(max_length=20, choices=ReportReason.choices)
    description = models.CharField(max_length=1000, blank=True)
    status = models.CharField(max_length=16, choices=ReportStatus.choices, default=ReportStatus.PENDING)
    handled_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL,
                                   related_name="handled_content_reports")
    created_at = models.DateTimeField(auto_now_add=True)
    handled_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at", "-pk"]
        indexes = [models.Index(fields=["target_type", "target_id"]), models.Index(fields=["status", "created_at"])]


class ReportEvent(models.Model):
    report = models.ForeignKey(ContentReport, related_name="events", on_delete=models.CASCADE)
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL)
    status = models.CharField(max_length=16, choices=ReportStatus.choices)
    note = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at", "pk"]
