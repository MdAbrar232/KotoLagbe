import { API_BASE } from "./services/api.js";
import PlaceArtwork from "./PlaceArtwork.jsx";
import Icon from "./Icon.jsx";

import { useEffect, useState } from "react";

import ReportButton from "./reporting/ReportButton.jsx";

const LOCATION_API = `${API_BASE}/transport/locations`;
const PLACES_API = `${API_BASE}/places`;

function asList(data) {
  return Array.isArray(data) ? data : data?.results || [];
}

export default function LocationDetails({
  locationId,
  token,
  onSignIn,
  onBack,
  onOpenPlace,
}) {
  const [location, setLocation] = useState(null);
  const [places, setPlaces] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    async function fetchData() {
      setLoading(true);
      setError("");

      try {
        const [locationResponse, placesResponse] = await Promise.all([
          fetch(`${LOCATION_API}/${locationId}/`, {
            signal: controller.signal,
          }),
          fetch(`${PLACES_API}/?location=${locationId}`, {
            signal: controller.signal,
          }),
        ]);

        if (!locationResponse.ok) {
          throw new Error("Could not load this location.");
        }

        if (!placesResponse.ok) {
          throw new Error("Could not load places in this location.");
        }

        const locationData = await locationResponse.json();
        const placesData = await placesResponse.json();

        setLocation(locationData);
        setPlaces(asList(placesData));
      } catch (err) {
        if (err.name !== "AbortError") {
          setError(err.message);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    fetchData();

    return () => controller.abort();
  }, [locationId]);

  if (loading) {
    return <p className="message">Loading location details...</p>;
  }

  if (error) {
    return (
      <section className="place-details">
        <button className="back-button" onClick={onBack}>
          ← Back
        </button>
        <p className="message error">{error}</p>
      </section>
    );
  }

  if (!location) return null;

  return (
    <section className="place-details">
      <button className="back-button" onClick={onBack}>
        ← Back
      </button>

      <div className="details-card location-card">
        <header className="detail-hero">
          <div className="detail-identity">
            <div className="details-top">
              <span className="category">Location</span>
              <span className="area"><Icon name="pin" />{location.area}</span>
            </div>

            <h1>{location.name}</h1>
            <ReportButton type="location" id={location.id} label={location.name} token={token} onSignIn={onSignIn} />

            <p className="details-description">
              {location.description || "No description available."}
            </p>
          </div>
          <div className="detail-cover"><PlaceArtwork place={{ category: "Neighbourhood" }} eager /></div>
        </header>
        <section className="location-list">
          <h2>Places in this location</h2>

          {places.length === 0 ? (
            <p className="message">
              No places have been added to this location yet.
            </p>
          ) : (
            <div className="places-grid">
              {places.map((place) => (
                <button
                  key={place.id}
                  className="place-card"
                  onClick={() => onOpenPlace(place.id)}
                >
                  <div className="card-cover"><PlaceArtwork place={place} compact /><span className="category">{place.category}</span></div>
                  <div className="location-card-body">
                    <h3>{place.name}</h3>
                    <p>{place.address || place.area}</p>
                    <span>View details <Icon name="arrow" /></span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>
    </section>
  );
}
