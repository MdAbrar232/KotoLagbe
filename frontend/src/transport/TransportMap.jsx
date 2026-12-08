
import { useEffect, useRef, useState } from "react";
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  Polyline,
  useMap,
  useMapEvents,
} from "react-leaflet";
import L from "leaflet";

import "leaflet/dist/leaflet.css";
import "./TransportMap.css";

import markerIcon from "leaflet/dist/images/marker-icon.png";
import markerIcon2x from "leaflet/dist/images/marker-icon-2x.png";
import markerShadow from "leaflet/dist/images/marker-shadow.png";

const locationIcon = L.icon({
  iconUrl: markerIcon,
  iconRetinaUrl: markerIcon2x,
  shadowUrl: markerShadow,
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41],
});

const originIcon = L.divIcon({
  className: "endpoint-map-icon",
  html: '<div class="endpoint-marker origin-marker">A</div>',
  iconSize: [38, 38],
  iconAnchor: [19, 19],
  popupAnchor: [0, -19],
});

const destinationIcon = L.divIcon({
  className: "endpoint-map-icon",
  html: '<div class="endpoint-marker destination-marker">B</div>',
  iconSize: [38, 38],
  iconAnchor: [19, 19],
  popupAnchor: [0, -19],
});

const selectedPointIcon = L.divIcon({
  className: "external-map-icon",
  html: '<div class="external-marker">📍</div>',
  iconSize: [38, 38],
  iconAnchor: [19, 19],
});

const categoryIcons = {
  cafe: "☕",
  restaurant: "🍽️",
  park: "🌳",
  shopping: "🛍️",
  hotel: "🏨",
  hospital: "🏥",
  university: "🎓",
  default: "📌",
};

function getCategoryIcon(category) {
  const normalized = String(category || "")
    .toLowerCase()
    .trim()
    .replaceAll(" ", "_")
    .replaceAll("-", "_");

  if (normalized.includes("cafe") || normalized.includes("coffee")) {
    return categoryIcons.cafe;
  }

  if (
    normalized.includes("restaurant") ||
    normalized.includes("food")
  ) {
    return categoryIcons.restaurant;
  }

  if (normalized.includes("park")) {
    return categoryIcons.park;
  }

  if (
    normalized.includes("shopping") ||
    normalized.includes("mall") ||
    normalized.includes("shop")
  ) {
    return categoryIcons.shopping;
  }

  if (normalized.includes("hotel")) {
    return categoryIcons.hotel;
  }

  if (
    normalized.includes("hospital") ||
    normalized.includes("clinic") ||
    normalized.includes("pharmacy")
  ) {
    return categoryIcons.hospital;
  }

  if (
    normalized.includes("university") ||
    normalized.includes("college") ||
    normalized.includes("school")
  ) {
    return categoryIcons.university;
  }

  return categoryIcons.default;
}

function createPlaceIcon(category) {
  return L.divIcon({
    className: "custom-map-icon",
    html: `<div class="map-marker place-marker">${getCategoryIcon(category)}</div>`,
    iconSize: [36, 36],
    iconAnchor: [18, 18],
    popupAnchor: [0, -18],
  });
}

function getValidCoordinates(item) {
  if (
    item?.latitude === null ||
    item?.latitude === undefined ||
    item?.latitude === "" ||
    item?.longitude === null ||
    item?.longitude === undefined ||
    item?.longitude === ""
  ) {
    return null;
  }

  const latitude = Number(item.latitude);
  const longitude = Number(item.longitude);

  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    return null;
  }

  return [latitude, longitude];
}

function MapFlyTo({ coordinates }) {
  const map = useMap();

  useEffect(() => {
    if (coordinates) {
      map.flyTo(coordinates, 16, {
        duration: 1.2,
      });
    }
  }, [coordinates, map]);

  return null;
}

function MapClickHandler({ onMapClick }) {
  useMapEvents({
    click(event) {
      onMapClick({
        latitude: event.latlng.lat,
        longitude: event.latlng.lng,
        name: "Selected map point",
        address: "",
        source: "map",
      });
    },
  });

  return null;
}

