from django.contrib.auth import get_user_model
from rest_framework.test import APITestCase
from places.models import ItemStatus, Place, PlaceItem, PlacePhoto
from transport.models import Location
from .models import AdminActivityLog, ContentReport


class ContentReportTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        users = get_user_model().objects
        cls.user = users.create_user("member")
        cls.other = users.create_user("another-member")
        cls.staff = users.create_user("moderator", is_staff=True)
        cls.place = Place.objects.create(pk=15, name="Restaurant", area="Dhaka", category="Food", description="Original")
        cls.location = Location.objects.create(pk=15, name="Stop", area="Dhaka", latitude=23, longitude=90, status="approved")
        cls.item = PlaceItem.objects.create(pk=15, name="Soup", category="Menu", place=cls.place, status="approved")
        cls.photo = PlacePhoto.objects.create(pk=15, place=cls.place, image="images/example.jpg", caption="Entrance", status="approved")

    def submit(self, kind, reporter=None):
        self.client.force_authenticate(reporter or self.user)
        return self.client.post("/api/reports/", {"target_type": kind, "target_id": 15, "reason": "incorrect",
                                "description": "Please check this entry.", "reporter": self.staff.pk,
                                "status": "action_taken", "handled_by": self.staff.pk}, format="json")

    def decide(self, pk, **fields):
        self.client.force_authenticate(self.staff)
        return self.client.post(f"/api/admin/reports/{pk}/decide/", fields, format="json")

    def test_all_targets_identity_permissions_and_user_listing(self):
        self.assertEqual(self.client.post("/api/reports/", {}).status_code, 401)
        self.assertEqual(self.client.get("/api/admin/reports/").status_code, 401)
        for kind in ("place", "location", "item", "photo"):
            response = self.submit(kind)
            self.assertEqual(response.status_code, 201, response.data)
            report = ContentReport.objects.get(pk=response.data["id"])
            self.assertEqual((report.reporter, report.status, report.handled_by_id), (self.user, "pending", None))
            self.assertEqual(report.events.count(), 1)
        self.assertEqual(len(self.client.get("/api/reports/").data), 4)
        self.assertEqual(self.client.get("/api/admin/reports/").status_code, 403)
        self.client.force_authenticate(self.other)
        self.assertEqual(self.client.get("/api/reports/").data, [])
        self.assertEqual(self.client.get("/api/admin/reports/frequent/").status_code, 403)

    def test_private_or_invalid_target_cannot_be_reported(self):
        self.item.status = ItemStatus.PENDING
        self.item.save()
        self.assertEqual(self.submit("item").status_code, 404)
        self.assertEqual(self.submit("user").status_code, 400)
        self.assertEqual(self.client.post("/api/reports/", {"target_type": "place", "target_id": 198,
                                                          "reason": "other"}).status_code, 404)
        self.assertEqual(self.client.post("/api/reports/", {"target_type": "place", "target_id": 15,
                                                          "reason": "invalid"}).status_code, 400)

    def test_correction_history_and_idempotent_terminal_decision(self):
        pk = self.submit("place").data["id"]
        self.assertEqual(self.decide(pk, decision="reviewed", note="Checked with the venue").status_code, 200)
        data = dict(decision="action_taken", action="correct", replacement="Updated entrance", note="Verified")
        result = self.decide(pk, **data)
        self.assertEqual(result.status_code, 200, result.data)
        self.assertEqual(result.data["current_content"]["text"], "Updated entrance")
        self.assertEqual(result.data["snapshot"]["text"], "Original")
        self.assertEqual(result.data["handler_name"], self.staff.username)
        self.assertIsNotNone(result.data["handled_at"])
        self.assertEqual([e["status"] for e in result.data["events"]], ["pending", "reviewed", "action_taken"])
        self.assertEqual(len(self.decide(pk, **data).data["events"]), 3)
        self.assertEqual(self.decide(pk, decision="dismissed").status_code, 400)
        self.place.refresh_from_db()
        self.assertEqual(self.place.description, "Updated entrance")
        self.assertEqual(AdminActivityLog.objects.filter(entity="content report").count(), 2)

    def test_hide_location_item_photo_changes_live_visibility(self):
        for kind, model in [("location", self.location), ("item", self.item), ("photo", self.photo)]:
            pk = self.submit(kind).data["id"]
            self.client.force_authenticate(self.staff)
            record = self.client.get(f"/api/admin/reports/{pk}/").data
            if kind == "photo":
                self.assertIn("/api/places/photos/15/image/", record["current_content"]["image"])
            result = self.decide(pk, decision="action_taken", action="hide", note="Verified report")
            self.assertEqual(result.status_code, 200, result.data)
            model.refresh_from_db()
            self.assertEqual(model.status, "rejected")
        self.client.force_authenticate(None)
        for endpoint in ("/api/transport/locations/", "/api/places/items/", "/api/places/15/photos/"):
            self.assertEqual(self.client.get(endpoint).data, [])

    def test_counts_group_by_type_and_id_across_statuses(self):
        one = self.submit("place").data["id"]
        self.submit("place", reporter=self.other)
        self.submit("location")
        self.decide(one, decision="dismissed")
        groups = self.client.get("/api/admin/reports/frequent/").data
        self.assertEqual([(r["target_type"], r["report_count"]) for r in groups], [("place", 2), ("location", 1)])
        listing = self.client.get("/api/admin/reports/", {"target_type": "place", "target_id": 15}).data
        self.assertEqual([r["report_count"] for r in listing], [2, 2])
        self.assertEqual(len(self.client.get("/api/admin/reports/", {"status": "dismissed"}).data), 1)

    def test_removed_content_is_inspectable_and_can_be_dismissed(self):
        pk = self.submit("item").data["id"]
        self.item.delete()
        self.assertEqual(self.decide(pk, decision="action_taken", action="hide").status_code, 400)
        result = self.decide(pk, decision="dismissed")
        self.assertEqual((result.status_code, result.data["snapshot"]["name"]), (200, "Soup"))
        self.assertIsNone(result.data["current_content"])

    def test_invalid_action_rolls_back_and_moderation_requires_staff(self):
        pk = self.submit("place").data["id"]
        self.assertEqual(self.client.post(f"/api/admin/reports/{pk}/decide/", {"decision":"dismissed"}).status_code, 403)
        self.assertEqual(self.decide(pk, decision="action_taken", action="hide").status_code, 400)
        self.assertEqual(self.decide(pk, decision="action_taken", action="correct", replacement="Original").status_code, 400)
        row = ContentReport.objects.get(pk=pk)
        self.assertEqual((row.status, row.events.count()), ("pending", 1))
