import { API_BASE } from "./services/api.js";

import TransportPage from "./transport/TransportPage.jsx";
import TransportDiscovery from "./transport/TransportDiscovery.jsx";
import { useEffect, useState } from "react";
import "./App.css";
import Icon from "./Icon.jsx";
import PlaceCard from "./PlaceCard.jsx";
import cityCover from "./assets/photos/lalbagh-fort.jpg";
import { budgets, directoryCategories, matchesBudget, placeKind } from "./placeGuide.js";
import kotolagbeMark from "./assets/kotolagbe-mark.png";
import LocationDetails from "./LocationDetails";
import PlaceDetails from "./PlaceDetails";
import AdminPanel from "./AdminPanel";
import RecentPriceChanges from "./RecentPriceChanges.jsx";
import PriceComparison from "./PriceComparison.jsx";
import Profile from "./profile.jsx";
import Login from "./login.jsx";
import Register from "./register.jsx";

const API_URL = `${API_BASE}/places`;

function workspaceHash() {
  const hash = window.location.hash;
  return /^#\/(admin|transport)(?:[/?]|$)/.test(hash) ? hash : "";
}

function App() {
  const [places, setPlaces] = useState([]);
  const [favorites, setFavorites] = useState([]);
  const [favoriteError, setFavoriteError] = useState("");
  const [favoriteBusyIds, setFavoriteBusyIds] = useState(new Set());

  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [ordering, setOrdering] = useState("");
  const [budget, setBudget] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [workspace, setWorkspace] = useState(workspaceHash);
  const [publicPage, setPublicPage] = useState("home");
  const page = workspace ? workspace.split(/[/?]/)[1] : publicPage;

  useEffect(() => {
    function syncWorkspace() {
      setWorkspace(workspaceHash());
    }
    window.addEventListener("hashchange", syncWorkspace);
    return () => window.removeEventListener("hashchange", syncWorkspace);
  }, []);

  function setPage(target) {
    const hash = target === "admin" || target === "transport" ? "#/" + target : "";
    if (hash !== workspaceHash()) {
      window.history.pushState(null, "", hash || window.location.pathname + window.location.search);
      setWorkspace(hash);
    }
    if (!hash) setPublicPage(target);
    else window.scrollTo(0, 0);
  }
  const [selectedPlaceId, setSelectedPlaceId] = useState(null);
  const [placeEntry, setPlaceEntry] = useState("overview");
  const [selectedLocationId, setSelectedLocationId] = useState(null);
  const [tripDestination, setTripDestination] = useState(null);

  const [username, setUsername] = useState(
    localStorage.getItem("username") || ""
  );

  const [accessToken, setAccessToken] = useState(
    localStorage.getItem("access") || ""
  );

  const [favoriteLoading, setFavoriteLoading] = useState(Boolean(accessToken));
  const [isStaff, setIsStaff] = useState(false);
  const [formUsername, setFormUsername] = useState("");

  const apiCategory = category === "Cafe" || category === "Restaurant" ? category : "";
  const localCategory = apiCategory ? "" : category;
  const needsAllPages = Boolean(localCategory || budget);
  const visiblePlaces = places.filter((place) =>
    (!localCategory || placeKind(place) === localCategory) && matchesBudget(place, budget)
  );

  const favoriteIds = new Set(favorites.map((place) => place.id));

  const activePage =
    (!accessToken &&
      (page === "admin" || page === "profile" || page === "favorites")) ||
    (page === "admin" && !isStaff)
      ? "home"
      : page;

  // Verify staff permissions.
  useEffect(() => {
    if (!accessToken) {
      return;
    }

    const controller = new AbortController();

    async function verifyStaff() {
      try {
        const response = await fetch(
          `${API_BASE}/admin/stats/`,
          {
            headers: {
              Authorization: `Bearer ${accessToken}`,
            },
            signal: controller.signal,
          }
        );

        setIsStaff(response.ok);
      } catch (err) {
        if (err.name !== "AbortError") {
          setIsStaff(false);
        }
      }
    }

    verifyStaff();

    return () => controller.abort();
  }, [accessToken]);

  // Load places.
  useEffect(() => {
    const controller = new AbortController();

    async function fetchPlaces() {
      setLoading(true);
      setError("");

      const params = new URLSearchParams();

      if (search.trim()) params.set("search", search.trim());
      if (apiCategory) params.set("category", apiCategory);
      if (ordering) params.set("ordering", ordering);

      try {
        const url = new URL(`${API_URL}/`, window.location.origin);
        url.search = params.toString();
        const rows = [];
        const pages = new Set();

        // A local filter may match a place on a later Django results page.
        while (!pages.has(url.href)) {
          pages.add(url.href);
          const response = await fetch(url, { signal: controller.signal });
          if (!response.ok) throw new Error("Failed to load places.");
          const data = await response.json();
          const pageRows = Array.isArray(data) ? data : data.results || [];
          for (const row of pageRows) rows.push(row);
          if (!needsAllPages || !data.next) break;
          url.search = new URL(data.next, url).search;
        }
        if (!controller.signal.aborted) setPlaces(rows);
      } catch (err) {
        if (err.name !== "AbortError") {
          setError("Could not load places. Check that Django is running.");
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    const timeout = setTimeout(fetchPlaces, 250);

    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [search, apiCategory, ordering, needsAllPages]);

  // Load the logged-in user's favorites.
  useEffect(() => {
    if (!accessToken) {
      return;
    }

    const controller = new AbortController();

    async function fetchFavorites() {

      try {
        const response = await fetch(`${API_URL}/favorites/`, {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
          signal: controller.signal,
        });

        if (!response.ok) {
          throw new Error("Could not load your favorites.");
        }

        const data = await response.json();
        setFavorites(Array.isArray(data) ? data : data.results || []);
      } catch (err) {
        if (err.name !== "AbortError") {
          setFavoriteError(err.message);
        }
      } finally {
        if (!controller.signal.aborted) {
          setFavoriteLoading(false);
        }
      }
    }

    fetchFavorites();

    return () => controller.abort();
  }, [accessToken]);

  function openPage(nextPage) {
    if (nextPage !== "transport") setTripDestination(null);
    setPage(nextPage);
  }

  function planTripTo(place) {
    setTripDestination(place);
    setPage("transport");
  }

  function openPlace(placeId, entry = "overview") {
    setPlaceEntry(entry);
    setTripDestination(null);
    setSelectedPlaceId(placeId);
    setPage("details");
  }

  function openLocation(locationId) {
    setPlaceEntry("overview");
    setSelectedLocationId(locationId);
    setPage("location-details");
  }

  function handleLoginSuccess(data, stayOnTrip = false) {
    setFavoriteLoading(true);
    setFavoriteError("");
    setAccessToken(data.access);
    setUsername(data.username);
    if (!stayOnTrip) setPage("home");
  }

  function handleRegistered(registeredUsername) {
    setFormUsername(registeredUsername);
    setPage("login");
  }

  function handleLogout() {
    localStorage.removeItem("access");
    localStorage.removeItem("refresh");
    localStorage.removeItem("username");

    setAccessToken("");
    setUsername("");
    setIsStaff(false);
    setFavorites([]);
    setFavoriteError("");
    setFormUsername("");
    setTripDestination(null);
    setPage("home");
  }

  function isFavoriteBusy(placeId) {
    return Boolean(accessToken) && (favoriteLoading || favoriteBusyIds.has(placeId));
  }

  async function toggleFavorite(place) {
    if (!accessToken) {
      setPage("login");
      return;
    }

    if (isFavoriteBusy(place.id)) return;

    setFavoriteBusyIds((previous) => {
      const next = new Set(previous);
      next.add(place.id);
      return next;
    });

    setFavoriteError("");

    const alreadyFavorite = favoriteIds.has(place.id);

    try {
      const response = await fetch(
        alreadyFavorite
          ? `${API_URL}/favorites/${place.id}/`
          : `${API_URL}/favorites/`,
        {
          method: alreadyFavorite ? "DELETE" : "POST",
          headers: {
            Authorization: `Bearer ${accessToken}`,
            ...(alreadyFavorite
              ? {}
              : { "Content-Type": "application/json" }),
          },
          ...(alreadyFavorite
            ? {}
            : { body: JSON.stringify({ place: place.id }) }),
        }
      );

      if (!response.ok) {
        throw new Error(
          alreadyFavorite
            ? "Could not remove this favorite."
            : "Could not add this favorite."
        );
      }

      if (alreadyFavorite) {
        setFavorites((previous) =>
          previous.filter((item) => item.id !== place.id)
        );
      } else {
        setFavorites((previous) => {
          if (previous.some((item) => item.id === place.id)) {
            return previous;
          }
          return [...previous, place];
        });
      }
    } catch (err) {
      setFavoriteError(err.message);
    } finally {
      setFavoriteBusyIds((previous) => {
        const next = new Set(previous);
        next.delete(place.id);
        return next;
      });
    }
  }

  function renderPlaceCard(place) {
    return (
      <PlaceCard key={place.id} place={place} isFavorite={favoriteIds.has(place.id)}
        isBusy={isFavoriteBusy(place.id)} onOpen={openPlace} onFavorite={toggleFavorite} />
    );
  }

  function navButton(target, label, icon, selected = activePage === target) {
    return (
      <button type="button" className="nav-page" aria-current={selected ? "page" : undefined}
        onClick={() => openPage(target)}>
        <Icon name={icon} />{label}
      </button>
    );
  }

  function showResults(event) {
    event.preventDefault();
    const heading = document.getElementById("places-title");
    heading?.focus({ preventScroll: true });
    heading?.scrollIntoView({ block: "start" });
  }

  return (
    <div className="app">
      <a className="skip-link" href="#main-content" onClick={event => {
        if (workspace) {
          event.preventDefault();
          document.getElementById("main-content")?.focus();
        }
      }}>Skip to content</a>
      <nav className="site-nav" aria-label="Main navigation">
        <div className="nav-inner">
          <button type="button" className="brand-button" aria-label="KotoLagbe? Home"
            onClick={() => openPage("home")}>
            <img src={kotolagbeMark} alt="" width="42" height="42" />
            <span>KotoLagbe<span className="brand-punctuation">?</span></span>
          </button>
          <div className="city-nav">
            {navButton("home", "Explore", "compass", ["home", "details", "location-details"].includes(activePage))}
            {navButton("transport", "Transport", "route")}
            {navButton("recent-prices", "Recent price changes", "tag")}
            {navButton("compare", "Compare prices", "sort")}
            {accessToken && navButton("favorites", "Favorites", "heart")}
            {accessToken && navButton("profile", "My Profile", "user")}
            {accessToken && isStaff && navButton("admin", "Admin Panel", "staff")}
          </div>
          <div className="nav-actions">
            {accessToken ? (
              <>
                <span className="welcome-user" title={username}>Hi, {username}</span>
                <button className="nav-button" onClick={handleLogout}>Log out</button>
              </>
            ) : (
              <>
                <button className="nav-button" aria-current={activePage === "login" ? "page" : undefined}
                  onClick={() => openPage("login")}>Sign in</button>
                <button className="nav-button nav-button-primary" aria-current={activePage === "register" ? "page" : undefined}
                  onClick={() => openPage("register")}>Create account</button>
              </>
            )}
          </div>
        </div>
      </nav>

      <main id="main-content" className="page-shell" tabIndex={-1}>
        {activePage === "admin" && isStaff && <AdminPanel key={workspace} path={workspace} />}

        {activePage === "recent-prices" && <RecentPriceChanges />}
        {activePage === "compare" && <PriceComparison />}

        {activePage === "profile" && accessToken && (
          <Profile accessToken={accessToken} />
        )}

        {activePage === "favorites" && accessToken && (
          <section className="favorites-page">
            <div className="section-heading">
              <div>
                <p className="collection-symbol" aria-hidden="true"><Icon name="heart" /></p>
                <h1>My Favorites</h1>
              </div>

              <span className="count">
                {favorites.length} saved
              </span>
            </div>

            {favoriteLoading && (
              <p className="message">Loading your favorites...</p>
            )}

            {favoriteError && (
              <p className="message error">{favoriteError}</p>
            )}

            {!favoriteLoading &&
              !favoriteError &&
              favorites.length === 0 && (
                <p className="message">
                  You haven't saved any places yet. Explore places and
                  add your favorites here.
                </p>
              )}

            {!favoriteLoading && favorites.length > 0 && (
              <div className="places-grid">
                {favorites.map(renderPlaceCard)}
              </div>
            )}

            <button
              className="back-button"
              onClick={() => openPage("home")}
            >
              ← Explore places
            </button>
          </section>
        )}

        {activePage === "details" && selectedPlaceId !== null && (
          <PlaceDetails key={selectedPlaceId}
            startWithSpending={placeEntry === "spending"}
            placeId={selectedPlaceId}
            onBack={() => openPage("home")}
            onOpenLocation={openLocation}
            onOpenPlace={openPlace}
            onDirections={planTripTo}
            accessToken={accessToken}
            isFavorite={favoriteIds.has(selectedPlaceId)}
            favoriteBusy={isFavoriteBusy(selectedPlaceId)}
            onToggleFavorite={(place) => toggleFavorite(place)}
            onSignIn={() => openPage("login")}
          />
        )}

        {activePage === "location-details" &&
          selectedLocationId !== null && (
            <LocationDetails
              locationId={selectedLocationId}
              token={accessToken}
              onSignIn={() => openPage("login")}
              onBack={() => openPage("details")}
              onOpenPlace={openPlace}
            />
          )}

        {activePage === "home" && (
          <>
            <header className="hero">
              <img className="hero-photo" src={cityCover} alt="" fetchPriority="high" />
              <div className="hero-content">
                <p className="hero-location"><Icon name="pin" />Dhaka, Bangladesh</p>
                <h1>Discover <em>Dhaka.</em></h1>
                <p className="subtitle">Explore local places, see what a visit costs, and find your way around the city.</p>
                <form className="hero-search" role="search" aria-label="Search places" onSubmit={showResults}>
                  <Icon name="search" />
                  <input type="search" placeholder="Search places or areas"
                    aria-label="Search by place name or area" value={search}
                    onChange={(event) => setSearch(event.target.value)} />
                  <button type="submit">Search</button>
                </form>
              </div>
            </header>

            <section className="places-section" aria-labelledby="places-title">
              <div className="directory-tools">
                <div className="filter-chips" role="group" aria-label="Category">
                  {directoryCategories.map(([value, label]) => (
                    <button key={value} type="button" aria-pressed={category === value}
                      onClick={() => setCategory(value)}>{label}</button>
                  ))}
                </div>
                <div className="filter-chips" role="group" aria-label="Average spend per visit">
                  {budgets.map((range) => (
                    <button key={range.label} type="button" aria-pressed={budget === range}
                      onClick={() => setBudget(budget === range ? null : range)}>{range.label}</button>
                  ))}
                </div>
                <label className="filter-control">
                  <Icon name="sort" />
                  <select aria-label="Sort places" value={ordering}
                    onChange={(event) => setOrdering(event.target.value)}>
                    <option value="">Default order</option>
                    <option value="price">Price: low to high</option>
                    <option value="-price">Price: high to low</option>
                  </select>
                  <Icon name="chevron" />
                </label>
              </div>
              <div className="directory-title">
                <h2 id="places-title" tabIndex={-1}>Places worth knowing</h2>
                {!loading && !error && <span className="count" aria-live="polite" aria-atomic="true">
                  {visiblePlaces.length} {visiblePlaces.length === 1 ? "place" : "places"}
                </span>}
              </div>

              {loading && (
                <p className="message" role="status">Discovering places...</p>
              )}

              {error && (
                <p className="message error" role="alert">{error}</p>
              )}

              {favoriteError && (
                <p className="message error">{favoriteError}</p>
              )}

              {!loading && !error && visiblePlaces.length === 0 && (
                <p className="message">
                  No places match your search.
                </p>
              )}

              {!loading && !error && (
                <div className="places-grid">
                  {visiblePlaces.map(renderPlaceCard)}
                </div>
              )}
            </section>

            <TransportDiscovery onExplore={() => openPage("transport")} />
          </>
        )}

        {activePage === "transport" && (
          <TransportPage
            path={workspace}
            initialDestination={tripDestination}
            token={accessToken}
            onSignedIn={data => handleLoginSuccess(data, true)}
            onRegister={() => openPage("register")}
            onBack={() => openPage("home")}
            onOpenPlace={openPlace}
          />
        )}

        {activePage === "register" && (
          <Register
            onRegistered={handleRegistered}
            onSwitchToLogin={() => openPage("login")}
          />
        )}

        {activePage === "login" && (
          <Login
            initialUsername={formUsername}
            onLoginSuccess={handleLoginSuccess}
            onSwitchToRegister={() => openPage("register")}
          />
        )}

      </main>
      <footer className="site-footer">
        <div className="footer-inner">
          <span className="footer-brand"><img src={kotolagbeMark} alt="" width="32" height="32" />KotoLagbe?</span>
          <span><Icon name="pin" />Dhaka, Bangladesh</span>
        </div>
      </footer>
    </div>
  );
}

export default App;
