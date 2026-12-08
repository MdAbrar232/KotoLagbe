from decimal import Decimal
from django.contrib.auth import get_user_model
from django.db import transaction
from django.utils import timezone

from accounts.models import UserProfile
from places.models import (
    Place, PlaceItem, PlaceReview, Favorite,
    ItemPriceSubmission, PlaceItemVote, ItemPriceVote,
    PricingSettings, VisitSubmission, VisitSubmissionItem,
    ItemStatus,
)
from transport.models import (
    Location, TransportMode, FareSubmission, FareVote,
    LocationStatus, FareStatus,
)
from administration.models import (
    ContentReport, ReportEvent, AdminActivityLog,
)

User = get_user_model()


@transaction.atomic
def seed_demo():

    print("\n=== CREATING DEMO USERS ===")

    # Admin account
    admin, _ = User.objects.get_or_create(username="ADMIN001")
    admin.set_password("1234")
    admin.is_staff = True
    admin.is_superuser = True
    admin.is_active = True
    admin.email = "admin001@kotolagbe.local"
    admin.save()

    # Three ordinary users for contributions and voting
    demo_users = {}

    user_data = [
        ("demo_user1", "Demo User One", "demo1@kotolagbe.local"),
        ("demo_user2", "Demo User Two", "demo2@kotolagbe.local"),
        ("demo_user3", "Demo User Three", "demo3@kotolagbe.local"),
    ]

    for username, full_name, email in user_data:
        user, _ = User.objects.get_or_create(username=username)
        user.set_password("demo1234")
        user.email = email
        user.is_active = True
        user.is_staff = False
        user.is_superuser = False
        user.save()

        UserProfile.objects.update_or_create(
            user=user,
            defaults={
                "full_name": full_name,
                "location": "Dhaka, Bangladesh",
                "bio": "KotoLagbe demo contributor",
                "gender": "prefer_not_to_say",
            },
        )

        demo_users[username] = user

    user1 = demo_users["demo_user1"]
    user2 = demo_users["demo_user2"]
    user3 = demo_users["demo_user3"]

    print("Admin: ADMIN001")
    print("Regular users:", ", ".join(demo_users.keys()))

    print("\n=== CREATING TRANSPORT LOCATIONS ===")

    location_data = [
        ("Shahbagh", "Shahbagh", "23.738900", "90.395000"),
        ("TSC", "Dhaka University", "23.733700", "90.393300"),
        ("Dhanmondi 27", "Dhanmondi", "23.746500", "90.376000"),
        ("Farmgate", "Tejgaon", "23.757500", "90.389000"),
        ("New Market", "New Market", "23.734700", "90.385400"),
        ("Motijheel", "Motijheel", "23.733000", "90.417200"),
    ]

    locations = {}

    for name, area, lat, lon in location_data:
        location, _ = Location.objects.update_or_create(
            name=name,
            area=area,
            defaults={
                "description": f"Demo transport location: {name}",
                "latitude": Decimal(lat),
                "longitude": Decimal(lon),
                "status": LocationStatus.APPROVED,
                "submitted_by": user1,
            },
        )
        locations[name] = location

    print("Locations:", len(locations))

    print("\n=== CREATING TRANSPORT MODES ===")

    modes = {}

    for name in ["Bus", "Leguna", "Rickshaw", "Walking", "CNG"]:
        mode, _ = TransportMode.objects.update_or_create(
            name=name,
            defaults={"is_active": True},
        )
        modes[name.lower()] = mode

    print("Transport modes:", len(modes))

    print("\n=== CREATING PLACES AND HIERARCHY ===")

    # Parent Places
    place_data = [
        {
            "name": "Dhaka University",
            "category": "University",
            "area": "Shahbagh",
            "address": "University of Dhaka, Dhaka",
            "description": "Main Dhaka University campus and landmarks.",
            "location": locations["Shahbagh"],
            "latitude": "23.734500",
            "longitude": "90.392500",
        },
        {
            "name": "Dhanmondi Lake",
            "category": "Park",
            "area": "Dhanmondi",
            "address": "Dhanmondi, Dhaka",
            "description": "Popular recreational lake and walking area.",
            "location": locations["Dhanmondi 27"],
            "latitude": "23.746900",
            "longitude": "90.376500",
        },
        {
            "name": "New Market",
            "category": "Shopping",
            "area": "New Market",
            "address": "New Market, Dhaka",
            "description": "Popular shopping destination.",
            "location": locations["New Market"],
            "latitude": "23.734700",
            "longitude": "90.385400",
        },
    ]

    places = {}

    for data in place_data:
        name = data["name"]
        place, _ = Place.objects.update_or_create(
            name=name,
            defaults={
                **data,
                "parent": None,
                "latitude": Decimal(data["latitude"]),
                "longitude": Decimal(data["longitude"]),
            },
        )
        places[name] = place

    # Child and grandchild Places
    child_data = [
        {
            "name": "TSC",
            "category": "University Landmark",
            "area": "Shahbagh",
            "address": "Teacher Student Centre, Dhaka University",
            "description": "The Teacher Student Centre of Dhaka University.",
            "location": locations["TSC"],
            "parent": "Dhaka University",
            "latitude": "23.733700",
            "longitude": "90.393300",
        },
        {
            "name": "Curzon Hall",
            "category": "University Landmark",
            "area": "Shahbagh",
            "address": "Curzon Hall, Dhaka University",
            "description": "Historic academic building.",
            "location": locations["Shahbagh"],
            "parent": "Dhaka University",
            "latitude": "23.728900",
            "longitude": "90.398400",
        },
        {
            "name": "Raju Sculpture",
            "category": "Monument",
            "area": "Shahbagh",
            "address": "Near TSC, Dhaka University",
            "description": "The iconic Raju Memorial Sculpture.",
            "location": locations["TSC"],
            "parent": "TSC",
            "latitude": "23.733400",
            "longitude": "90.392900",
        },
        {
            "name": "Rabindra Sarobar",
            "category": "Recreation",
            "area": "Dhanmondi",
            "address": "Dhanmondi Lake, Dhaka",
            "description": "Open-air cultural and recreational venue.",
            "location": locations["Dhanmondi 27"],
            "parent": "Dhanmondi Lake",
            "latitude": "23.746200",
            "longitude": "90.374900",
        },
    ]

    for data in child_data:
        parent = places[data["parent"]]
        name = data["name"]

        place, _ = Place.objects.update_or_create(
            name=name,
            defaults={
                **data,
                "parent": parent,
                "latitude": Decimal(data["latitude"]),
                "longitude": Decimal(data["longitude"]),
            },
        )
        places[name] = place

    print("Places:", len(places))
    print("Hierarchy:")
    print("Dhaka University -> TSC -> Raju Sculpture")
    print("Dhaka University -> Curzon Hall")
    print("Dhanmondi Lake -> Rabindra Sarobar")

    print("\n=== CREATING COMMUNITY PRICING DATA ===")

    # Lower thresholds for a small local demo.
    pricing_settings = PricingSettings.get_settings()
    pricing_settings.item_approval_threshold = 2
    pricing_settings.price_approval_threshold = 2
    pricing_settings.save()

    # Approved items for normal display and visit submissions.
    item_data = [
        (places["TSC"], "Chicken Burger", "Food", "Chicken burger at TSC.", user1),
        (places["TSC"], "Cold Coffee", "Drinks", "Iced coffee.", user2),
        (places["Curzon Hall"], "Mineral Water", "Drinks", "Bottled water.", user1),
        (places["Dhanmondi Lake"], "Boat Ride", "Activity", "Short recreational boat ride.", user2),
        (places["Rabindra Sarobar"], "Street Snacks", "Food", "Local snacks.", user3),
    ]

    items = {}

    for place, name, category, description, submitter in item_data:
        item, _ = PlaceItem.objects.update_or_create(
            place=place,
            name=name,
            defaults={
                "category": category,
                "description": description,
                "submitted_by": submitter,
                "status": ItemStatus.APPROVED,
                "reviewed_by": admin,
                "reviewed_at": timezone.now(),
            },
        )
        items[name] = item

    # Pending suggestion for moderation and community voting.
    pending_item, _ = PlaceItem.objects.update_or_create(
        place=places["TSC"],
        name="Demo Special Sandwich",
        defaults={
            "category": "Food",
            "description": "A community-suggested demo item.",
            "submitted_by": user1,
            "status": ItemStatus.PENDING,
            "reviewed_by": None,
            "reviewed_at": None,
        },
    )
    items["Demo Special Sandwich"] = pending_item

    # Two different users vote for another user's suggestion.
    PlaceItemVote.objects.get_or_create(item=pending_item, user=user2)
    PlaceItemVote.objects.get_or_create(item=pending_item, user=user3)

    # Price submissions: approved and pending.
    price1, _ = ItemPriceSubmission.objects.update_or_create(
        item=items["Chicken Burger"],
        submitted_by=user2,
        defaults={
            "price": Decimal("180.00"),
            "status": ItemStatus.APPROVED,
            "reviewed_by": admin,
            "reviewed_at": timezone.now(),
        },
    )

    pending_price, _ = ItemPriceSubmission.objects.update_or_create(
        item=items["Cold Coffee"],
        submitted_by=user1,
        defaults={
            "price": Decimal("120.00"),
            "status": ItemStatus.PENDING,
            "reviewed_by": None,
            "reviewed_at": None,
        },
    )

    ItemPriceVote.objects.get_or_create(
        price_submission=pending_price,
        user=user2,
    )
    ItemPriceVote.objects.get_or_create(
        price_submission=pending_price,
        user=user3,
    )

    print("Menu items:", len(items))
    print("Item suggestion votes:", pending_item.community_votes.count())
    print("Price submissions:", ItemPriceSubmission.objects.count())

    print("\n=== CREATING VISIT SPENDING RECORDS ===")

    # Approved visit with multiple entries.
    visit, _ = VisitSubmission.objects.get_or_create(
        place=places["TSC"],
        submitted_by=user1,
        status=ItemStatus.APPROVED,
        defaults={
            "total_spend": Decimal("0.00"),
            "reviewed_by": admin,
            "reviewed_at": timezone.now(),
        },
    )

    visit_entries = [
        (items["Chicken Burger"], "Chicken Burger", 2, Decimal("180.00")),
        (items["Cold Coffee"], "Cold Coffee", 1, Decimal("120.00")),
    ]

    for item, item_name, quantity, unit_price in visit_entries:
        VisitSubmissionItem.objects.get_or_create(
            visit=visit,
            item_name=item_name,
            defaults={
                "item": item,
                "quantity": quantity,
                "unit_price": unit_price,
            },
        )

    visit.total_spend = sum(
        (entry.quantity * entry.unit_price for entry in visit.items.all()),
        Decimal("0.00"),
    )
    visit.save()

    # A second approved visit provides another sample for average spending.
    visit2, _ = VisitSubmission.objects.get_or_create(
        place=places["TSC"],
        submitted_by=user2,
        status=ItemStatus.APPROVED,
        defaults={
            "total_spend": Decimal("0.00"),
            "reviewed_by": admin,
            "reviewed_at": timezone.now(),
        },
    )

    VisitSubmissionItem.objects.get_or_create(
        visit=visit2,
        item_name="Chicken Burger",
        defaults={
            "item": items["Chicken Burger"],
            "quantity": 1,
            "unit_price": Decimal("180.00"),
        },
    )

    visit2.total_spend = sum(
        (entry.quantity * entry.unit_price for entry in visit2.items.all()),
        Decimal("0.00"),
    )
    visit2.save()

    # Pending visit for the moderation interface.
    pending_visit, _ = VisitSubmission.objects.get_or_create(
        place=places["Dhanmondi Lake"],
        submitted_by=user3,
        status=ItemStatus.PENDING,
        defaults={"total_spend": Decimal("100.00")},
    )

    VisitSubmissionItem.objects.get_or_create(
        visit=pending_visit,
        item_name="Boat Ride",
        defaults={
            "item": items["Boat Ride"],
            "quantity": 1,
            "unit_price": Decimal("100.00"),
        },
    )

    print("Approved TSC visit totals:", visit.total_spend, visit2.total_spend)
    print("Pending visits:", VisitSubmission.objects.filter(status="pending").count())

    print("\n=== CREATING REVIEWS AND FAVORITES ===")

    review_data = [
        (places["TSC"], user1, 5, "Great place to meet friends."),
        (places["TSC"], user2, 4, "Good environment and food."),
        (places["Dhanmondi Lake"], user3, 5, "Nice place for walking."),
        (places["Curzon Hall"], user1, 5, "Beautiful historic architecture."),
    ]

    for place, user, rating, comment in review_data:
        PlaceReview.objects.update_or_create(
            place=place,
            user=user,
            defaults={
                "rating": rating,
                "comment": comment,
                "status": ItemStatus.APPROVED,
                "reviewed_by": admin,
                "reviewed_at": timezone.now(),
            },
        )

    Favorite.objects.get_or_create(user=user1, place=places["TSC"])
    Favorite.objects.get_or_create(user=user1, place=places["Dhanmondi Lake"])
    Favorite.objects.get_or_create(user=user2, place=places["Curzon Hall"])

    print("Reviews:", PlaceReview.objects.count())
    print("Favorites:", Favorite.objects.count())

    print("\n=== CREATING TRANSPORT FARE DATA ===")

    # All four endpoint combinations are represented.
    fare_data = [
        {
            "key": "location-location",
            "origin": locations["Shahbagh"],
            "destination": locations["Farmgate"],
            "origin_place": None,
            "destination_place": None,
            "mode": modes["bus"],
            "fare": Decimal("20.00"),
            "user": user1,
            "status": FareStatus.APPROVED,
        },
        {
            "key": "place-place",
            "origin": None,
            "destination": None,
            "origin_place": places["TSC"],
            "destination_place": places["Curzon Hall"],
            "mode": modes["rickshaw"],
            "fare": Decimal("40.00"),
            "user": user1,
            "status": FareStatus.APPROVED,
        },
        {
            "key": "place-location",
            "origin": None,
            "destination": locations["Farmgate"],
            "origin_place": places["TSC"],
            "destination_place": None,
            "mode": modes["rickshaw"],
            "fare": Decimal("100.00"),
            "user": user2,
            "status": FareStatus.APPROVED,
        },
        {
            "key": "location-place",
            "origin": locations["Shahbagh"],
            "destination": None,
            "origin_place": None,
            "destination_place": places["TSC"],
            "mode": modes["rickshaw"],
            "fare": Decimal("50.00"),
            "user": user3,
            "status": FareStatus.APPROVED,
        },
        {
            "key": "walking",
            "origin": None,
            "destination": None,
            "origin_place": places["TSC"],
            "destination_place": places["Raju Sculpture"],
            "mode": modes["walking"],
            "fare": None,
            "user": user2,
            "status": FareStatus.APPROVED,
        },
    ]

    fares = {}

    for data in fare_data:
        fare, _ = FareSubmission.objects.update_or_create(
            origin=data["origin"],
            destination=data["destination"],
            origin_place=data["origin_place"],
            destination_place=data["destination_place"],
            transport_mode=data["mode"],
            submitted_by=data["user"],
            defaults={
                "fare": data["fare"],
                "route_notes": "KotoLagbe demo route",
                "status": data["status"],
            },
        )
        fares[data["key"]] = fare

    # Pending fare contribution for the voting/moderation demo.
    pending_fare, _ = FareSubmission.objects.update_or_create(
        origin=locations["Shahbagh"],
        destination=locations["Motijheel"],
        origin_place=None,
        destination_place=None,
        transport_mode=modes["bus"],
        submitted_by=user1,
        defaults={
            "fare": Decimal("30.00"),
            "route_notes": "Demo pending fare contribution",
            "status": FareStatus.PENDING,
        },
    )

    FareVote.objects.get_or_create(submission=pending_fare, user=user2)
    FareVote.objects.get_or_create(submission=pending_fare, user=user3)

    print("Approved route combinations:", len(fares))
    print("Pending fare votes:", pending_fare.votes.count())

    print("\n=== CREATING REPORTS ===")

    report_data = [
        (
            "place",
            places["TSC"].id,
            {"name": "TSC", "area": "Shahbagh"},
            "outdated",
            "Demo report: place information needs verification.",
        ),
        (
            "location",
            locations["Farmgate"].id,
            {"name": "Farmgate", "area": "Tejgaon"},
            "incorrect",
            "Demo report: verify the location information.",
        ),
        (
            "item",
            items["Chicken Burger"].id,
            {"name": "Chicken Burger", "place": "TSC"},
            "other",
            "Demo report: check the submitted item information.",
        ),
    ]

    for target_type, target_id, snapshot, reason, description in report_data:
        report, created = ContentReport.objects.get_or_create(
            target_type=target_type,
            target_id=target_id,
            reporter=user3,
            reason=reason,
            defaults={
                "snapshot": snapshot,
                "description": description,
                "status": "pending",
            },
        )

        if created:
            ReportEvent.objects.create(
                report=report,
                actor=user3,
                status="pending",
                note="Demo report submitted.",
            )

    print("Reports:", ContentReport.objects.count())

    print("\n=== CREATING ADMIN ACTIVITY LOGS ===")

    AdminActivityLog.objects.get_or_create(
        actor=admin,
        action="seed",
        entity="demo",
        entity_id="week5",
        summary="Created KotoLagbe full demonstration dataset.",
    )

    print("\n=== FINAL COUNTS ===")
    print("Users:", User.objects.count())
    print("Locations:", Location.objects.count())
    print("Transport modes:", TransportMode.objects.count())
    print("Places:", Place.objects.count())
    print("Place items:", PlaceItem.objects.count())
    print("Item price submissions:", ItemPriceSubmission.objects.count())
    print("Item suggestion votes:", PlaceItemVote.objects.count())
    print("Price votes:", ItemPriceVote.objects.count())
    print("Visits:", VisitSubmission.objects.count())
    print("Visit entries:", VisitSubmissionItem.objects.count())
    print("Reviews:", PlaceReview.objects.count())
    print("Favorites:", Favorite.objects.count())
    print("Fare submissions:", FareSubmission.objects.count())
    print("Fare votes:", FareVote.objects.count())
    print("Reports:", ContentReport.objects.count())
    print("Report events:", ReportEvent.objects.count())
    print("Admin activity logs:", AdminActivityLog.objects.count())

    print("\n=== DEMO LOGIN CREDENTIALS ===")
    print("ADMIN001       / 1234")
    print("demo_user1     / demo1234")
    print("demo_user2     / demo1234")
    print("demo_user3     / demo1234")

    print("\nDEMO DATA SEED COMPLETED SUCCESSFULLY.")


seed_demo()
