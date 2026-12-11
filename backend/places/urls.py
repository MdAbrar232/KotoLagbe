
from django.urls import path

from .views import (
    PlaceListCreateAPIView,
    PlaceDetailAPIView,
    PlaceItemListAPIView,
    CommunityPlaceItemListAPIView,
    SuggestPlaceItemAPIView,
    ItemPriceSubmissionListCreateAPIView,
    RecentPriceChangesAPIView,
    CommunityItemPriceListAPIView,
    PlaceItemVoteAPIView,
    ItemPriceVoteAPIView,
    VisitSubmissionListCreateAPIView,
    PlaceReviewListCreateAPIView,
    PlaceReviewDetailAPIView,
    MyPlaceReviewAPIView,
    PlacePhotoListCreateAPIView,
    MyPlacePhotoListAPIView,
    PlacePhotoImageAPIView,
    FavoriteListCreateAPIView,
    FavoriteDeleteAPIView,
)


urlpatterns = [
    # Places
    path("", PlaceListCreateAPIView.as_view(), name="place-list-create"),
    path("<int:pk>/", PlaceDetailAPIView.as_view(), name="place-detail"),

    # Favorites
    path(
        "favorites/",
        FavoriteListCreateAPIView.as_view(),
        name="favorite-list-create",
    ),
    path(
        "favorites/<int:place_id>/",
        FavoriteDeleteAPIView.as_view(),
        name="favorite-delete",
    ),

    # Approved items
    path(
        "items/",
        PlaceItemListAPIView.as_view(),
        name="item-list",
    ),

    # Community item suggestions
    path(
        "items/suggest/",
        SuggestPlaceItemAPIView.as_view(),
        name="item-suggest",
    ),
    path(
        "items/suggestions/",
        CommunityPlaceItemListAPIView.as_view(),
        name="community-item-suggestions",
    ),
    path(
        "items/<int:item_id>/votes/",
        PlaceItemVoteAPIView.as_view(),
        name="item-votes",
    ),

    # Recently approved price changes
    path("price-changes/recent/", RecentPriceChangesAPIView.as_view(), name="recent-price-changes"),

    # Item price submissions
    path(
        "items/<int:item_id>/prices/",
        ItemPriceSubmissionListCreateAPIView.as_view(),
        name="item-price-list-create",
    ),
    path(
        "items/<int:item_id>/price-contributions/",
        CommunityItemPriceListAPIView.as_view(),
        name="community-item-prices",
    ),
    path(
        "price-submissions/<int:submission_id>/votes/",
        ItemPriceVoteAPIView.as_view(),
        name="price-submission-votes",
    ),

    # Experience-based visit submissions
    path(
        "visits/",
        VisitSubmissionListCreateAPIView.as_view(),
        name="visit-list-create",
    ),

    # Place photos
    path(
        "photos/<int:pk>/image/",
        PlacePhotoImageAPIView.as_view(),
        name="place-photo-image",
    ),
    path(
        "<int:place_id>/photos/",
        PlacePhotoListCreateAPIView.as_view(),
        name="place-photo-list-create",
    ),
    path(
        "<int:place_id>/photos/mine/",
        MyPlacePhotoListAPIView.as_view(),
        name="my-place-photos",
    ),

    # Place reviews
    path(
        "<int:place_id>/reviews/",
        PlaceReviewListCreateAPIView.as_view(),
        name="place-review-list-create",
    ),
    path(
        "<int:place_id>/reviews/mine/",
        MyPlaceReviewAPIView.as_view(),
        name="my-place-review",
    ),
    path(
        "<int:place_id>/reviews/<int:pk>/",
        PlaceReviewDetailAPIView.as_view(),
        name="place-review-detail",
    ),
]