function OsrmRoute({ endpoints, onResult }) {
  const map = useMap();
  const onResultRef = useRef(onResult);

  useEffect(() => {
    onResultRef.current = onResult;
  }, [onResult]);

  const originLat = endpoints?.origin?.coordinates?.[0] ?? null;
  const originLng = endpoints?.origin?.coordinates?.[1] ?? null;
  const destinationLat =
    endpoints?.destination?.coordinates?.[0] ?? null;
  const destinationLng =
    endpoints?.destination?.coordinates?.[1] ?? null;

  useEffect(() => {
    if (!endpoints?.origin || !endpoints?.destination) {
      onResultRef.current(null);
      return undefined;
    }

    if (
      originLat === null ||
      originLng === null ||
      destinationLat === null ||
      destinationLng === null
    ) {
      onResultRef.current({
        error: "One or both selected endpoints do not have coordinates.",
      });
      return undefined;
    }

    if (
      originLat === destinationLat &&
      originLng === destinationLng
    ) {
      onResultRef.current({
        error: "Origin and destination cannot be the same point.",
      });
      return undefined;
    }

    const controller = new AbortController();

    async function fetchRoute() {
      onResultRef.current({ loading: true });

      try {
        const coordinates =
          `${originLng},${originLat};${destinationLng},${destinationLat}`;

        const url =
          `https://router.project-osrm.org/route/v1/driving/${coordinates}` +
          "?overview=full&geometries=geojson&steps=false";

        const response = await fetch(url, {
          signal: controller.signal,
        });

        if (!response.ok) {
          throw new Error(
            `Routing service returned HTTP ${response.status}.`
          );
        }

        const data = await response.json();

        if (data.code !== "Ok" || !data.routes?.length) {
          throw new Error(
            "No road route could be found between these endpoints."
          );
        }

        const route = data.routes[0];

        const positions = route.geometry.coordinates.map(
          ([longitude, latitude]) => [latitude, longitude]
        );

        onResultRef.current({
          distance: route.distance,
          duration: route.duration,
          positions,
        });

        if (positions.length > 1) {
          map.fitBounds(positions, {
            padding: [40, 40],
          });
        }
      } catch (error) {
        if (error.name !== "AbortError") {
          onResultRef.current({
            error: error.message || "Could not calculate the route.",
          });
        }
      }
    }

    fetchRoute();

    return () => controller.abort();
  }, [
    originLat,
    originLng,
    destinationLat,
    destinationLng,
    map,
  ]);

  return null;
}

function RouteLine({ positions }) {
  const map = useMap();

  useEffect(() => {
    if (positions?.length > 1) {
      map.fitBounds(positions, {
        padding: [40, 40],
      });
    }
  }, [positions, map]);

  if (!positions?.length) {
    return null;
  }

  return (
    <Polyline
      positions={positions}
      pathOptions={{
        color: "#2563eb",
        weight: 6,
        opacity: 0.85,
      }}
    />
  );
}

function formatDistance(meters) {
  if (meters >= 1000) {
    return `${(meters / 1000).toFixed(2)} km`;
  }

  return `${Math.round(meters)} m`;
}

function formatDuration(seconds) {
  const minutes = Math.round(seconds / 60);

  if (minutes < 60) {
    return `${minutes} min`;
  }

  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;

  return remainingMinutes
    ? `${hours} hr ${remainingMinutes} min`
    : `${hours} hr`;
}

