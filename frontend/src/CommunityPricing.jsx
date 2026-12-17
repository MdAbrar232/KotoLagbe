
import { useCallback, useEffect, useState } from "react";
import { apiRequest } from "./services/api.js";
import "./CommunityPricing.css";

function asList(data) {
  return Array.isArray(data) ? data : data?.results || [];
}

function money(value) {
  return `৳${Number(value || 0).toLocaleString("en-BD", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

const emptyItems = [];

function CommunityPricing({ placeId, place, items = emptyItems, token, onSignIn, panel, onPanelChange }) {
  const activePanel = !token && panel === "history" ? "overview" : panel;
  const [suggestions, setSuggestions] = useState([]);
  const [priceContributions, setPriceContributions] = useState({});
  const [visits, setVisits] = useState([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [actionMessage, setActionMessage] = useState("");

  const [visitLines, setVisitLines] = useState([
    { item: "", item_name: "", quantity: "1", unit_price: "" },
  ]);
  const [visitSubmitting, setVisitSubmitting] = useState(false);
  const [visitMessage, setVisitMessage] = useState("");
  const [visitError, setVisitError] = useState("");

  const loadCommunityData = useCallback((signal) => {

    return Promise.all([
        apiRequest(
          `/places/items/suggestions/?place=${placeId}`,
          { token }
        ),
        token
          ? apiRequest("/places/visits/", { token })
          : Promise.resolve([]),
        ...items.map((item) =>
          apiRequest(
            `/places/items/${item.id}/price-contributions/`,
            { token }
          ).catch(() => [])
        ),
      ]).then(([suggestionData, visitData, ...priceData]) => {
      if (signal?.aborted) return;
      setError("");
      setSuggestions(asList(suggestionData));

      const ownVisits = asList(visitData).filter(
        (visit) => Number(visit.place) === Number(placeId)
      );
      setVisits(ownVisits);

      const contributionMap = {};
      items.forEach((item, index) => {
        contributionMap[item.id] = asList(priceData[index]);
      });
      setPriceContributions(contributionMap);
    }).catch((err) => {
      if (!signal?.aborted) setError(err.message || "Could not load community pricing data.");
    }).finally(() => {
      if (!signal?.aborted) setLoading(false);
    });
  }, [placeId, token, items]);

  useEffect(() => {
    const controller = new AbortController();
    loadCommunityData(controller.signal);
    return () => controller.abort();
  }, [loadCommunityData]);

  function updateVisitLine(index, field, value) {
    setVisitLines((current) =>
      current.map((line, lineIndex) =>
        lineIndex === index
          ? { ...line, [field]: value }
          : line
      )
    );
  }

  function addVisitLine() {
    setVisitLines((current) => [
      ...current,
      { item: "", item_name: "", quantity: "1", unit_price: "" },
    ]);
  }

  function removeVisitLine(index) {
    setVisitLines((current) =>
      current.filter((_, lineIndex) => lineIndex !== index)
    );
  }

  const calculatedTotal = visitLines.reduce((total, line) => {
    const quantity = Number(line.quantity);
    const price = Number(line.unit_price);

    if (
      Number.isFinite(quantity) &&
      Number.isFinite(price) &&
      quantity > 0 &&
      price > 0
    ) {
      return total + quantity * price;
    }

    return total;
  }, 0);

  async function submitVisit(event) {
    event.preventDefault();

    if (!token) {
      onSignIn?.();
      return;
    }

    const invalidLine = visitLines.some((line) => {
      const quantity = Number(line.quantity);
      const price = Number(line.unit_price);

      return (
        (!line.item && !line.item_name.trim()) ||
        !Number.isInteger(quantity) ||
        quantity < 1 ||
        !Number.isFinite(price) ||
        price <= 0
      );
    });

    if (invalidLine) {
      setVisitError(
        "Complete every item/activity with a valid name, quantity, and price."
      );
      return;
    }

    const payload = {
      place: Number(placeId),
      items: visitLines.map((line) => ({
        item: line.item ? Number(line.item) : null,
        item_name: line.item
          ? items.find(
              (item) => Number(item.id) === Number(line.item)
            )?.name || line.item_name
          : line.item_name.trim(),
        quantity: Number(line.quantity),
        unit_price: Number(line.unit_price).toFixed(2),
      })),
    };

    setVisitSubmitting(true);
    setVisitError("");
    setVisitMessage("");

    try {
      await apiRequest("/places/visits/", {
        method: "POST",
        token,
        body: payload,
      });

      setVisitLines([
        { item: "", item_name: "", quantity: "1", unit_price: "" },
      ]);

      setVisitMessage(
        "Your visit spending has been submitted for moderation."
      );

      setLoading(true);
      await loadCommunityData();
    } catch (err) {
      setVisitError(err.message);
    } finally {
      setVisitSubmitting(false);
    }
  }

  async function vote(path, hasVoted) {
    if (!token) {
      onSignIn?.();
      return;
    }

    setActionError("");
    setActionMessage("");

    try {
      await apiRequest(path, {
        method: hasVoted ? "DELETE" : "POST",
        token,
      });

      setActionMessage(
        hasVoted
          ? "Your vote has been removed."
          : "Your vote has been recorded."
      );

      setLoading(true);
      await loadCommunityData();
    } catch (err) {
      setActionError(err.message);
    }
  }

  return (
    <section className="community-pricing">
      <div className="community-heading">
        <h2 id="guide-pricing" tabIndex={-1}>Community spending and contributions</h2>
        <p>
          Browse local prices, share what you spent, and check community contributions.
        </p>
      </div>

      <nav className="community-tabs" aria-label="Community pricing sections">
        {[
          ["overview", "Overview"],
          ["share", "Share spending"],
          ["suggestions", "Item suggestions"],
          ["prices", "Price contributions"],
          ...(token ? [["history", "My submissions"]] : []),
        ].map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-pressed={activePanel === id}
            onClick={() => onPanelChange(id)}
          >
            {label}
          </button>
        ))}
      </nav>

      {error && <p className="community-error">{error}</p>}
      {actionError && <p className="community-error">{actionError}</p>}
      {actionMessage && (
        <p className="community-success">{actionMessage}</p>
      )}

      {/* Average spending per visit */}
      {activePanel === "overview" && (
      <section className="community-panel">
        <h3>Average spending per visit</h3>

        <div className="community-average">
          <strong>
            {place?.average_spend_per_visit != null
              ? money(place.average_spend_per_visit)
              : "Not available"}
          </strong>

          <span>
            Based on {Number(place?.approved_visit_count || 0)} approved visits
          </span>
        </div>

        <p className="community-note">
          This average is calculated from approved visitor spending reports,
          not from individual menu prices.
        </p>
      </section>
      )}

      {/* Visit submission */}
      {activePanel === "share" && (
      <section className="community-panel">
        <h3>Share your visit spending</h3>
        <p className="community-note">
          Record the items, rides, activities, or other expenses from one visit.
          Each submission represents a separate visit.
        </p>

        {!token ? (
          <p>
            <button
              type="button"
              className="community-link"
              onClick={onSignIn}
            >
              Sign in
            </button>{" "}
            to share your spending.
          </p>
        ) : (
          <form className="visit-form" onSubmit={submitVisit}>
            {visitLines.map((line, index) => (
              <div className="visit-line" key={index}>
                <div className="visit-line-heading">
                  <strong>Entry {index + 1}</strong>

                  {visitLines.length > 1 && (
                    <button
                      type="button"
                      className="community-remove"
                      onClick={() => removeVisitLine(index)}
                    >
                      Remove
                    </button>
                  )}
                </div>

                <label htmlFor={`visit-item-${index}`}>
                  Existing item or activity
                </label>

                <select
                  id={`visit-item-${index}`}
                  value={line.item}
                  onChange={(event) => {
                    const selectedId = event.target.value;
                    const selectedItem = items.find(
                      (item) => String(item.id) === selectedId
                    );

                    updateVisitLine(index, "item", selectedId);
                    updateVisitLine(
                      index,
                      "item_name",
                      selectedItem?.name || ""
                    );
                  }}
                >
                  <option value="">Other item or activity</option>
                  {items.map((item) => (
                    <option value={item.id} key={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>

                {!line.item && (
                  <>
                    <label htmlFor={`visit-name-${index}`}>
                      Item/activity name
                    </label>
                    <input
                      id={`visit-name-${index}`}
                      type="text"
                      maxLength={200}
                      required
                      value={line.item_name}
                      onChange={(event) =>
                        updateVisitLine(
                          index,
                          "item_name",
                          event.target.value
                        )
                      }
                      placeholder="e.g. Entry fee or Boat ride"
                    />
                  </>
                )}

                <div className="visit-fields">
                  <div>
                    <label htmlFor={`visit-quantity-${index}`}>
                      Quantity
                    </label>
                    <input
                      id={`visit-quantity-${index}`}
                      type="number"
                      min="1"
                      step="1"
                      required
                      value={line.quantity}
                      onChange={(event) =>
                        updateVisitLine(
                          index,
                          "quantity",
                          event.target.value
                        )
                      }
                    />
                  </div>

                  <div>
                    <label htmlFor={`visit-price-${index}`}>
                      Unit price (BDT)
                    </label>
                    <input
                      id={`visit-price-${index}`}
                      type="number"
                      min="0.01"
                      step="0.01"
                      required
                      value={line.unit_price}
                      onChange={(event) =>
                        updateVisitLine(
                          index,
                          "unit_price",
                          event.target.value
                        )
                      }
                      placeholder="0.00"
                    />
                  </div>
                </div>

                <p className="visit-line-total">
                  Entry total:{" "}
                  {money(
                    Number(line.quantity || 0) *
                    Number(line.unit_price || 0)
                  )}
                </p>
              </div>
            ))}

            <button
              type="button"
              className="community-secondary-button"
              onClick={addVisitLine}
            >
              + Add another item/activity
            </button>

            <div className="visit-total">
              <span>Calculated visit total</span>
              <strong>{money(calculatedTotal)}</strong>
            </div>

            {visitError && (
              <p className="community-error">{visitError}</p>
            )}
            {visitMessage && (
              <p className="community-success">{visitMessage}</p>
            )}

            <button
              type="submit"
              className="community-primary-button"
              disabled={visitSubmitting}
            >
              {visitSubmitting
                ? "Submitting..."
                : "Submit visit spending"}
            </button>
          </form>
        )}
      </section>
      )}

      {/* Community item suggestions */}
      {activePanel === "suggestions" && (
      <section className="community-panel">
        <h3>Community item suggestions</h3>
        <p className="community-note">
          Vote for useful suggestions instead of submitting duplicate items.
        </p>

        {loading ? (
          <p>Loading suggestions...</p>
        ) : suggestions.length === 0 ? (
          <p>No pending item suggestions at the moment.</p>
        ) : (
          <div className="community-list">
            {suggestions.map((suggestion) => (
              <article className="community-entry" key={suggestion.id}>
                <div>
                  <strong>{suggestion.name}</strong>
                  <span>{suggestion.category}</span>
                  {suggestion.description && (
                    <p>{suggestion.description}</p>
                  )}
                </div>

                <div className="community-vote-row">
                  <span>{suggestion.vote_count || 0} votes</span>
                  <button
                    type="button"
                    disabled={!token}
                    onClick={() =>
                      vote(
                        `/places/items/${suggestion.id}/votes/`,
                        suggestion.has_voted
                      )
                    }
                  >
                    {suggestion.has_voted ? "Remove vote" : "Upvote"}
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}

        {!token && (
          <p className="community-note">
            <button
              type="button"
              className="community-link"
              onClick={onSignIn}
            >
              Sign in
            </button>{" "}
            to vote on suggestions.
          </p>
        )}
      </section>
      )}

      {/* Community price contributions and average item prices */}
      {activePanel === "prices" && (
      <section className="community-panel">
        <h3>Community price contributions</h3>
        <p className="community-note">
          See the average approved price for each item. Price votes are
          separate from votes on item suggestions.
        </p>

        {loading ? (
          <p>Loading price contributions...</p>
        ) : items.length === 0 ? (
          <p>No approved items available for price contributions yet.</p>
        ) : (
          items.map((item) => {
            const contributions = priceContributions[item.id] || [];

            return (
              <div className="community-price-group" key={item.id}>
                <h4>{item.name}</h4>

                <div className="community-average">
                  <strong>
                    {item.average_price != null
                      ? money(item.average_price)
                      : "Not available"}
                  </strong>
                  <span>Average approved item price</span>
                </div>

                <p className="community-note">
                  Calculated from approved price submissions only.
                </p>

                {contributions.length === 0 ? (
                  <p className="community-note">
                    No price contributions available.
                  </p>
                ) : (
                  contributions.map((contribution) => (
                    <article
                      className="community-entry"
                      key={contribution.id}
                    >
                      <div>
                        <strong>{money(contribution.price)}</strong>
                        <span>
                          Submitted{" "}
                          {contribution.submitted_at
                            ? new Date(
                                contribution.submitted_at
                              ).toLocaleDateString()
                            : ""}
                        </span>
                      </div>

                      <div className="community-vote-row">
                        <span>{contribution.vote_count || 0} votes</span>
                        <button
                          type="button"
                          disabled={!token}
                          onClick={() =>
                            vote(
                              `/places/price-submissions/${contribution.id}/votes/`,
                              contribution.has_voted
                            )
                          }
                        >
                          {contribution.has_voted
                            ? "Remove vote"
                            : "Upvote"}
                        </button>
                      </div>
                    </article>
                  ))
                )}
              </div>
            );
          })
        )}

        {!token && (
          <p className="community-note">
            <button
              type="button"
              className="community-link"
              onClick={onSignIn}
            >
              Sign in
            </button>{" "}
            to vote on price contributions.
          </p>
        )}
      </section>
      )}

      {/* Own visit history */}
      {token && activePanel === "history" && (
        <section className="community-panel">
          <h3>Your visit submissions</h3>

          {loading ? (
            <p>Loading your submissions...</p>
          ) : visits.length === 0 ? (
            <p>You have not submitted a visit for this place yet.</p>
          ) : (
            <div className="community-list">
              {visits.map((visit) => (
                <article className="community-entry" key={visit.id}>
                  <div>
                    <strong>{money(visit.total_spend)}</strong>
                    <span>
                      {visit.created_at
                        ? new Date(
                            visit.created_at
                          ).toLocaleDateString()
                        : ""}
                    </span>

                    {visit.items?.map((entry) => (
                      <p key={entry.id}>
                        {entry.item_name} × {entry.quantity} —{" "}
                        {money(entry.line_total)}
                      </p>
                    ))}

                    {visit.rejection_reason && (
                      <p className="community-error">
                        Reason: {visit.rejection_reason}
                      </p>
                    )}
                  </div>

                  <span className={`community-status status-${visit.status}`}>
                    {visit.status}
                  </span>
                </article>
              ))}
            </div>
          )}
        </section>
      )}
    </section>
  );
}

export default CommunityPricing;
