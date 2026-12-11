import { useEffect, useState } from "react";
import { apiRequest } from "./services/api.js";
import "./RecentPriceChanges.css";

function money(value) {
  return `৳${Number(value).toLocaleString("en-BD", { maximumFractionDigits: 2 })}`;
}

export default function RecentPriceChanges() {
  const [changes, setChanges] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    apiRequest("/places/price-changes/recent/")
      .then((data) => { if (active) setChanges(Array.isArray(data) ? data : data?.results || []); })
      .catch((err) => { if (active) setError(err.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  return (
    <section className="recent-prices page-section">
      <header className="section-heading">
        <div><p className="eyebrow">COMMUNITY PRICE TRACKER</p><h1>Recent price changes</h1>
          <p>Prices appear here only after an administrator approves the update.</p></div>
      </header>
      {loading && <p className="message" role="status">Loading recent price changes…</p>}
      {error && <p className="message error" role="alert">{error}</p>}
      {!loading && !error && changes.length === 0 && <p className="message">No approved price changes yet.</p>}
      <div className="recent-price-list">
        {changes.map((change) => (
          <article className="recent-price-row" key={change.id}>
            <div className="recent-price-main"><strong>{change.item_name}</strong><span>{change.place_name}</span></div>
            <div className="recent-price-values">
              {change.previous_price != null && <span className="recent-price-old">Was {money(change.previous_price)}</span>}
              <strong>{money(change.price)}</strong>
              {change.previous_price == null ? <span className="recent-price-status">First approved price</span> : Number(change.price) > Number(change.previous_price) ? <span className="recent-price-up">Price increased</span> : Number(change.price) < Number(change.previous_price) ? <span className="recent-price-down">Price decreased</span> : <span className="recent-price-status">No change</span>}
            </div>
            <time dateTime={change.reviewed_at || change.submitted_at}>{new Date(change.reviewed_at || change.submitted_at).toLocaleDateString()}</time>
          </article>
        ))}
      </div>
      <p className="recent-price-note">Community-submitted price updates are reviewed by an admin before they affect the displayed prices.</p>
    </section>
  );
}
