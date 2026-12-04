from concurrent.futures import ThreadPoolExecutor
from threading import Barrier

from django.contrib.auth import get_user_model
from django.db import IntegrityError, close_old_connections, transaction
from django.test import TransactionTestCase, override_settings, skipUnlessDBFeature
from rest_framework.test import APIClient, APITestCase

from places.models import Place
from .models import FareSubmission, FareVote, Location, TransportMode


@override_settings(FARE_APPROVAL_THRESHOLD=2)
class RouteTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        users = get_user_model().objects
        cls.author = users.create_user("contributor")
        cls.voters = [users.create_user("first"), users.create_user("second")]
        cls.admin = users.create_user("staff", is_staff=True)
        cls.stops = [Location.objects.create(id=i, name=f"Stop {i}", area="Farmgate", latitude=23.7,
                         longitude=90.4, status="approved") for i in (51, 52)]
        # Same IDs and same area, no place coordinates or parent location required.
        cls.places = [Place.objects.create(id=i, name=f"Café {i}", area="Farmgate", category="Cafe") for i in (51, 52)]
        cls.modes = {m.name: m for m in TransportMode.objects.all()}
        cls.url = "/api/transport/fares/"

    def submit(self, fields, mode, amount="40.00"):
        self.client.force_authenticate(self.author)
        return self.client.post(self.url, {**fields, "transport_mode": self.modes[mode].pk,
                                "fare": amount, "route_notes": "Use the east entrance."}, format="json")

    def test_all_directed_pairs_and_compatible_modes(self):
        matrix = [
            ({"origin": 51, "destination": 52}, "location", "location", {"Bus", "CNG", "Leguna", "Walking"}),
            ({"origin_place": 51, "destination_place": 52}, "place", "place", {"Rickshaw", "CNG", "Walking"}),
            ({"origin": 51, "destination_place": 51}, "location", "place", {"Rickshaw", "CNG", "Walking"}),
            ({"origin_place": 51, "destination": 51}, "place", "location", {"Rickshaw", "CNG", "Walking"}),
        ]
        for fields, start, end, allowed in matrix:
            with self.subTest(start=start, end=end):
                options = self.client.get("/api/transport/modes/", {"origin_type": start, "destination_type": end})
                self.assertSetEqual({r["name"] for r in options.data}, allowed)
                for name in self.modes:
                    response = self.submit(fields, name, "0.00" if name == "Walking" else "40.00")
                    self.assertEqual(response.status_code, 201 if name in allowed else 400, response.data)
                    if name in allowed:
                        self.assertEqual((response.data["origin_endpoint"]["type"], response.data["destination_endpoint"]["type"]), (start, end))
                        self.assertEqual(response.data["status"], "pending")
                        self.assertEqual(response.data["route_notes"], "Use the east entrance.")

    def test_invalid_inputs_and_database_exclusivity(self):
        for fields in ({"origin": 51, "origin_place": 51, "destination": 52}, {"destination": 52},
                       {"origin_place": 51, "destination_place": 51}):
            self.assertEqual(self.submit(fields, "CNG").status_code, 400)
        self.assertEqual(self.submit({"origin": 51, "destination": 52}, "Walking", "1.00").status_code, 400)
        self.assertEqual(self.submit({"origin": 51, "destination": 52}, "Bus", "0").status_code, 400)
        for fields in ({"origin_id": 51}, {"origin_id": 51, "origin_place_id": 51, "destination_id": 52},
                       {"origin_place_id": 51, "destination_place_id": 51}):
            with self.assertRaises(IntegrityError), transaction.atomic():
                FareSubmission.objects.create(**fields, transport_mode=self.modes["CNG"], fare="25.00")

    def test_unknown_and_inactive_modes_do_not_offer_routes(self):
        mode = TransportMode.objects.create(name="Water taxi")
        payload = {"origin": 51, "destination": 52, "transport_mode": mode.pk, "fare": "5"}
        self.client.force_authenticate(self.author)
        self.assertEqual(self.client.post(self.url, payload).status_code, 400)
        with override_settings(TRANSPORT_EXTRA_MODE_RULES={"Water taxi": ["location-location"]}):
            self.assertEqual(self.client.post(self.url, payload).status_code, 201)
            mode.is_active = False
            mode.save()
            self.assertEqual(self.client.post(self.url, payload).status_code, 400)

    def test_voting_lifecycle_and_staff_override(self):
        row = self.submit({"origin_place": 51, "destination": 51}, "Rickshaw").data
        pk = row["id"]
        path = self.url + f"{pk}/votes/"
        self.assertEqual(self.client.post(path).status_code, 400)
        self.client.force_authenticate(None)
        self.assertEqual(self.client.post(path).status_code, 401)
        self.assertEqual(self.client.get(self.url).data, [])
        self.assertEqual(self.client.get(self.url + "community/").data[0]["id"], pk)
        self.client.force_authenticate(self.voters[0])
        self.assertEqual(self.client.post(path).data["vote_count"], 1)
        self.assertEqual(self.client.post(path).data["vote_count"], 1)
        self.assertTrue(self.client.get(self.url + "community/").data[0]["has_voted"])
        self.assertEqual(self.client.delete(path).data["vote_count"], 0)
        self.assertEqual(self.client.delete(path).data["vote_count"], 0)
        self.client.post(path)
        self.client.force_authenticate(self.voters[1])
        self.assertEqual(self.client.post(path).data, {"vote_count": 2, "has_voted": True, "status": "approved"})
        self.assertEqual(self.client.delete(path).data["status"], "approved")
        self.assertEqual(self.client.get(self.url).data[0]["id"], pk)
        self.assertEqual(self.client.post(f"/api/admin/fares/{pk}/reject/").status_code, 403)
        self.client.force_authenticate(self.admin)
        self.assertEqual(self.client.post(f"/api/admin/fares/{pk}/reject/").status_code, 200)
        self.assertEqual(self.client.get(self.url + "community/").data, [])
        self.client.force_authenticate(self.voters[1])
        self.assertEqual(self.client.post(path).status_code, 400)
        self.assertEqual(FareVote.objects.filter(submission_id=pk).count(), 1)

    def test_mixed_endpoints_in_summary_history_and_admin(self):
        fields = {"origin_place": 51, "destination": 51}
        pk = self.submit(fields, "Walking", "0").data["id"]
        history = self.client.get("/api/accounts/submissions/").data[0]
        self.assertEqual((history["origin_name"], history["destination_name"], history["fare"]), ("Café 51", "Stop 51", "0.00"))
        self.client.force_authenticate(self.admin)
        admin = self.client.post(f"/api/admin/fares/{pk}/approve/")
        self.assertEqual((admin.status_code, admin.data["origin_name"]), (200, "Café 51"))
        summary = self.client.get(self.url + "summary/", fields).data
        self.assertEqual(summary["origin"]["type"], "place")
        self.assertEqual(summary["transport_options"][0]["average_fare"], "0.00")
        self.assertEqual(self.client.get(self.url, {"origin": 51, "destination_place": 51}).data, [])
        self.assertEqual(self.client.get(self.url + "summary/", {"origin": 51, "destination_place": 51}).data["transport_options"], [])
        self.stops[0].status = "rejected"
        self.stops[0].save()
        self.assertEqual(self.client.get(self.url).data, [])
        self.assertEqual(self.client.post(f"/api/admin/fares/{pk}/approve/").status_code, 400)

    def test_incompatible_historical_row_remains_available_to_staff_only(self):
        row = FareSubmission.objects.create(origin_id=51, destination_id=52, transport_mode=self.modes["Rickshaw"],
                                            fare=20, status="approved")
        self.assertEqual(self.client.get(self.url).data, [])
        self.assertEqual(self.client.get(self.url + "community/").data, [])
        self.client.force_authenticate(self.admin)
        self.assertEqual(self.client.get(f"/api/admin/fares/{row.pk}/").status_code, 200)


@override_settings(FARE_APPROVAL_THRESHOLD=2)
class ConcurrentRouteVotes(TransactionTestCase):
    @skipUnlessDBFeature("has_select_for_update")
    def test_concurrent_votes_approve_once_and_keep_both_votes(self):
        users = get_user_model().objects
        voters = [users.create_user("one").pk, users.create_user("two").pk]
        stops = [Location.objects.create(name=str(i), area="Dhaka", status="approved", latitude=23, longitude=90) for i in (1, 2)]
        bus, _ = TransportMode.objects.get_or_create(name="Bus")
        row = FareSubmission.objects.create(origin=stops[0], destination=stops[1], transport_mode=bus, fare=10)
        barrier = Barrier(2)

        def cast(user_id):
            close_old_connections()
            try:
                client = APIClient()
                client.force_authenticate(users.get(pk=user_id))
                barrier.wait(timeout=8)
                return client.post(f"/api/transport/fares/{row.pk}/votes/").status_code
            finally:
                close_old_connections()
        with ThreadPoolExecutor(max_workers=2) as pool:
            self.assertEqual(list(pool.map(cast, voters)), [200, 200])
        row.refresh_from_db()
        self.assertEqual((row.status, row.votes.count()), ("approved", 2))
