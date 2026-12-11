import { useMemo, useState } from "react";
import { apiRequest } from "./services/api.js";
import "./PriceComparison.css";

function asList(data) {
  return Array.isArray(data) ? data : data?.results || [];
}

function money(value) {
  return `৳${Number(value).toLocaleString("en-BD", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export default function PriceComparison() {
  const [search, setSearch] = useState("");
  const [submittedSearch, setSubmittedSearch] = useState("");
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [searched, setSearched] = useState(false);

  async function handleSearch(event) {
    event.preventDefault();
    const query = search.trim();

    if (!query) {
      setError("Enter an item name to compare prices.");
      setItems([]);
      setSearched(false);
      return;
    }

    setLoading(true);
    setError("");
    setSubmittedSearch(query);

    try {
      const data = await apiRequest(
        `/places/items/?search=${encodeURIComponent(query)}`
      );
      setItems(asList(data));
      setSearched(true);
    } catch (failure) {
      setError(failure.message || "Could not load item prices.");
      setItems([]);
      setSearched(false);
    } finally {
      setLoading(false);
    }
  }

  const groups = useMemo(() => {
    const grouped = new Map();

    for (const item of items) {
      const name = (item.name || "").trim();
      const category = (item.category || "").trim();
      const key = `${name.toLocaleLowerCase()}::${category.toLocaleLowerCase()}`;

      if (!grouped.has(key)) {
        grouped.set(key, { name, category, rows: [] });
      }

      grouped.get(key).rows.push(item);
    }

    return [...grouped.values()]
      .map((group) => {
        const priced = group.rows
          .filter(
            (item) =>
              item.average_price !== null &&
              item.average_price !== undefined
          )
          .sort(
            (a, b) =>
              Number(a.average_price) - Number(b.average_price)
          );

        const priceDifference =
          priced.length > 1
            ? Number(priced[priced.length - 1].average_price) -
              Number(priced[0].average_price)
            : null;

        return {
          ...group,
          priceDifference,
          rows: [...group.rows].sort((a, b) => {
            if (a.average_price == null) return 1;
            if (b.average_price == null) return -1;

            return (
              Number(a.average_price) - Number(b.average_price)
            );
          }),
          cheapestId: priced[0]?.id ?? null,
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [items]);

  return (
    <section
      className="price-comparison-page"
      aria-labelledby="price-comparison-title"
    >
      <div className="price-comparison-heading">
        <p className="price-comparison-eyebrow">
          KotoLagbe · Local prices
        </p>

        <h1 id="price-comparison-title">Compare prices</h1>

        <p>
          Search for an item and compare its approved average price at
          different places.
        </p>
      </div>

      <form
        className="price-comparison-search"
        onSubmit={handleSearch}
        role="search"
      >
        <label htmlFor="compare-item-search">Item name</label>

        <div className="price-comparison-search-row">
          <input
            id="compare-item-search"
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="For example: coffee, biryani, tea"
          />

          <button type="submit" disabled={loading}>
            {loading ? "Searching…" : "Compare"}
          </button>
        </div>
      </form>

      {error && (
        <p
          className="price-comparison-message is-error"
          role="alert"
        >
          {error}
        </p>
      )}

      {loading && (
        <p className="price-comparison-message" role="status">
          Searching approved item prices…
        </p>
      )}

      {!loading && searched && groups.length === 0 && (
        <p className="price-comparison-message">
          No approved items found for “{submittedSearch}”. Try another
          item name.
        </p>
      )}

      {!loading && groups.length > 0 && (
        <div
          className="price-comparison-results"
          aria-live="polite"
        >
          <p className="price-comparison-count">
            {items.length} matching{" "}
            {items.length === 1 ? "listing" : "listings"}
          </p>

          {groups.map((group) => (
            <article
              className="price-comparison-group"
              key={`${group.name}-${group.category}`}
            >
              <div className="price-comparison-group-heading">
                <h2>{group.name}</h2>

                {group.category && <span>{group.category}</span>}
              </div>

              {group.rows.length < 2 && (
                <p className="price-comparison-note">
                  Only one place has this item listed so far.
                </p>
              )}

              {group.priceDifference !== null && (
                <p className="price-comparison-note">
                  Price difference between highest and lowest:{" "}
                  {money(group.priceDifference)}
                </p>
              )}

              <div className="price-comparison-table-wrap">
                <table className="price-comparison-table">
                  <thead>
                    <tr>
                      <th scope="col">Place</th>
                      <th scope="col">Average price</th>
                      <th scope="col"> </th>
                    </tr>
                  </thead>

                  <tbody>
                    {group.rows.map((item) => (
                      <tr
                        key={item.id}
                        className={
                          item.id === group.cheapestId &&
                          group.rows.length > 1
                            ? "is-cheapest"
                            : ""
                        }
                      >
                        <td>
                          {item.place_name || `Place #${item.place}`}
                        </td>

                        <td>
                          {item.average_price == null
                            ? "No approved price yet"
                            : money(item.average_price)}
                        </td>

                        <td>
                          {item.id === group.cheapestId &&
                          group.rows.length > 1 ? (
                            <span className="cheapest-label">
                              Lowest
                            </span>
                          ) : (
                            ""
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </article>
          ))}

          <p className="price-comparison-footnote">
            Prices are averages from approved community submissions.
            They may change, so check with the place before visiting.
          </p>
        </div>
      )}

      {!searched && !loading && !error && (
        <p className="price-comparison-message">
          Search an item to see prices reported by the KotoLagbe
          community.
        </p>
      )}
    </section>
  );
}