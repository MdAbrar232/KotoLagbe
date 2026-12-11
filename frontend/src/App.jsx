
import TransportPage from "./transport/TransportPage.jsx";
import TransportDiscovery from "./transport/TransportDiscovery.jsx";
import { useEffect, useState } from "react";
import "./App.css";
import Icon from "./Icon.jsx";
import PlaceCard from "./PlaceCard.jsx";
import cityCover from "./assets/guide/dhaka.webp";
import cityCoverSmall from "./assets/guide/dhaka-small.webp";
import kotolagbeMark from "./assets/kotolagbe-mark.png";
import LocationDetails from "./LocationDetails";
import PlaceDetails from "./PlaceDetails";
import AdminPanel from "./AdminPanel";
import Profile from "./profile.jsx";
import Login from "./login.jsx";
import Register from "./register.jsx";
import RecentPriceChanges from "./RecentPriceChanges.jsx";
import PriceComparison from "./PriceComparison.jsx";

const API_URL = "http://127.0.0.1:8000/api/places";

function App() {
  const [places, setPlaces] = useState([]);
  const [favorites, setFavorites] = useState([]);
  const [favoriteError, setFavoriteError] = useState("");
  const [favoriteBusyIds, setFavoriteBusyIds] = useState(new Set());

  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [ordering, setOrdering] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [page, setPage] = useState("home");
  const [selectedPlaceId, setSelectedPlaceId] = useState(null);
  const [selectedLocationId, setSelectedLocationId] = useState(null);

  const [username, setUsername] = useState(
    localStorage.getItem("username") || ""
  );

  const [accessToken, setAccessToken] = useState(
    localStorage.getItem("access") || ""
  );

  const [favoriteLoading, setFavoriteLoading] = useState(Boolean(accessToken));
  const [isStaff, setIsStaff] = useState(false);
  const [formUsername, setFormUsername] = useState("");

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
          "http://127.0.0.1:8000/api/admin/stats/",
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
      if (category) params.set("category", category);
      if (ordering) params.set("ordering", ordering);

      try {
        const response = await fetch(
          `${API_URL}/?${params.toString()}`,
          { signal: controller.signal }
        );

        if (!response.ok) {
          throw new Error("Failed to load places.");
        }

        const data = await response.json();
        setPlaces(Array.isArray(data) ? data : data.results || []);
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
  }, [search, category, ordering]);

  // Load the logged-in user's favorites.
  useEffect(() => {
    if (!accessToken) {
      setFavorites([]);
      return;
    }

    const controller = new AbortController();

    async function fetchFavorites() {
      setFavoriteLoading(true);
      setFavoriteError("");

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
    setPage(nextPage);
  }

  function openPlace(placeId) {
    setSelectedPlaceId(placeId);
    setPage("details");
  }

  function openLocation(locationId) {
    setSelectedLocationId(locationId);
    setPage("location-details");
  }

  function handleLoginSuccess(data) {
    setFavoriteLoading(true);
    setAccessToken(data.access);
    setUsername(data.username);
    setPage("home");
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
      <a className="skip-link" href="#main-content">Skip to content</a>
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
        {activePage === "admin" && isStaff && <AdminPanel />}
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
          <PlaceDetails
            placeId={selectedPlaceId}
            onBack={() => openPage("home")}
            onOpenLocation={openLocation}
            onOpenPlace={openPlace}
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
              <img className="hero-photo" src={cityCover}
                srcSet={`${cityCoverSmall} 768w, ${cityCover} 1536w`}
                sizes="(max-width: 570px) 100vw, (max-width: 1400px) 92vw, 1280px"
                alt="" fetchPriority="high" />
              <div className="hero-content">
                <p className="hero-location"><Icon name="pin" />Dhaka, Bangladesh</p>
                <h1>Discover <em>Dhaka.</em></h1>
                <p className="subtitle">Explore local places, see what a visit costs, and find your way around the city.</p>
                <form className="hero-search" role="search" aria-label="Search places" onSubmit={showResults}>
                  <Icon name="search" />
                  <input type="search" placeholder="Search places or areas"
                    aria-label="Search by place name or area" value={search}
                    onChange={(event) => setSearch(event.target.value)} />
                  <button type="submit" aria-label="View matching places" title="View matching places"><Icon name="arrow" /></button>
                </form>
              </div>
            </header>

            <section className="places-section" aria-labelledby="places-title">
              <div className="directory-heading">
                <div className="directory-title">
                  <h2 id="places-title" tabIndex={-1}>Places worth knowing</h2>
                  <span className="count" aria-live="polite" aria-atomic="true">
                    {places.length} {places.length === 1 ? "place" : "places"}
                  </span>
                </div>
                <div className="filters">
                  <label className="filter-control">
                    <Icon name="filter" />
                    <select aria-label="Category" value={category}
                      onChange={(event) => setCategory(event.target.value)}>
                      <option value="">All categories</option>
                      <option value="Cafe">Cafes</option>
                      <option value="Restaurant">Restaurants</option>
                    </select>
                    <Icon name="chevron" />
                  </label>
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

              {!loading && !error && places.length === 0 && (
                <p className="message">
                  No places match your search.
                </p>
              )}

              {!error && (
                <div className="places-grid">
                  {places.map(renderPlaceCard)}
                </div>
              )}
            </section>

            <TransportDiscovery onExplore={() => openPage("transport")} />
          </>
        )}

        {activePage === "transport" && (
          <TransportPage
            token={accessToken}
            onSignedIn={(data) => {
              handleLoginSuccess(data);
              openPage("transport");
            }}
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
