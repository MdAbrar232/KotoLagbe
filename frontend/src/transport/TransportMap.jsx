
import { useRef } from "react";
import { MapContainer, TileLayer, Marker, Popup } from "react-leaflet";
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

const categoryIcons = {
  cafe: "☕",
  restaurant: "🍽️",
  park: "🌳",
  shopping: "🛍️",
  shopping_mall: "🏬",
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

  if (
    normalized.includes("cafe") ||
    normalized.includes("coffee")
  ) {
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
    normalized.includes("mall") ||
    normalized.includes("shopping")
  ) {
    return categoryIcons.shopping;
  }

  if (normalized.includes("hotel")) {
    return categoryIcons.hotel;
  }

  if (
    normalized.includes("hospital") ||
    normalized.includes("clinic")
  ) {
    return categoryIcons.hospital;
  }

  if (
    normalized.includes("university") ||
    normalized.includes("college")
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
    item.latitude === null ||
    item.latitude === undefined ||
    item.latitude === "" ||
    item.longitude === null ||
    item.longitude === undefined ||
    item.longitude === ""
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

export default function TransportMap({
  locations = [],
  places = [],
  onSelectEndpoint,
  onOpenPlace,
}) {
  const mapRef = useRef(null);

  function chooseEndpoint(type, id) {
    onSelectEndpoint(type, id);
    mapRef.current?.closePopup();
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

  return (
    <div className="transport-map">
      <MapContainer
        ref={mapRef}
        center={[23.8103, 90.4125]}
        zoom={12}
        scrollWheelZoom={true}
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

        {/* Transport locations use their own coordinates. */}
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
                  <button
                    type="button"
                    onClick={() => chooseEndpoint("location", location.id)}
                  >
                    Select as route stop
                  </button>
                )}
              </div>
            </Popup>
          </Marker>
        ))}

        {/* Places use their own database coordinates. */}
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

                {!place.address && place.area && (
                  <p>{place.area}</p>
                )}

                {place.location_name && (
                  <p>
                    Transport location: {place.location_name}
                  </p>
                )}

                {onSelectEndpoint && (
                  <button type="button" onClick={() => chooseEndpoint("place", place.id)}>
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
      </MapContainer>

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
          <span className="legend-icon">📌</span>
          Other places
        </span>
      </div>

      <p className="map-coordinate-note">
        Place markers use their individual establishment coordinates.
        Places without coordinates are not displayed.
      </p>
    </div>
  );
}
