import Icon from "./Icon.jsx";
import PlaceArtwork from "./PlaceArtwork.jsx";

function money(value) {
  return `৳${Number(value).toLocaleString("en-BD", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export default function PlaceCard({ place, isFavorite, isBusy, onOpen, onFavorite }) {
  const favoriteLabel = isFavorite ? "Remove from favorites" : "Add to favorites";
  const reviewed = Number(place.review_count || 0) > 0;

  return (
    <article className="place-card guide-card">
      <div className="card-cover">
        <PlaceArtwork category={place.category} />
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
        <p className="description">{place.description || "Discover this place in Dhaka."}</p>
        <div className={`card-rating${reviewed ? " has-reviews" : ""}`}>
          <Icon name="star" />
          {reviewed ? <><strong>{Number(place.average_rating).toFixed(1)}</strong><span>({place.review_count} {Number(place.review_count) === 1 ? "review" : "reviews"})</span></> : "No approved reviews yet"}
        </div>
      </div>
      <div className="card-footer">
        <span>Average spending per visit</span>
        {place.average_spend_per_visit != null
          ? <strong>{money(place.average_spend_per_visit)}</strong>
          : <strong className="price-unavailable">Not available</strong>}
      </div>
    </article>
  );
}
