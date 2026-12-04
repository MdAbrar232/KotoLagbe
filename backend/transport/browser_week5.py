"""Optional Chromium integration checks, run after building frontend/dist."""
import os
from io import BytesIO
from pathlib import Path
from tempfile import TemporaryDirectory

from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import LiveServerTestCase, override_settings
from PIL import Image
from playwright.sync_api import expect, sync_playwright

from administration.browser_workflow import DIST
from places.models import Place, PlaceItem, PlacePhoto
from transport.models import Location, TransportMode


@override_settings(ROOT_URLCONF="administration.browser_workflow", FARE_APPROVAL_THRESHOLD=1)
class WeekFiveBrowserTests(LiveServerTestCase):
    def setUp(self):
        self.assertTrue((Path(DIST) / "index.html").exists(), "Run npm run build in frontend first.")
        self.enterContext(override_settings(MEDIA_ROOT=self.enterContext(TemporaryDirectory())))
        for name in ("writer", "reader", "staff"):
            get_user_model().objects.create_user(name, password="test-browser-password", is_staff=name == "staff")
        self.place = Place.objects.create(name="Map Café", category="Cafe", area="Farmgate", latitude="23.760000", longitude="90.390000")
        self.other = Place.objects.create(name="Garden Table", category="Restaurant", area="Farmgate")
        self.stop = Location.objects.create(name="Gate Stop", area="Farmgate", latitude=23.77, longitude=90.41, status="approved")
        self.other_stop = Location.objects.create(name="Market Stop", area="Farmgate", latitude=23.78, longitude=90.42, status="approved")
        self.item = PlaceItem.objects.create(place=self.place, name="Lunch menu", status="approved", category="Lunch")
        data = BytesIO()
        Image.new("RGB", (6, 6), color="orange").save(data, format="PNG")
        self.photo = PlacePhoto.objects.create(place=self.place, caption="Café doorway", status="approved",
                      image=SimpleUploadedFile("door.png", data.getvalue(), content_type="image/png"))
        for name in ("Bus", "Rickshaw", "CNG", "Leguna", "Walking"):
            TransportMode.objects.get_or_create(name=name)
        pw = self.enterContext(sync_playwright())
        self.browser = pw.chromium.launch(executable_path=os.environ.get("KOTOLAGBE_TEST_CHROMIUM"))
        self.addCleanup(self.browser.close)
        self.errors = []

    def page(self, user):
        page = self.browser.new_page()
        page.set_default_timeout(8000)
        page.on("pageerror", lambda error: self.errors.append(str(error)))
        # Point the original ZIP's fixed development API host at this test's real Django server.
        page.add_init_script("""const originalFetch = window.fetch.bind(window);
            window.fetch = (url, options) => originalFetch(typeof url === 'string'
                ? url.replace('http://127.0.0.1:8000/api/', location.origin + '/api/') : url, options);""")
        page.route("https://*.tile.openstreetmap.org/**", lambda route: route.abort())
        page.route("https://fonts.googleapis.com/**", lambda route: route.abort())
        page.goto(self.live_server_url)
        page.get_by_role("button", name="Sign in", exact=True).click()
        page.get_by_placeholder("Enter your username").fill(user)
        page.get_by_placeholder("Enter your password").fill("test-browser-password")
        page.locator("button[type=submit]").click()
        expect(page.get_by_text("Hi, " + user, exact=True)).to_be_visible()
        return page

    def transport(self, page):
        page.locator("button.brand-button").click()
        page.get_by_role("button", name="Explore transport fares").click()
        expect(page.get_by_role("combobox", name="Origin", exact=True)).to_be_visible()

    def report(self, page, label):
        control = page.locator(".report-control").filter(has=page.get_by_role("button", name="Report " + label, exact=True))
        control.get_by_role("button", name="Report " + label, exact=True).click()
        panel = control.locator("form.report-form")
        panel.get_by_role("combobox", name="Reason", exact=True).select_option("incorrect")
        panel.get_by_label("Details (optional)").fill("Please check the displayed information.")
        panel.get_by_role("button", name="Send report").click()
        expect(control.get_by_role("status")).to_contain_text("submitted for review")

    def test_typed_picker_map_submission_votes_and_approval(self):
        writer = self.page("writer")
        self.transport(writer)
        # Select both marker classes, including a place, on the actual Leaflet map.
        writer.locator(".leaflet-marker-icon.custom-map-icon").first.click()
        writer.get_by_role("button", name="Select as route endpoint").click()
        expect(writer.get_by_role("combobox", name="Origin", exact=True)).to_have_value("place:" + str(self.place.pk))
        writer.locator(".leaflet-marker-icon:not(.custom-map-icon)").first.click()
        writer.get_by_role("button", name="Select as route stop").click()
        expect(writer.get_by_role("combobox", name="Destination", exact=True)).to_have_value("location:" + str(self.stop.pk))
        writer.get_by_role("button", name="Submit a route", exact=True).click()
        origin, dest = writer.get_by_role("combobox", name="Origin", exact=True), writer.get_by_role("combobox", name="Destination", exact=True)
        mode = writer.get_by_role("combobox", name="Transport mode", exact=True)
        for a, b, bus in [("location:" + str(self.stop.pk), "location:" + str(self.other_stop.pk), True),
                          ("location:" + str(self.stop.pk), "place:" + str(self.other.pk), False),
                          ("place:" + str(self.place.pk), "location:" + str(self.stop.pk), False),
                          ("place:" + str(self.place.pk), "place:" + str(self.other.pk), False)]:
            dest.select_option("")
            origin.select_option(a)
            dest.select_option(b)
            names = mode.locator("option").all_text_contents()
            self.assertEqual("Bus" in names, bus)
            self.assertEqual("Rickshaw" in names, not bus)
            self.assertIn("Walking", names)
        mode.select_option(label="Rickshaw")
        writer.get_by_label("Fare paid (BDT)").fill("40")
        writer.get_by_label("Route notes (optional)").fill("Via the east entrance")
        writer.get_by_role("button", name="Submit route", exact=True).click()
        expect(writer.get_by_text("Your submission", exact=True)).to_be_visible()
        reader = self.page("reader")
        self.transport(reader)
        reader.get_by_role("button", name="Community submissions", exact=True).click()
        reader.get_by_role("button", name="Upvote", exact=True).click()
        expect(reader.get_by_text("1 vote", exact=True)).to_be_visible()
        expect(reader.locator(".tr-meta").filter(has_text="approved")).to_be_visible()
        reader.get_by_role("button", name="Remove vote").click()
        expect(reader.get_by_text("0 votes", exact=True)).to_be_visible()
        reader.get_by_role("button", name="Find fares").click()
        expect(reader.get_by_text("Via the east entrance")).to_be_visible()
        self.assertEqual(self.errors, [])

    def test_report_controls_and_admin_history(self):
        member = self.page("writer")
        member.get_by_role("heading", name="Map Café", exact=True).click()
        for label in ("Map Café", "Lunch menu", "Café doorway"):
            self.report(member, label)
        self.transport(member)
        member.get_by_role("button", name="Locations", exact=True).click()
        self.report(member, "Gate Stop")
        reports = member.evaluate("""async () => (await fetch('/api/reports/', {
            headers: {Authorization: 'Bearer ' + localStorage.getItem('access')}})).json()""")
        ids = {report["target_type"]: report["id"] for report in reports}
        self.assertEqual(set(ids), {"place", "photo", "item", "location"})
        admin = self.page("staff")
        admin.get_by_role("button", name="Admin Panel", exact=True).click()
        admin.get_by_role("button", name="Content reports", exact=True).click()
        admin.get_by_role("button", name=f"Inspect report #{ids['photo']}", exact=True).click()
        panel = admin.get_by_role("article", name="Report details")
        expect(panel.locator("img")).to_be_visible()
        panel.get_by_role("button", name="Save decision").click()
        expect(panel.get_by_text("Handled by staff", exact=False)).to_be_visible()
        panel.get_by_role("combobox", name="Decision", exact=True).select_option("action_taken")
        panel.get_by_role("combobox", name="Content action", exact=True).select_option("hide")
        panel.get_by_role("button", name="Save decision").click()
        expect(panel.get_by_text("Removed from public listings.", exact=False)).to_be_visible()
        admin.get_by_role("button", name="Frequently reported").click()
        admin.get_by_role("button", name="Gate Stop · location", exact=False).click()
        admin.get_by_role("button", name=f"Inspect report #{ids['location']}", exact=True).click()
        panel.get_by_role("combobox", name="Decision", exact=True).select_option("dismissed")
        panel.get_by_role("button", name="Save decision").click()
        expect(panel.get_by_text("Dismissed · staff", exact=False)).to_be_visible()
        visible_photos = member.evaluate("async url => (await fetch(url)).json()", f"/api/places/{self.place.pk}/photos/")
        self.assertEqual(visible_photos, [])
        self.assertEqual(self.errors, [])
