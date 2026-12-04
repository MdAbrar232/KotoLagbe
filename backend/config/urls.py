from django.contrib import admin
from django.urls import path, include

from administration.reports import MyReports

urlpatterns = [
    path("api/reports/", MyReports.as_view(), name="my-content-reports"),
    path("admin/", admin.site.urls),
    path("api/transport/", include("transport.urls")),
    path("api/places/", include("places.urls")),
    path("api/accounts/", include("accounts.urls")),
    path("api/admin/", include("administration.urls")),
]
