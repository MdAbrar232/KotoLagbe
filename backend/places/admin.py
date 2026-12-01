
from django.contrib import admin

from .models import Place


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
