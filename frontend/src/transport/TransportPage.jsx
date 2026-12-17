import Icon from "../Icon.jsx";

import { useRef, useState } from "react";
import Login from "../login.jsx";
import { apiRequest } from "../services/api.js";
import { useApiData } from "../services/useApiData.js";
import { LoadState, LocationDirectory, RequestError } from "./TransportShared.jsx";
import TransportMap from "./TransportMap.jsx";
import "./Transport.css";

const sections = [
  ["approved", "Journey planner", "route"],
  ["community", "Community fares", "chat"],
  ["submit", "Submit a fare", "tag"],
  ["locations", "Stops & locations", "pin"],
];

const blankRoute = {
  origin: "",
  destination: "",
  mode: "",
};

const currency = new Intl.NumberFormat("en-BD", {
  style: "currency",
  currency: "BDT",
});

function endpointType(endpoint) {
  if (!endpoint) return null;
  return typeof endpoint === "string"
    ? endpoint.split(":")[0]
    : endpoint.type;
}

function endpointKey(endpoint) {
  if (!endpoint) return "";

  if (typeof endpoint === "string") {
    return endpoint;
  }

  if (endpoint.type === "external") {
    return `external:${endpoint.latitude}:${endpoint.longitude}`;
  }

  return `${endpoint.type}:${endpoint.id}`;
}

function isExternalEndpoint(endpoint) {
  return endpointType(endpoint) === "external";
}

function routeFields(route) {
  const fields = {};

  for (const side of ["origin", "destination"]) {
    const endpoint = route[side];

    if (!endpoint || typeof endpoint !== "string") {
      continue;
    }

    const [type, id] = endpoint.split(":");

    fields[type === "place" ? `${side}_place` : side] = Number(id);
  }

  if (route.mode) {
    fields.transport_mode = Number(route.mode);
  }

  return fields;
}

function getSelectedEndpoint(endpoint, locations, places) {
  if (!endpoint) return null;

  if (typeof endpoint === "object") {
    if (endpoint.type === "external") {
      return {
        id: null,
        type: "external",
        name: endpoint.name,
        area: endpoint.area,
        coordinates: [
          Number(endpoint.latitude),
          Number(endpoint.longitude),
        ],
      };
    }

    return null;
  }

  const [type, rawId] = endpoint.split(":");
  const id = Number(rawId);

  const item =
    type === "location"
      ? locations.find((row) => row.id === id)
      : places.find((row) => row.id === id);

  if (!item) return null;

  const latitude = Number(item.latitude);
  const longitude = Number(item.longitude);

  const hasCoordinates =
    item.latitude !== null &&
    item.latitude !== undefined &&
    item.latitude !== "" &&
    item.longitude !== null &&
    item.longitude !== undefined &&
    item.longitude !== "" &&
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    longitude >= -180 &&
    longitude <= 180;

  return {
    id,
    type,
    name: item.name,
    coordinates: hasCoordinates ? [latitude, longitude] : null,
  };
}

function EndpointSelect({
  name,
  value,
  exclude,
  stops,
  places,
  onChange,
}) {
  const selectedValue =
    typeof value === "string" ? value : "";

  return (
    <label className="tr-field">
      {name}

      <select
        value={selectedValue}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="">Choose {name.toLowerCase()}</option>

        {[
          ["location", "Transport locations", stops],
          ["place", "Places", places],
        ].map(([type, group, rows]) => (
          <optgroup key={type} label={group}>
            {rows.map((row) => {
              const key = `${type}:${row.id}`;

              return (
                <option
                  value={key}
                  disabled={exclude === key}
                  key={key}
                >
                  {row.name}
                  {row.area ? ` · ${row.area}` : ""}
                </option>
              );
            })}
          </optgroup>
        ))}
      </select>
    </label>
  );
}

function EndpointDescription({ endpoint, side }) {
  if (!endpoint) return null;

  if (typeof endpoint === "string") {
    return null;
  }

  return (
    <div className="tr-endpoint-editor">
      <strong>
        {side === "origin" ? "Origin" : "Destination"}: New map location
      </strong>

      <p>
        Coordinates: {Number(endpoint.latitude).toFixed(6)},{" "}
        {Number(endpoint.longitude).toFixed(6)}
      </p>
    </div>
  );
}

