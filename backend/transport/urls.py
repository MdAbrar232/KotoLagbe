from django.urls import path
from rest_framework.routers import SimpleRouter

from .views import (
    CommunityFares,
    FareVoteView,
    FareListCreate,
    LocationViewSet,
    RouteFareSummary,
    TransportModeList,
)

app_name = "transport"

router = SimpleRouter()
router.register("locations", LocationViewSet, basename="location")

urlpatterns = router.urls + [
    path("modes/", TransportModeList.as_view(), name="mode-list"),
    path(
        "fares/summary/",
        RouteFareSummary.as_view(),
        name="fare-summary",
    ),
    path("fares/community/", CommunityFares.as_view(), name="community-fares"),
    path("fares/<int:pk>/votes/", FareVoteView.as_view(), name="fare-votes"),
    path("fares/", FareListCreate.as_view(), name="fare-list"),
]
