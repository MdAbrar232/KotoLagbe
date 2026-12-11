from decimal import Decimal
from django.contrib.auth import get_user_model
from django.db import transaction
from django.utils import timezone
from places.models import PlaceItem, ItemPriceSubmission, ItemStatus
from places.views import submission_moderation_fields

User = get_user_model()

normal_user = User.objects.get(id=6)
admin_user = User.objects.get(id=2)

assert not normal_user.is_staff, "User 6 must be a normal user."
assert admin_user.is_staff, "User 2 must be an admin."

with transaction.atomic():
    borhani = PlaceItem.objects.get(id=3)

    # A normal user's price should remain pending.
    normal_defaults = submission_moderation_fields(normal_user)
    normal_price, normal_created = ItemPriceSubmission.objects.get_or_create(
        item=borhani,
        submitted_by=normal_user,
        price=Decimal("80.00"),
        defaults=normal_defaults,
    )

    # An admin's price should be approved immediately.
    admin_defaults = submission_moderation_fields(admin_user)
    admin_price, admin_created = ItemPriceSubmission.objects.get_or_create(
        item=borhani,
        submitted_by=admin_user,
        price=Decimal("77.00"),
        defaults=admin_defaults,
    )

    # Create the same item at another place for price comparison.
    other_item = PlaceItem.objects.filter(
        place_id=2,
        name__iexact="Borhani",
        category="Food",
    ).first()

    if other_item is None:
        other_item = PlaceItem.objects.create(
            place_id=2,
            name="Borhani",
            category="Food",
            description="Sample item for price comparison testing.",
            submitted_by=admin_user,
            status=ItemStatus.APPROVED,
            reviewed_by=admin_user,
            reviewed_at=timezone.now(),
            rejection_reason="",
        )

    if other_item.status == ItemStatus.APPROVED:
        other_defaults = submission_moderation_fields(admin_user)
        other_price, other_created = ItemPriceSubmission.objects.get_or_create(
            item=other_item,
            submitted_by=admin_user,
            price=Decimal("85.00"),
            defaults=other_defaults,
        )
    else:
        print("WARNING: The Borhani listing at Star Kabab is not approved.")
        other_created = False

print("\nTEST DATA RESULT")
print("Normal user's price:", normal_price.price, normal_price.status)
print("Admin's price:", admin_price.price, admin_price.status)
print("Second place item:", other_item.name, other_item.place.name, other_item.status)
print("Second place price created:", other_created)

print("\nAPPROVED BORHANI PRICES")
for row in ItemPriceSubmission.objects.filter(
    item__name__iexact="Borhani",
    status=ItemStatus.APPROVED,
).select_related("item", "item__place").order_by("item__place__name", "price"):
    print(row.item.place.name, "|", row.price, "|", row.status)

