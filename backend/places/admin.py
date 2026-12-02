
from django.contrib import admin

from .models import Place, PricingSettings


@admin.register(Place)
class PlaceAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "name",
        "category",
        "area",
        "latitude",
        "longitude",
        "location",
        "parent",
    )

    list_filter = (
        "category",
        "area",
    )

    search_fields = (
        "name",
        "area",
        "address",
    )

    list_editable = (
        "latitude",
        "longitude",
    )


@admin.register(PricingSettings)
class PricingSettingsAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "item_approval_threshold",
        "price_approval_threshold",
    )

    def has_add_permission(self, request):
        return not PricingSettings.objects.exists()

    def has_delete_permission(self, request, obj=None):
        return False
