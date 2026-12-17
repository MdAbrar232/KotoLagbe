import { useEffect, useRef, useState } from "react";
import Icon from "./Icon.jsx";
import PlaceArtwork from "./PlaceArtwork.jsx";
import { useApiData } from "./services/useApiData.js";
import { approvedPlacePhoto, visitSpend } from "./placeGuide.js";

function money(value) {
  return `৳${Number(value).toLocaleString("en-BD", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}

export default function PlaceCard({ place, isFavorite, isBusy, onOpen, onFavorite }) {
  const card = useRef(null);
  const [nearby, setNearby] = useState(() => typeof IntersectionObserver === "undefined");
  const embedded = approvedPlacePhoto(place.photos, place.id);
  const photos = useApiData(
    nearby && place.id != null && !embedded
      ? "/places/" + encodeURIComponent(place.id) + "/photos/"
      : null
  );

  useEffect(() => {
    if (embedded || nearby || !card.current) return;
    if (typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        setNearby(true);
        observer.disconnect();
      }
    }, { rootMargin: "250px" });
    observer.observe(card.current);
    return () => observer.disconnect();
  }, [embedded, nearby]);

  const favoriteLabel = isFavorite ? `Remove ${place.name} from favorites` : `Add ${place.name} to favorites`;
  const amount = visitSpend(place);
  const reviewed = Number(place.review_count || 0) > 0;

  return (
    <article ref={card} className="place-card guide-card">
      <div className="card-cover">
        <PlaceArtwork place={place} photos={embedded ? place.photos : photos.rows} compact />
        <span className="category">{place.category}</span>
      </div>
      <button type="button" className={`card-save${isFavorite ? " is-favorite" : ""}`}
        aria-label={favoriteLabel} title={isBusy ? "Updating favorites…" : favoriteLabel}
        aria-pressed={isFavorite} aria-busy={isBusy} disabled={isBusy}
        onClick={() => onFavorite(place)}>
        <Icon name="heart" />
      </button>
      <div className="card-body">
        <span className="card-area"><Icon name="pin" />{place.area}</span>
        <h3><button type="button" className="place-open" onClick={() => onOpen(place.id)}>{place.name}</button></h3>
        {place.address && place.address !== place.area && <p className="address">{place.address}</p>}
        {place.description && <p className="description">{place.description}</p>}
        <div className={`card-rating${reviewed ? " has-reviews" : ""}`}>
          <Icon name="star" />
          {reviewed ? <><strong>{Number(place.average_rating).toFixed(1)}</strong><span>({place.review_count} {Number(place.review_count) === 1 ? "review" : "reviews"})</span></> : "No approved reviews yet"}
        </div>
      </div>
      <div className="card-footer">
        <div className="card-price-label">
          <span>{amount !== null ? "Average spend per visit" : "No price yet"}</span>
          {place.approved_visit_count > 0 && <small>{place.approved_visit_count} approved {Number(place.approved_visit_count) === 1 ? "visit" : "visits"}</small>}
        </div>
        {amount !== null
          ? <strong>{money(amount)}</strong>
          : <button type="button" className="card-add-price" onClick={() => onOpen(place.id, "spending")}>
              Add a price
            </button>}
      </div>
    </article>
  );
}
