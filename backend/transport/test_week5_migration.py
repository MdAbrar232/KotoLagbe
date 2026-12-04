from decimal import Decimal

from django.db import connection
from django.db.migrations.executor import MigrationExecutor
from django.test import TransactionTestCase


class UpgradeExistingFares(TransactionTestCase):
    def test_previous_schema_preserves_approved_fare_ids_and_amounts(self):
        executor = MigrationExecutor(connection)
        previous = ("transport", "0002_admin_location_and_mode_moderation")
        target = ("transport", "0003_typed_endpoints_and_fare_votes")
        latest = executor.loader.graph.leaf_nodes()
        self.addCleanup(lambda: MigrationExecutor(connection).migrate(latest))
        executor.migrate([previous])
        historical = executor.loader.project_state([previous]).apps
        location = historical.get_model("transport", "Location")
        stops = [location.objects.create(name=name, area="Dhaka", latitude=23.7, longitude=90.4, status="approved")
                 for name in ("Farmgate", "Karwan Bazar")]
        bus, _ = historical.get_model("transport", "TransportMode").objects.get_or_create(name="Bus")
        fare = historical.get_model("transport", "FareSubmission").objects.create(
            origin=stops[0], destination=stops[1], transport_mode=bus, fare="25.50", status="approved")
        executor = MigrationExecutor(connection)
        executor.migrate([target])
        upgraded = executor.loader.project_state([target]).apps
        saved = upgraded.get_model("transport", "FareSubmission").objects.get(pk=fare.pk)
        self.assertEqual((saved.origin_id, saved.destination_id, saved.origin_place_id, saved.destination_place_id),
                         (stops[0].pk, stops[1].pk, None, None))
        self.assertEqual((saved.fare, saved.status), (Decimal("25.50"), "approved"))
        self.assertEqual(upgraded.get_model("transport", "TransportMode").objects.filter(name__iexact="Walking").count(), 1)