function Contributions({
  list,
  token,
  onSignIn,
  community,
  refresh,
}) {
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);

  async function vote(row) {
    setBusy(row.id);
    setError(null);

    try {
      await apiRequest(
        "/transport/fares/" + row.id + "/votes/",
        {
          method: row.has_voted ? "DELETE" : "POST",
          token,
        }
      );

      refresh();
    } catch (failure) {
      setError(failure);
    } finally {
      setBusy(null);
    }
  }

  return (
    <section
      className="tr-panel"
      aria-label={
        community ? "Community submissions" : "Approved fares"
      }
    >
      <div className="tr-heading">
        <h2>
          {community ? "Community submissions" : "Approved fares"}
        </h2>

        <button className="tr-link" onClick={refresh}>
          Refresh
        </button>
      </div>

      <RequestError error={error} onSignIn={onSignIn} />

      <LoadState lists={[list]} onSignIn={onSignIn}>
        {list.rows.length === 0 && (
          <p className="tr-empty">
            No matching route submissions.
          </p>
        )}

        <ul className="tr-fares">
          {list.rows.map((row) => (
            <li key={row.id}>
              <div className="tr-trip">
                <p className="tr-meta">
                  {row.mode_name} · {row.status} ·{" "}
                  {new Date(row.submitted_at).toLocaleDateString()}
                </p>

                <p className="tr-route">
                  {row.origin_endpoint.name} (
                  {row.origin_endpoint.type}) →{" "}
                  {row.destination_endpoint.name} (
                  {row.destination_endpoint.type})
                </p>

                {row.route_notes && <p>{row.route_notes}</p>}

                {community && (
                  <div className="report-controls">
                    <span>
                      {row.vote_count}{" "}
                      {row.vote_count === 1 ? "vote" : "votes"}
                    </span>

                    {token ? (
                      row.can_vote ? (
                        <button
                          className="tr-link"
                          disabled={busy !== null}
                          onClick={() => vote(row)}
                        >
                          {row.has_voted ? "Remove vote" : "Upvote"}
                        </button>
                      ) : (
                        <span>Your submission</span>
                      )
                    ) : (
                      <button
                        className="tr-link"
                        onClick={onSignIn}
                      >
                        Sign in to upvote
                      </button>
                    )}
                  </div>
                )}
              </div>

              <strong className="tr-price">
                {Number(row.fare) === 0
                  ? "Free"
                  : currency.format(row.fare)}
              </strong>
            </li>
          ))}
        </ul>
      </LoadState>
    </section>
  );
}