export default function TransportMap({
  locations = [],
  places = [],
  onSelectEndpoint,
  onSelectExternalEndpoint,
  onOpenPlace,
  routeEndpoints = null,
}) {
  const mapRef = useRef(null);

  const [routeGeometry, setRouteGeometry] = useState(null);
  const [routeInfo, setRouteInfo] = useState(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [selectedSearchResult, setSelectedSearchResult] = useState(null);

  const [selectedMapPoint, setSelectedMapPoint] = useState(null);

  useEffect(() => {
    if (!routeEndpoints) {
      setRouteInfo(null);
      setRouteGeometry(null);
    }
  }, [routeEndpoints]);

  function chooseDatabaseEndpoint(type, id) {
    onSelectEndpoint?.(type, id);
    mapRef.current?.closePopup();
  }

  function chooseExternalEndpoint(side, endpoint) {
    onSelectExternalEndpoint?.(side, endpoint);
    mapRef.current?.closePopup();
  }

  function handleMapClick(point) {
    setSelectedMapPoint(point);
    mapRef.current?.flyTo(
      [point.latitude, point.longitude],
      Math.max(mapRef.current.getZoom(), 16),
      { duration: 0.7 }
    );
  }

  const validLocations = locations
    .map((location) => ({
      ...location,
      coordinates: getValidCoordinates(location),
    }))
    .filter((location) => location.coordinates !== null);

  const validPlaces = places
    .map((place) => ({
      ...place,
      coordinates: getValidCoordinates(place),
    }))
    .filter((place) => place.coordinates !== null);

  async function handlePlaceSearch(event) {
    event.preventDefault();

    const query = searchQuery.trim();

    if (!query) {
      setSearchError("Enter a place name or address.");
      return;
    }

    setSearchLoading(true);
    setSearchError("");
    setSearchResults([]);
    setSelectedSearchResult(null);

    try {
      const params = new URLSearchParams({
        q: query,
        format: "jsonv2",
        addressdetails: "1",
        limit: "5",
        countrycodes: "bd",
      });

      const response = await fetch(
        `https://nominatim.openstreetmap.org/search?${params.toString()}`
      );

      if (!response.ok) {
        throw new Error(
          `Search service returned HTTP ${response.status}.`
        );
      }

      const data = await response.json();

      if (!Array.isArray(data) || data.length === 0) {
        setSearchError("No matching places found. Try another search.");
        return;
      }

      const results = data
        .map((item) => ({
          id: item.place_id,
          name: item.name || item.display_name.split(",")[0],
          displayName: item.display_name,
          latitude: Number(item.lat),
          longitude: Number(item.lon),
          category: item.type || item.class || "Place",
          source: "search",
        }))
        .filter(
          (item) =>
            Number.isFinite(item.latitude) &&
            Number.isFinite(item.longitude)
        );

      if (!results.length) {
        setSearchError("The search service returned invalid coordinates.");
        return;
      }

      setSearchResults(results);
      setSelectedSearchResult(results[0]);
    } catch (error) {
      setSearchError(
        error.message || "Could not search for this place."
      );
    } finally {
      setSearchLoading(false);
    }
  }

  function handleSearchResultSelection(result) {
    setSelectedSearchResult(result);

    setSelectedMapPoint({
      ...result,
      address: result.displayName,
      source: "search",
    });
  }

  function handleRouteResult(result) {
    setRouteInfo(result);

    if (result?.positions) {
      setRouteGeometry(result.positions);
    } else if (!result?.loading) {
      setRouteGeometry(null);
    }
  }

  return (
    <div className="transport-map">
      <form className="map-search" onSubmit={handlePlaceSearch}>
        <input
          type="search"
          value={searchQuery}
          onChange={(event) => setSearchQuery(event.target.value)}
          placeholder="Search for a place or address..."
          aria-label="Search for a place or address"
        />

        <button type="submit" disabled={searchLoading}>
          {searchLoading ? "Searching..." : "Search"}
        </button>
      </form>

      {searchError && (
        <p className="map-search-error">{searchError}</p>
      )}

      {searchResults.length > 0 && (
        <div className="map-search-results">
          <strong>Search results</strong>

          {searchResults.map((result) => (
            <div
              className={
                selectedSearchResult?.id === result.id
                  ? "map-search-result selected"
                  : "map-search-result"
              }
              key={result.id}
            >
              <button
                type="button"
                className="map-search-result-select"
                onClick={() => handleSearchResultSelection(result)}
              >
                <span>{result.name}</span>
                <small>{result.displayName}</small>
              </button>

              <div className="map-search-actions">
                <button
                  type="button"
                  onClick={() =>
                    chooseExternalEndpoint("origin", {
                      ...result,
                      address: result.displayName,
                      source: "search",
                    })
                  }
                >
                  Set as origin
                </button>

                <button
                  type="button"
                  onClick={() =>
                    chooseExternalEndpoint("destination", {
                      ...result,
                      address: result.displayName,
                      source: "search",
                    })
                  }
                >
                  Set as destination
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <p className="map-selection-instructions">
        Click anywhere on the map to select a new route point. You can
        also search for a location above.
      </p>

      <MapContainer
        ref={mapRef}
        center={[23.8103, 90.4125]}
        zoom={12}
        scrollWheelZoom
        style={{
          height: "450px",
          width: "100%",
          borderRadius: "10px",
        }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        <MapClickHandler onMapClick={handleMapClick} />

        <MapFlyTo
          coordinates={
            selectedSearchResult
              ? [
                  selectedSearchResult.latitude,
                  selectedSearchResult.longitude,
                ]
              : null
          }
        />

        {searchResults.map((result) => (
          <Marker
            key={`osm-${result.id}`}
            position={[result.latitude, result.longitude]}
            icon={selectedPointIcon}
          >
            <Popup>
              <div className="map-popup">
                <span className="map-popup-type">
                  OpenStreetMap search result
                </span>

                <strong>{result.name}</strong>
                <p>{result.displayName}</p>

                <button
                  type="button"
                  onClick={() =>
                    chooseExternalEndpoint("origin", {
                      ...result,
                      address: result.displayName,
                      source: "search",
                    })
                  }
                >
                  Set as origin
                </button>

                <button
                  type="button"
                  onClick={() =>
                    chooseExternalEndpoint("destination", {
                      ...result,
                      address: result.displayName,
                      source: "search",
                    })
                  }
                >
                  Set as destination
                </button>
              </div>
            </Popup>
          </Marker>
        ))}

        {selectedMapPoint && (
          <Marker
            position={[
              selectedMapPoint.latitude,
              selectedMapPoint.longitude,
            ]}
            icon={selectedPointIcon}
          >
            <Popup>
              <div className="map-popup">
                <span className="map-popup-type">
                  External map location
                </span>

                <strong>{selectedMapPoint.name}</strong>

                {selectedMapPoint.displayName && (
                  <p>{selectedMapPoint.displayName}</p>
                )}

                <p>
                  {selectedMapPoint.latitude.toFixed(6)},{" "}
                  {selectedMapPoint.longitude.toFixed(6)}
                </p>

                <button
                  type="button"
                  onClick={() =>
                    chooseExternalEndpoint("origin", selectedMapPoint)
                  }
                >
                  Set as origin
                </button>

                <button
                  type="button"
                  onClick={() =>
                    chooseExternalEndpoint("destination", selectedMapPoint)
                  }
                >
                  Set as destination
                </button>
              </div>
            </Popup>
          </Marker>
        )}

        {validLocations.map((location) => (
          <Marker
            key={`location-${location.id}`}
            title={location.name}
            alt={location.name}
            position={location.coordinates}
            icon={locationIcon}
          >
            <Popup>
              <div className="map-popup">
                <span className="map-popup-type">
                  Transport location
                </span>

                <strong>{location.name}</strong>

                {location.area && <p>{location.area}</p>}

                {onSelectEndpoint && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        chooseDatabaseEndpoint("location", location.id)
                      }
                    >
                      Select as route stop
                    </button>
                  </>
                )}
              </div>
            </Popup>
          </Marker>
        ))}

        {validPlaces.map((place) => (
          <Marker
            key={`place-${place.id}`}
            title={place.name}
            alt={place.name}
            position={place.coordinates}
            icon={createPlaceIcon(place.category)}
          >
            <Popup>
              <div className="map-popup">
                <span className="map-popup-type">
                  {getCategoryIcon(place.category)} {place.category}
                </span>

                <strong>{place.name}</strong>

                {place.address && <p>{place.address}</p>}
                {!place.address && place.area && <p>{place.area}</p>}

                {place.location_name && (
                  <p>Transport location: {place.location_name}</p>
                )}

                {onSelectEndpoint && (
                  <button
                    type="button"
                    onClick={() =>
                      chooseDatabaseEndpoint("place", place.id)
                    }
                  >
                    Select as route endpoint
                  </button>
                )}

                {onOpenPlace && (
                  <button
                    type="button"
                    onClick={() => onOpenPlace(place.id)}
                  >
                    View place details
                  </button>
                )}
              </div>
            </Popup>
          </Marker>
        ))}

        {routeEndpoints?.origin?.coordinates && (
          <Marker
            position={routeEndpoints.origin.coordinates}
            icon={originIcon}
          >
            <Popup>
              <div className="map-popup">
                <span className="map-popup-type">Origin</span>
                <strong>{routeEndpoints.origin.name}</strong>
              </div>
            </Popup>
          </Marker>
        )}

        {routeEndpoints?.destination?.coordinates && (
          <Marker
            position={routeEndpoints.destination.coordinates}
            icon={destinationIcon}
          >
            <Popup>
              <div className="map-popup">
                <span className="map-popup-type">Destination</span>
                <strong>{routeEndpoints.destination.name}</strong>
              </div>
            </Popup>
          </Marker>
        )}

        {routeEndpoints && (
          <OsrmRoute
            endpoints={routeEndpoints}
            onResult={handleRouteResult}
          />
        )}

        <RouteLine positions={routeGeometry} />
      </MapContainer>

      {routeInfo?.loading && (
        <p className="route-status">
          Calculating road route…
        </p>
      )}

      {routeInfo?.error && (
        <p className="route-status route-error">
          {routeInfo.error}
        </p>
      )}

      {routeInfo?.distance !== undefined && (
        <div className="route-info">
          <strong>Road route calculated</strong>

          <span>
            Distance: {formatDistance(routeInfo.distance)}
          </span>

          <span>
            Estimated driving time: {formatDuration(routeInfo.duration)}
          </span>

          <small>
            Estimate from OSRM; actual travel time may vary.
          </small>
        </div>
      )}

      <div className="map-legend">
        <span>
          <span className="legend-icon">📍</span>
          Transport locations
        </span>

        <span>
          <span className="legend-icon">☕</span>
          Cafes
        </span>

        <span>
          <span className="legend-icon">🍽️</span>
          Restaurants
        </span>

        <span>
          <span className="legend-icon">A</span>
          Origin
        </span>

        <span>
          <span className="legend-icon">B</span>
          Destination
        </span>

        <span>
          <span className="legend-icon">📌</span>
          External map points
        </span>
      </div>

      <p className="map-coordinate-note">
        External search results and manually selected map points are not
        automatically saved to KotoLagbe. They become database Locations
        only when submitted through the route submission workflow.
      </p>
    </div>
  );
}
