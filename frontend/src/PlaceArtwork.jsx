import { useState } from "react";
import Icon from "./Icon.jsx";
import { approvedPlacePhoto, isKarwanBazar, isLalbaghFort, placeKind } from "./placeGuide.js";
import mall from "./assets/photos/mall-atrium.jpg";
import bazar from "./assets/photos/karwan-bazar.webp";
import fort from "./assets/photos/lalbagh-fort.jpg";
import city from "./assets/photos/dhaka-aerial.jpg";

const covers = {
  mall: { src: mall, alt: "A shopping mall atrium with several floors of shops" },
  market: { src: bazar, alt: "Vegetable stalls at Karwan Bazar" },
  area: { src: city, alt: "An aerial view of Dhaka", label: "Dhaka city view" },
};

function localCover(place) {
  const kind = placeKind(place);
  if (isLalbaghFort(place?.name)) return { src: fort, alt: "Lalbagh Fort and its gardens", label: "" };
  if (isKarwanBazar(place?.name) && kind === "market") return { ...covers.market, label: "" };
  return covers[kind];
}

export default function PlaceArtwork({ place, category, photos = place?.photos, eager = false, compact = false }) {
  const [failedUrl, setFailedUrl] = useState(null);
  const approved = approvedPlacePhoto(photos, place?.id);
  if (approved && approved.image !== failedUrl) {
    return <img className="place-artwork" src={approved.image}
      alt={approved.caption || `Visitor photo of ${place.name}`}
      loading={eager ? "eager" : "lazy"} decoding="async" onError={() => setFailedUrl(approved.image)} />;
  }

  const listing = place ?? { category };
  const kind = placeKind(listing);
  const cover = localCover(listing);
  if (!cover && compact && (kind === "cafe" || kind === "restaurant")) {
    return <span className="food-card-icon"><Icon name={kind} /></span>;
  }
  if (!cover) {
    return <span className="place-artwork empty-cover"><Icon name="photo" />No photo yet</span>;
  }
  return (
    <>
      <img className="place-artwork" src={cover.src} alt={cover.alt}
        loading={eager ? "eager" : "lazy"} decoding="async" />
      {cover.label !== "" && <span className="cover-caption">{cover.label || "Category photo"}</span>}
    </>
  );
}
