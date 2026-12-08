
import { useState } from "react";
import Login from "../login.jsx";
import { apiRequest } from "../services/api.js";
import { useApiData } from "../services/useApiData.js";
import { LoadState, LocationDirectory, RequestError } from "./TransportShared.jsx";
import TransportMap from "./TransportMap.jsx";
import "./Transport.css";

const sections = [
  ["approved", "Find fares"],
  ["community", "Community submissions"],
  ["submit", "Submit a route"],
  ["locations", "Locations"],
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

export default function TransportPage({
  token,
  onSignedIn,
  onRegister,
  onBack,
  onOpenPlace,
}) {
  const [page, setPage] = useState("approved");
  const [route, setRoute] = useState(blankRoute);
  const [login, setLogin] = useState(false);
  const [notice, setNotice] = useState("");

  const stops = useApiData("/transport/locations/");
  const places = useApiData("/places/");
  const modes = useApiData("/transport/modes/");

  const complete = Boolean(route.origin && route.destination);

  const routeEndpoints = complete
    ? {
        origin: getSelectedEndpoint(
          route.origin,
          stops.rows,
          places.rows
        ),
        destination: getSelectedEndpoint(
          route.destination,
          stops.rows,
          places.rows
        ),
      }
    : null;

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

    if (!route.origin || route.destination) {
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

      <header className="tr-header">
        <h1>Transport routes and fares</h1>
      </header>

      <nav className="tr-sections" aria-label="Transport sections">
        {sections.map(([key, label]) => (
          <button
            key={key}
            aria-pressed={page === key}
            onClick={() => {
              setPage(key);
              setNotice("");
            }}
          >
            {label}
          </button>
        ))}
      </nav>

      {notice && <p role="status">{notice}</p>}

      {page === "locations" ? (
        <LoadState lists={[stops]} onSignIn={signIn}>
          <section className="tr-panel">
            <h2>Transport locations</h2>

            <LocationDirectory
              locations={stops.rows}
              token={token}
              onSignIn={signIn}
            />
          </section>
        </LoadState>
      ) : (
        <LoadState lists={[stops, places, modes]} onSignIn={signIn}>
          <section className="tr-panel tr-route-panel">
            <div className="tr-heading">
              <h2>Choose a route</h2>

              <button className="tr-link" onClick={clearRoute}>
                Clear route
              </button>
            </div>

            <div className="tr-fields">
              <EndpointSelect
                name="Origin"
                value={route.origin}
                exclude={endpointKey(route.destination)}
                stops={stops.rows}
                places={places.rows}
                onChange={(key) => changeEnd("origin", key)}
              />

              <EndpointSelect
                name="Destination"
                value={route.destination}
                exclude={endpointKey(route.origin)}
                stops={stops.rows}
                places={places.rows}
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
                    {page === "submit"
                      ? "Choose a mode"
                      : "All compatible modes"}
                  </option>

                  {options.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {route.origin && (
              <EndpointDescription
                endpoint={route.origin}
                side="origin"
              />
            )}

            {route.destination && (
              <EndpointDescription
                endpoint={route.destination}
                side="destination"
              />
            )}

            {complete && !options.length && (
              <p>No active modes serve this route.</p>
            )}

            {complete && (
              <p className="tr-selection-note">
                You can change either endpoint using the map below.
              </p>
            )}
          </section>

          {(page === "approved" || page === "submit") && (
            <section className="tr-panel">
              <h2>
                {page === "submit" ? "Select route locations" : "Route map"}
              </h2>

              <p>
                Select existing database markers, search for a location,
                or click anywhere on the map to choose a new endpoint.
              </p>

              <TransportMap
                locations={stops.rows}
                places={places.rows}
                onSelectEndpoint={selectMarker}
                onSelectExternalEndpoint={selectExternalEndpoint}
                onOpenPlace={onOpenPlace}
                routeEndpoints={routeEndpoints}
              />
            </section>
          )}

          {page === "approved" && (
            <>
              {complete && databaseRoute ? (
                <LoadState lists={[summary]}>
                  <section className="tr-panel">
                    <h3>Fare summary</h3>

                    {summary.data?.transport_options?.length ? (
                      <ul>
                        {summary.data.transport_options.map((row) => (
                          <li key={row.transport_mode}>
                            {row.transport_mode}: average{" "}
                            {currency.format(row.average_fare)}
                            {" · "}
                            {currency.format(row.minimum_fare)}
                            {" – "}
                            {currency.format(row.maximum_fare)}
                            {" ("}
                            {row.submission_count}
                            {")"}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p>No approved fares for this route yet.</p>
                    )}
                  </section>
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

              <Contributions
                list={list}
                token={token}
                onSignIn={signIn}
                community={false}
                refresh={refresh}
              />
            </>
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
