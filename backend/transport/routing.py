"""Endpoint compatibility shared by the public API, voting and moderation."""
from django.conf import settings
from django.db.models import Q
from django.db.models.functions import Lower, Trim

LOCATION_PAIR = "location-location"
PLACE_PAIRS = ("place-place", "place-location", "location-place")
ALL_PAIRS = (LOCATION_PAIR, *PLACE_PAIRS)
MODE_PAIRS = {
    "bus": (LOCATION_PAIR,),
    "leguna": (LOCATION_PAIR,),
    "rickshaw": PLACE_PAIRS,
    "walking": ALL_PAIRS,
    "cng": ALL_PAIRS,
}


def mode_rules():
    extra = getattr(settings, "TRANSPORT_EXTRA_MODE_RULES", {})
    return {**{name.strip().lower(): tuple(pairs) for name, pairs in extra.items()}, **MODE_PAIRS}


def pairs_for(mode):
    return mode_rules().get(mode.name.strip().lower(), ())


def is_walking(mode):
    return mode.name.strip().lower() == "walking"


def endpoint_kind(obj):
    return "place" if obj._meta.label_lower == "places.place" else "location"


def describes_endpoint(obj):
    return {"id": obj.pk, "type": endpoint_kind(obj), "name": obj.name, "area": obj.area}


def route_problem(origin, destination, mode):
    if origin == destination:
        return "Choose a different destination."
    if any(endpoint_kind(obj) == "location" and obj.status != "approved" for obj in (origin, destination)):
        return "Both transport locations must be approved."
    if not mode.is_active:
        return "This transport mode is inactive."
    pair = f"{endpoint_kind(origin)}-{endpoint_kind(destination)}"
    if pair not in pairs_for(mode):
        return "This mode does not serve this combination of endpoints."
    return None


def routable(queryset):
    """Exclude stale or incompatible offers without changing historical records."""
    rules = mode_rules()
    allowed = Q(pk__in=[])
    for pair in ALL_PAIRS:
        start, end = pair.split("-")
        allowed |= Q(
            origin_place__isnull=start == "location",
            destination_place__isnull=end == "location",
            mode_key__in=[key for key, pairs in rules.items() if pair in pairs],
        )
    return queryset.alias(mode_key=Lower(Trim("transport_mode__name"))).filter(
        Q(origin__isnull=True) | Q(origin__status="approved"),
        Q(destination__isnull=True) | Q(destination__status="approved"),
        allowed, transport_mode__is_active=True,
    )
