from decimal import Decimal
from django.contrib.auth import get_user_model
from django.db import transaction
from django.utils import timezone

from accounts.models import UserProfile, StatusPost
from places.models import Place, PlaceItem, ItemPriceSubmission, PlaceReview, Favorite
from transport.models import Location, TransportMode, FareSubmission

User = get_user_model()


@transaction.atomic
def seed_demo_data():
    admin = User.objects.get(username="ADMIN001")

    # 1. Demo users
    demo_users = []

    for username, full_name, area in [
        ("DEMO001", "Rahim Ahmed", "Dhanmondi"),
        ("DEMO002", "Nusrat Jahan", "New Market"),
        ("DEMO003", "Tanvir Hasan", "Mohammadpur"),
    ]:
        user, created = User.objects.get_or_create(
            username=username,
            defaults={"email": f"{username.lower()}@demo.com"}
        )

        if created:
            user.set_password("Demo1234!")
            user.save()

        UserProfile.objects.update_or_create(
            user=user,
            defaults={
                "full_name": full_name,
                "location": area,
                "gender": "prefer_not_to_say",
                "bio": "KotoLagbe demo account",
            }
        )
        demo_users.append(user)

    # 2. Locations
    location_data = [
        ("Dhanmondi 27", "Dhanmondi", "23.746500", "90.376000"),
        ("Farmgate", "Tejgaon", "23.757500", "90.389000"),
        ("Mirpur 10", "Mirpur", "23.806700", "90.368600"),
        ("Shahbag", "Shahbag", "23.738900", "90.395000"),
        ("New Market", "New Market", "23.734700", "90.385400"),
        ("Gulshan 2", "Gulshan", "23.792500", "90.407800"),
        ("Banani", "Banani", "23.793700", "90.406600"),
        ("Mohammadpur Bus Stand", "Mohammadpur", "23.762000", "90.358500"),
    ]

    locations = {}

    for name, area, lat, lon in location_data:
        location, _ = Location.objects.get_or_create(
            name=name,
            area=area,
            defaults={
                "latitude": Decimal(lat),
                "longitude": Decimal(lon),
                "description": f"Demo location in {area}, Dhaka",
                "status": "approved",
                "submitted_by": admin,
            }
        )

        if location.status != "approved":
            location.status = "approved"
            location.save(update_fields=["status"])

        locations[name] = location

    # 3. Transport modes
    modes = {}

    for name in ["Bus", "CNG", "Rickshaw", "Leguna"]:
        mode, _ = TransportMode.objects.get_or_create(
            name=name,
            defaults={"is_active": True}
        )
        modes[name] = mode

    # 4. Places
    place_data = [
        ("North End Coffee Roasters", "Cafe", "Banani",
         "Banani", "Coffee shop serving specialty coffee and refreshments."),
        ("Star Kabab", "Restaurant", "Dhanmondi",
         "Dhanmondi 27", "Popular restaurant serving Bangladeshi food and kebabs."),
        ("Tabaq Coffee", "Cafe", "Gulshan",
         "Gulshan 2", "Coffee shop offering coffee and light refreshments."),
        ("Kacchi Bhai", "Restaurant", "Dhanmondi",
         "Dhanmondi 27", "Restaurant specializing in kacchi biryani."),
        ("New Market", "Shopping", "New Market",
         "New Market", "Popular shopping destination in Dhaka."),
        ("Bashundhara City", "Shopping Mall", "Panthapath",
         "Shahbag", "Shopping mall with retail stores and restaurants."),
        ("Town Hall Market", "Market", "Mohammadpur",
         "Mohammadpur Bus Stand", "Local market for groceries and everyday essentials."),
        ("Dhaka College", "Education", "New Market",
         "New Market", "Educational institution near Science Lab."),
    ]

    places = {}

    for name, category, area, location_name, description in place_data:
        place, created = Place.objects.get_or_create(
            name=name,
            defaults={
                "category": category,
                "area": area,
                "address": f"{area}, Dhaka",
                "description": description,
                "location": locations[location_name],
            }
        )

        # Associate existing places with their locations.
        changed = False

        if not place.location_id:
            place.location = locations[location_name]
            changed = True

        if not place.description:
            place.description = description
            changed = True

        if changed:
            place.save()

        places[name] = place

    # 5. Place items and approved prices
    item_data = [
        ("Star Kabab", "Chicken Kebab", "Food", "180"),
        ("Star Kabab", "Paratha", "Food", "20"),
        ("Star Kabab", "Chicken Grill", "Food", "220"),
        ("Kacchi Bhai", "Chicken Kacchi", "Food", "250"),
        ("Kacchi Bhai", "Borhani", "Drinks", "60"),
        ("Tabaq Coffee", "Cappuccino", "Drinks", "280"),
        ("Tabaq Coffee", "Latte", "Drinks", "300"),
        ("North End Coffee Roasters", "Americano", "Drinks", "220"),
        ("North End Coffee Roasters", "Cappuccino", "Drinks", "280"),
        ("Town Hall Market", "Rice (1 kg)", "Groceries", "75"),
        ("Town Hall Market", "Eggs (1 dozen)", "Groceries", "150"),
        ("New Market", "T-Shirt", "Clothing", "350"),
    ]

    items = {}

    for place_name, item_name, category, price in item_data:
        item, _ = PlaceItem.objects.get_or_create(
            place=places[place_name],
            name=item_name,
            defaults={
                "category": category,
                "description": f"Demo listing for {item_name}",
                "submitted_by": admin,
                "status": "approved",
                "reviewed_by": admin,
                "reviewed_at": timezone.now(),
            }
        )

        items[(place_name, item_name)] = item

        ItemPriceSubmission.objects.get_or_create(
            item=item,
            price=Decimal(price),
            submitted_by=admin,
            defaults={
                "status": "approved",
                "reviewed_by": admin,
                "reviewed_at": timezone.now(),
            }
        )

    # 6. Approved reviews
    review_data = [
        ("Star Kabab", 5, "Good food and reasonable prices."),
        ("Kacchi Bhai", 4, "The kacchi was tasty."),
        ("New Market", 4, "Lots of shopping options."),
        ("Bashundhara City", 5, "Great place for shopping."),
        ("Dhaka College", 4, "A well-known educational institution."),
        ("Tabaq Coffee", 5, "Nice coffee and a comfortable environment."),
    ]

    for index, (place_name, rating, comment) in enumerate(review_data):
        user = demo_users[index % len(demo_users)]

        PlaceReview.objects.get_or_create(
            place=places[place_name],
            user=user,
            defaults={
                "rating": rating,
                "comment": comment,
                "status": "approved",
                "reviewed_by": admin,
                "reviewed_at": timezone.now(),
            }
        )

    # 7. Approved transport fares
    fare_data = [
        ("Dhanmondi 27", "Science Lab", "Rickshaw", "50"),
        ("Dhanmondi 27", "New Market", "CNG", "100"),
        ("Farmgate", "Shahbag", "Bus", "20"),
        ("New Market", "Shahbag", "Rickshaw", "60"),
        ("Mohammadpur Bus Stand", "Dhanmondi 27", "CNG", "150"),
        ("Mirpur 10", "Farmgate", "Bus", "30"),
        ("Gulshan 2", "Banani", "Rickshaw", "60"),
    ]

    # Reuse the existing Science Lab location.
    locations["Science Lab"], _ = Location.objects.get_or_create(
        name="Science Lab",
        area="Dhanmondi",
        defaults={
            "latitude": Decimal("23.740800"),
            "longitude": Decimal("90.384200"),
            "description": "Science Lab area, Dhaka",
            "status": "approved",
            "submitted_by": admin,
        }
    )

    for origin, destination, mode, fare in fare_data:
        FareSubmission.objects.get_or_create(
            origin=locations[origin],
            destination=locations[destination],
            transport_mode=modes[mode],
            fare=Decimal(fare),
            submitted_by=admin,
            defaults={"status": "approved"}
        )

    # 8. Favorites
    favorites = [
        (demo_users[0], "Star Kabab"),
        (demo_users[0], "North End Coffee Roasters"),
        (demo_users[1], "New Market"),
        (demo_users[1], "Tabaq Coffee"),
        (demo_users[2], "Bashundhara City"),
    ]

    for user, place_name in favorites:
        Favorite.objects.get_or_create(
            user=user,
            place=places[place_name]
        )

    # 9. Pending contributions for moderation demo
    pending_item, _ = PlaceItem.objects.get_or_create(
        place=places["Star Kabab"],
        name="Budget Lunch Combo",
        defaults={
            "category": "Food",
            "description": "Demo pending item submission.",
            "submitted_by": demo_users[0],
            "status": "pending",
        }
    )

    ItemPriceSubmission.objects.get_or_create(
        item=pending_item,
        price=Decimal("150.00"),
        submitted_by=demo_users[0],
        defaults={"status": "pending"}
    )

    PlaceReview.objects.get_or_create(
        place=places["North End Coffee Roasters"],
        user=demo_users[0],
        defaults={
            "rating": 4,
            "comment": "A demo review awaiting moderation.",
            "status": "pending",
        }
    )

    FareSubmission.objects.get_or_create(
        origin=locations["Farmgate"],
        destination=locations["Mirpur 10"],
        transport_mode=modes["Leguna"],
        fare=Decimal("40.00"),
        submitted_by=demo_users[1],
        defaults={"status": "pending"}
    )

    # 10. Demo status posts
    for user, content in [
        (demo_users[0], "Found a great food spot in Dhanmondi!"),
        (demo_users[1], "Looking for affordable shopping options."),
        (demo_users[2], "Sharing useful places around Mohammadpur."),
    ]:
        StatusPost.objects.get_or_create(
            author=user,
            content=content
        )

    print("Demo data successfully created.")
    print("Places:", Place.objects.count())
    print("Items:", PlaceItem.objects.count())
    print("Prices:", ItemPriceSubmission.objects.count())
    print("Reviews:", PlaceReview.objects.count())
    print("Favorites:", Favorite.objects.count())
    print("Fares:", FareSubmission.objects.count())


seed_demo_data()