function SubmitRoute({
  token,
  route,
  mode,
  onSaved,
  onSignIn,
  onUpdateEndpoint,
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  async function submit(event) {
    event.preventDefault();

    if (
      !mode ||
      !route.origin ||
      !route.destination ||
      busy
    ) {
      return;
    }

    const fields = new FormData(event.currentTarget);
    const payload = {
      ...routeFields(route),
      route_notes: fields.get("notes"),
      fare: mode.free ? "0.00" : fields.get("fare"),
    };

    for (const side of ["origin", "destination"]) {
      const endpoint = route[side];

      if (isExternalEndpoint(endpoint)) {
        const name = String(endpoint.name || "").trim();
        const area = String(endpoint.area || "").trim();
        const latitude = Number(Number(endpoint.latitude).toFixed(6));
        const longitude = Number(Number(endpoint.longitude).toFixed(6));

        if (!name || !area) {
          setError(
            new Error(
              `Enter a name and area for the new ${side} location.`
            )
          );
          return;
        }

        if (
          !Number.isFinite(latitude) ||
          !Number.isFinite(longitude) ||
          latitude < -90 ||
          latitude > 90 ||
          longitude < -180 ||
          longitude > 180
        ) {
          setError(
            new Error(`The ${side} location has invalid coordinates.`)
          );
          return;
        }

        payload[`${side}_new_location`] = {
          name,
          area,
          latitude,
          longitude,
        };
      }
    }

    setError(null);
    setBusy(true);

    try {
      const row = await apiRequest("/transport/fares/", {
        method: "POST",
        token,
        body: payload,
      });

      onSaved(row);
    } catch (failure) {
      setError(failure);
    } finally {
      setBusy(false);
    }
  }

  if (!token) {
    return (
      <button className="tr-primary" onClick={onSignIn}>
        Sign in to submit a route
      </button>
    );
  }

  return (
    <form className="tr-panel tr-submission" onSubmit={submit}>
      <h2>Share your route</h2>

      <p>
        Your route endpoints will be saved in KotoLagbe when you submit.
      </p>

      {["origin", "destination"].map((side) => {
        const endpoint = route[side];

        if (!isExternalEndpoint(endpoint)) {
          return null;
        }

        return (
          <div className="tr-new-location" key={side}>
            <h3>
              New {side === "origin" ? "origin" : "destination"} location
            </h3>

            <label className="tr-field">
              Location name
              <input
                type="text"
                maxLength={200}
                required
                value={endpoint.name || ""}
                onChange={(event) =>
                  onUpdateEndpoint(side, {
                    name: event.target.value,
                  })
                }
                placeholder="Enter a recognizable location name"
              />
            </label>

            <label className="tr-field">
              Area
              <input
                type="text"
                maxLength={150}
                required
                value={endpoint.area || ""}
                onChange={(event) =>
                  onUpdateEndpoint(side, {
                    area: event.target.value,
                  })
                }
                placeholder="Enter the area or neighborhood"
              />
            </label>

            <p className="tr-coordinate-display">
              Coordinates: {Number(endpoint.latitude).toFixed(6)},{" "}
              {Number(endpoint.longitude).toFixed(6)}
            </p>
          </div>
        );
      })}

      {mode?.free ? (
        <p>Walking fare: free</p>
      ) : (
        <label className="tr-field">
          Fare paid (BDT)
          <input
            name="fare"
            type="number"
            step=".01"
            min=".01"
            max="99999999.99"
            required
          />
        </label>
      )}

      <label className="tr-field">
        Route notes (optional)
        <textarea
          name="notes"
          rows={2}
          maxLength={500}
          placeholder="Boarding point, landmarks or directions"
        />
      </label>

      <button
        type="submit"
        className="tr-primary"
        disabled={busy || !mode}
      >
        {busy ? "Submitting…" : "Submit route"}
      </button>

      <RequestError error={error} onSignIn={onSignIn} />
    </form>
  );
}

function TripsToExplore({ fares, stops, places, onChoose }) {
  const trips = new Map();
  for (const fare of fares) {
    const start = fare.origin_endpoint;
    const end = fare.destination_endpoint;
    if (!start?.id || !end?.id) continue;
    const origin = start.type + ":" + start.id;
    const destination = end.type + ":" + end.id;
    const key = origin + "/" + destination;
    if (origin === destination || trips.has(key)) continue;
    const from = getSelectedEndpoint(origin, stops, places);
    const to = getSelectedEndpoint(destination, stops, places);
    if (!from || !to || !["location", "place"].includes(start.type) ||
        !["location", "place"].includes(end.type)) continue;
    trips.set(key, { origin, destination, from: from.name, to: to.name, fare });
    if (trips.size === 3) break;
  }

  if (!trips.size) return null;
  return (
    <section className="tr-panel tr-examples">
      <h2>Trips to explore</h2>
      {[...trips.values()].map(({ origin, destination, from, to, fare }) => (
        <button type="button" key={fare.id} onClick={() => onChoose({ origin, destination, mode: "" })}>
          <Icon name="route" />
          <span>{from} to {to}<small>{fare.mode_name} · Reported fare</small></span>
          <strong>{currency.format(fare.fare)}</strong>
        </button>
      ))}
    </section>
  );
}

function FareComparison({ rows, options, onChoose }) {
  const [order, setOrder] = useState("minimum_fare");
  const sorted = [...rows].sort((left, right) => Number(left[order]) - Number(right[order]));
  return (
    <section className="tr-panel tr-comparison">
      <div className="tr-heading">
        <h2>Fare comparison</h2>
        <label>Sort by{" "}
          <select value={order} onChange={event => setOrder(event.target.value)}>
            <option value="minimum_fare">Lowest fare</option>
            <option value="average_fare">Lowest average</option>
          </select>
        </label>
      </div>
      {!rows.length && <p>No approved fares for this route yet.</p>}
      <ul className="tr-summary-list">
        {sorted.map(row => {
          const option = options.find(item => item.name === row.transport_mode);
          return (
            <li key={row.transport_mode}>
              <strong className="tr-summary-mode">{row.transport_mode}</strong>
              <div><small>Average fare</small><strong>{currency.format(row.average_fare)}</strong></div>
              <div><small>Fare range</small>
                <strong>{currency.format(row.minimum_fare)} – {currency.format(row.maximum_fare)}</strong>
              </div>
              <div>
                <small className="tr-summary-count">
                  {row.submission_count} {row.submission_count === 1 ? "submission" : "submissions"}
                </small>
                {option && <button className="tr-link" onClick={() => onChoose(option)}>View fares</button>}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export default function TransportPage({
  path,
  initialDestination,
  token,
  onSignedIn,
  onRegister,
  onBack,
  onOpenPlace,
}) {
  const section = path.split("/")[2];
  const page = sections.some(([key]) => key === section) ? section : "approved";
  const results = useRef(null);
  const reports = useRef(null);

  function setPage(key) {
    window.location.assign(key === "approved" ? "#/transport" : "#/transport/" + key);
    window.scrollTo(0, 0);
  }

  function showSection(ref) {
    ref.current?.focus({ preventScroll: true });
    ref.current?.scrollIntoView({ block: "start" });
  }
  const [route, setRoute] = useState(() => ({
    ...blankRoute,
    destination: initialDestination ? `place:${initialDestination.id}` : "",
  }));
  const [login, setLogin] = useState(false);
  const [notice, setNotice] = useState("");

  const stops = useApiData("/transport/locations/");
  const places = useApiData("/places/");
  const modes = useApiData("/transport/modes/");

  const directory = initialDestination && !places.rows.some((row) => row.id === initialDestination.id)
    ? [...places.rows, initialDestination]
    : places.rows;
  const complete = Boolean(route.origin && route.destination);
  const origin = getSelectedEndpoint(route.origin, stops.rows, directory);
  const destination = getSelectedEndpoint(route.destination, stops.rows, directory);
  const routeEndpoints = complete ? { origin, destination } : null;

  const originType =
    endpointType(route.origin) === "external"
      ? "location"
      : endpointType(route.origin);

  const destinationType =
    endpointType(route.destination) === "external"
      ? "location"
      : endpointType(route.destination);

  const pair =
    originType && destinationType
      ? `${originType}-${destinationType}`
      : "";

  const options = complete
    ? modes.rows.filter((mode) =>
        mode.endpoint_pairs.includes(pair)
      )
    : [];

  const mode = options.find(
    (option) => String(option.id) === route.mode
  );

  const databaseRoute =
    complete &&
    typeof route.origin === "string" &&
    typeof route.destination === "string";

  const fields = routeFields({
    ...route,
    mode: mode ? route.mode : "",
  });

  const query = new URLSearchParams(fields).toString();

  const listing =
    page === "community"
      ? "/transport/fares/community/"
      : "/transport/fares/";

  const list = useApiData(
    ["community", "approved"].includes(page) && databaseRoute
      ? listing + "?" + query
      : ["community", "approved"].includes(page) && !complete
        ? listing
        : null,
    token
  );

  const summary = useApiData(
    page === "approved" && databaseRoute
      ? "/transport/fares/summary/?" + query
      : null
  );

  const signIn = () => setLogin(true);

  function changeEnd(side, endpoint) {
    setRoute((old) => ({
      ...old,
      [side]: endpoint,
      mode: "",
    }));
  }

  function selectMarker(type, id) {
    const endpoint = `${type}:${id}`;

    if (!route.origin && route.destination) {
      if (endpoint !== endpointKey(route.destination)) changeEnd("origin", endpoint);
    } else if (!route.origin || route.destination) {
      setRoute({
        origin: endpoint,
        destination: "",
        mode: "",
      });
    } else if (endpointKey(route.origin) !== endpoint) {
      changeEnd("destination", endpoint);
    }
  }

  function selectExternalEndpoint(side, endpoint) {
    const external = {
      ...endpoint,
      type: "external",
      name: endpoint.name || "Selected map point",
      area: endpoint.area || "",
      latitude: Number(endpoint.latitude),
      longitude: Number(endpoint.longitude),
    };

    changeEnd(side, external);
  }

  function updateExternalEndpoint(side, updates) {
    setRoute((old) => {
      const endpoint = old[side];

      if (!isExternalEndpoint(endpoint)) {
        return old;
      }

      return {
        ...old,
        [side]: {
          ...endpoint,
          ...updates,
        },
      };
    });
  }

  function refresh() {
    list.reload();
    summary.reload();
  }

  function clearRoute() {
    setRoute(blankRoute);
    setNotice("");
  }

  if (login) {
    return (
      <section className="tr-login">
        <button
          className="tr-back"
          onClick={() => setLogin(false)}
        >
          ← Back to transport
        </button>

        <Login
          initialUsername={localStorage.getItem("username") || ""}
          onSwitchToRegister={onRegister}
          onLoginSuccess={(data) => {
            setLogin(false);
            onSignedIn(data);
          }}
        />
      </section>
    );
  }

  return (
    <section className="tr-page" aria-label="Transport">
      <button className="tr-back" onClick={onBack}>
        ← Back to places
      </button>

      <nav className="tr-sections" aria-label="Transport sections">
        {sections.map(([key, label, icon]) => (
          <button
            key={key}
            aria-pressed={page === key}
            onClick={() => {
              setPage(key);
              setNotice("");
            }}
          >
            <Icon name={icon} />
            <span>{label}</span>
          </button>
        ))}
      </nav>

      <header className="tr-header">
        <div className="tr-header-copy">
          <h1>{page === "approved" ? "Get around Dhaka" : sections.find(([key]) => key === page)[1]}</h1>
          {page === "approved" && <p>Compare fares and plan your journey across the city.</p>}
        </div>
      </header>

      {notice && page === "community" && <p role="status">{notice}</p>}

      {page === "locations" ? (
        <LoadState lists={[stops]} onSignIn={signIn}>
          <section className="tr-panel">
            <h2>Transport locations</h2>

            <LocationDirectory
              locations={stops.rows}
              onStart={stop => {
                const origin = "location:" + stop.id;
                setRoute(old => ({
                  origin,
                  destination: old.destination === origin ? "" : old.destination,
                  mode: "",
                }));
                setNotice("");
                setPage("approved");
              }}
              token={token}
              onSignIn={signIn}
            />
          </section>
        </LoadState>
      ) : (
        <LoadState lists={[stops, places, modes]} onSignIn={signIn}>
          <div className={`tr-explorer${page === "approved" || page === "submit" ? " has-map" : ""}`}>
            <section className="tr-panel tr-route-panel" aria-label="Journey planner">
              <div className="tr-heading">
                <div>
                  <h2>Your journey</h2>
                </div>
                <button className="tr-link" onClick={clearRoute}>
                  Clear route
                </button>
              </div>

              <p className="tr-panel-intro">
                Select where your journey starts and ends.
              </p>

              <div className="tr-fields">
                <EndpointSelect
                  name="Origin"
                  value={route.origin}
                  exclude={endpointKey(route.destination)}
                  stops={stops.rows}
                  places={directory}
                  onChange={(key) => changeEnd("origin", key)}
                />

                <button
                  type="button"
                  className="tr-swap"
                  aria-label="Swap origin and destination"
                  disabled={!route.origin && !route.destination}
                  onClick={() => setRoute(old => ({
                    origin: old.destination,
                    destination: old.origin,
                    mode: "",
                  }))}
                >
                  <Icon name="sort" />
                </button>
                <EndpointSelect
                  name="Destination"
                  value={route.destination}
                  exclude={endpointKey(route.origin)}
                  stops={stops.rows}
                  places={directory}
                  onChange={(key) => changeEnd("destination", key)}
                />

                <label className="tr-field">
                  Transport mode
                  <select
                    disabled={!complete}
                    value={mode ? route.mode : ""}
                    onChange={(event) =>
                      setRoute({
                        ...route,
                        mode: event.target.value,
                      })
                    }
                  >
                    <option value="">
                      {page === "submit" ? "Choose a mode" : "All compatible modes"}
                    </option>
                    {options.map((option) => (
                      <option key={option.id} value={option.id}>
                        {option.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {page === "approved" && (
                <button className="tr-compare" disabled={!complete} onClick={() => showSection(results)}>
                  <Icon name="search" /> Compare routes
                </button>
              )}

              {(route.origin || route.destination) && (
                <div className="tr-route-preview" aria-live="polite">
                  <div className="tr-route-preview-stop">
                    <span className="tr-route-point origin-point">A</span>
                    <div>
                      <small>STARTING POINT</small>
                      <strong>
                        {origin?.name || "Choose an origin"}
                      </strong>
                    </div>
                  </div>
                  <span className="tr-route-connector" aria-hidden="true" />
                  <div className="tr-route-preview-stop">
                    <span className="tr-route-point destination-point">B</span>
                    <div>
                      <small>DESTINATION</small>
                      <strong>
                        {destination?.name || "Choose a destination"}
                      </strong>
                    </div>
                  </div>
                </div>
              )}

              {route.origin && typeof route.origin === "object" && (
                <EndpointDescription endpoint={route.origin} side="origin" />
              )}
              {route.destination && typeof route.destination === "object" && (
                <EndpointDescription endpoint={route.destination} side="destination" />
              )}

              {complete && !options.length && (
                <p className="tr-inline-warning">No active transport modes serve this route.</p>
              )}

              {complete && (
                <p className="tr-selection-note">
                  You can also change either endpoint by selecting a marker on the map.
                </p>
              )}
            </section>

            {(page === "approved" || page === "submit") && (
              <section className="tr-panel tr-map-panel" aria-label="Interactive route map">
                <div className="tr-heading">
                  <div>
                    <h2>{page === "submit" ? "Select route locations" : "Explore the map"}</h2>
                  </div>
                  <span className="tr-live-label"><i /> Interactive map</span>
                </div>
                <p className="tr-panel-intro">
                  Search for a place, select a stop or click the map to set a route point.
                </p>
                <TransportMap
                  locations={stops.rows}
                  places={directory}
                  onSelectEndpoint={selectMarker}
                  onSelectExternalEndpoint={selectExternalEndpoint}
                  onOpenPlace={onOpenPlace}
                  routeEndpoints={routeEndpoints}
                />
              </section>
            )}
          </div>

          {page === "approved" && (
            <div className="tr-results" ref={results} tabIndex={-1}>
              {complete && databaseRoute && (
                <div className="tr-trip-title">
                  <h2>{origin?.name} to {destination?.name}</h2>
                  <button className="tr-link" onClick={() => window.scrollTo(0, 0)}>Edit journey</button>
                </div>
              )}
              {!route.origin && !route.destination && (
                <TripsToExplore fares={list.rows} stops={stops.rows} places={directory}
                  onChoose={trip => {
                    setRoute(trip);
                    window.scrollTo(0, 0);
                  }}
                />
              )}
              {complete && databaseRoute ? (
                <LoadState lists={[summary]}>
                  <FareComparison
                    rows={summary.data?.transport_options || []}
                    options={options}
                    onChoose={option => {
                      setRoute(old => ({ ...old, mode: String(option.id) }));
                      showSection(reports);
                    }}
                  />
                </LoadState>
              ) : complete ? (
                <section className="tr-panel">
                  <p>
                    This route includes a new map location. Submit it
                    first to add it to KotoLagbe and make it available
                    for fare contributions.
                  </p>

                  <button
                    className="tr-primary"
                    onClick={() => setPage("submit")}
                  >
                    Continue to route submission
                  </button>
                </section>
              ) : null}

              <div ref={reports} className="tr-reports" tabIndex={-1}>
                <Contributions
                  list={list}
                  token={token}
                  onSignIn={signIn}
                  community={false}
                  refresh={refresh}
                />
              </div>
            </div>
          )}

          {page === "submit" && (
            <SubmitRoute
              token={token}
              route={route}
              mode={mode}
              onSignIn={signIn}
              onUpdateEndpoint={updateExternalEndpoint}
              onSaved={(row) => {
                setPage("community");
                list.reload();
                setNotice(
                  "Route #" + row.id + " submitted for approval."
                );
              }}
            />
          )}

          {page === "community" && (
            <Contributions
              list={list}
              token={token}
              onSignIn={signIn}
              community
              refresh={refresh}
            />
          )}
        </LoadState>
      )}
    </section>
  );
}
