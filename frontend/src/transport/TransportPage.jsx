import { useState } from "react";
import Login from "../login.jsx";
import { apiRequest } from "../services/api.js";
import { useApiData } from "../services/useApiData.js";
import { LoadState, LocationDirectory, RequestError } from "./TransportShared.jsx";
import TransportMap from "./TransportMap.jsx";
import "./Transport.css";

const sections = [["approved", "Find fares"], ["community", "Community submissions"],
  ["submit", "Submit a route"], ["locations", "Locations"]];
const blankRoute = { origin: "", destination: "", mode: "" };
const currency = new Intl.NumberFormat("en-BD", { style: "currency", currency: "BDT" });

function routeFields(route) {
  const fields = {};
  for (const side of ["origin", "destination"]) {
    if (!route[side]) continue;
    const [type, id] = route[side].split(":");
    fields[type === "place" ? side + "_place" : side] = Number(id);
  }
  if (route.mode) fields.transport_mode = Number(route.mode);
  return fields;
}

function EndpointSelect({ name, value, exclude, stops, places, onChange }) {
  return <label className="tr-field">{name}
    <select value={value} onChange={(event) => onChange(event.target.value)}>
      <option value="">Choose {name.toLowerCase()}</option>
      {[[ "location", "Transport locations", stops ], [ "place", "Places", places ]].map(([type, group, rows]) =>
        <optgroup key={type} label={group}>{rows.map((row) => {
          const key = type + ":" + row.id;
          return <option value={key} disabled={exclude === key} key={key}>{row.name} · {row.area}</option>;
        })}</optgroup>)}
    </select>
  </label>;
}

function Contributions({ list, token, onSignIn, community, refresh }) {
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);

  async function vote(row) {
    setBusy(row.id); setError(null);
    try {
      await apiRequest("/transport/fares/" + row.id + "/votes/", { method: row.has_voted ? "DELETE" : "POST", token });
      refresh();
    } catch (failure) { setError(failure); }
    finally { setBusy(null); }
  }

  return <section className="tr-panel" aria-label={community ? "Community submissions" : "Approved fares"}>
    <div className="tr-heading"><h2>{community ? "Community submissions" : "Approved fares"}</h2>
      <button className="tr-link" onClick={refresh}>Refresh</button></div>
    <RequestError error={error} onSignIn={onSignIn} />
    <LoadState lists={[list]} onSignIn={onSignIn}>
      {list.rows.length === 0 && <p className="tr-empty">No matching route submissions.</p>}
      <ul className="tr-fares">{list.rows.map((row) => <li key={row.id}>
        <div className="tr-trip">
          <p className="tr-meta">{row.mode_name} · {row.status} · {new Date(row.submitted_at).toLocaleDateString()}</p>
          <p className="tr-route">{row.origin_endpoint.name} ({row.origin_endpoint.type}) → {row.destination_endpoint.name} ({row.destination_endpoint.type})</p>
          {row.route_notes && <p>{row.route_notes}</p>}
          {community && <div className="report-controls"><span>{row.vote_count} {row.vote_count === 1 ? "vote" : "votes"}</span>
            {token ? row.can_vote
              ? <button className="tr-link" disabled={busy !== null} onClick={() => vote(row)}>{row.has_voted ? "Remove vote" : "Upvote"}</button>
              : <span>Your submission</span>
              : <button className="tr-link" onClick={onSignIn}>Sign in to upvote</button>}
          </div>}
        </div>
        <strong className="tr-price">{Number(row.fare) === 0 ? "Free" : currency.format(row.fare)}</strong>
      </li>)}</ul>
    </LoadState>
  </section>;
}

function SubmitRoute({ token, route, mode, onSaved, onSignIn }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  async function submit(event) {
    event.preventDefault();
    if (!mode || !route.origin || !route.destination || busy) return;
    const fields = new FormData(event.currentTarget);
    setError(null); setBusy(true);
    try {
      const row = await apiRequest("/transport/fares/", { method: "POST", token, body: {
        ...routeFields(route), route_notes: fields.get("notes"), fare: mode.free ? "0.00" : fields.get("fare"),
      } });
      onSaved(row);
    } catch (failure) { setError(failure); }
    finally { setBusy(false); }
  }
  if (!token) return <button className="tr-primary" onClick={onSignIn}>Sign in to submit a route</button>;
  return <form className="tr-panel tr-submission" onSubmit={submit}>
    <h2>Share your route</h2>
    {mode?.free ? <p>Walking fare: free</p> : <label className="tr-field">Fare paid (BDT)
      <input name="fare" type="number" step=".01" min=".01" max="99999999.99" required /></label>}
    <label className="tr-field">Route notes (optional)
      <textarea name="notes" rows={2} maxLength={500} placeholder="Boarding point, landmarks or directions" /></label>
    <button type="submit" className="tr-primary" disabled={busy || !mode}>{busy ? "Submitting…" : "Submit route"}</button>
    <RequestError error={error} onSignIn={onSignIn} />
  </form>;
}

export default function TransportPage({ token, onSignedIn, onRegister, onBack, onOpenPlace }) {
  const [page, setPage] = useState("approved");
  const [route, setRoute] = useState(blankRoute);
  const [login, setLogin] = useState(false);
  const [notice, setNotice] = useState("");
  const stops = useApiData("/transport/locations/");
  const places = useApiData("/places/");
  const modes = useApiData("/transport/modes/");
  const complete = Boolean(route.origin && route.destination);
  const pair = route.origin.split(":")[0] + "-" + route.destination.split(":")[0];
  const options = complete ? modes.rows.filter((mode) => mode.endpoint_pairs.includes(pair)) : [];
  const mode = options.find((option) => String(option.id) === route.mode);
  const fields = routeFields({ ...route, mode: mode ? route.mode : "" });
  const query = new URLSearchParams(fields).toString();
  const listing = page === "community" ? "/transport/fares/community/" : "/transport/fares/";
  const list = useApiData(["community", "approved"].includes(page) ? listing + "?" + query : null, token);
  const summary = useApiData(page === "approved" && complete ? "/transport/fares/summary/?" + query : null);
  const signIn = () => setLogin(true);

  function changeEnd(side, key) {
    setRoute((old) => ({ ...old, [side]: key, mode: "" }));
  }
  function selectMarker(type, id) {
    const key = type + ":" + id;
    if (!route.origin || route.destination) setRoute({ origin: key, destination: "", mode: "" });
    else if (key !== route.origin) changeEnd("destination", key);
  }
  function refresh() { list.reload(); summary.reload(); }

  if (login) return <section className="tr-login">
    <button className="tr-back" onClick={() => setLogin(false)}>← Back to transport</button>
    <Login initialUsername={localStorage.getItem("username") || ""} onSwitchToRegister={onRegister}
      onLoginSuccess={(data) => { setLogin(false); onSignedIn(data); }} />
  </section>;

  return <section className="tr-page" aria-label="Transport">
    <button className="tr-back" onClick={onBack}>← Back to places</button>
    <header className="tr-header"><h1>Transport routes and fares</h1></header>
    <nav className="tr-sections" aria-label="Transport sections">{sections.map(([key, label]) =>
      <button key={key} aria-pressed={page === key} onClick={() => { setPage(key); setNotice(""); }}>{label}</button>)}</nav>
    {notice && <p role="status">{notice}</p>}
    {page === "locations" ? <LoadState lists={[stops]} onSignIn={signIn}>
      <section className="tr-panel"><h2>Transport locations</h2>
        <LocationDirectory locations={stops.rows} token={token} onSignIn={signIn} /></section>
    </LoadState> : <LoadState lists={[stops, places, modes]} onSignIn={signIn}>
      <section className="tr-panel tr-route-panel"><div className="tr-heading"><h2>Choose a route</h2>
        <button className="tr-link" onClick={() => setRoute(blankRoute)}>Clear route</button></div>
        <div className="tr-fields">
          <EndpointSelect name="Origin" value={route.origin} exclude={route.destination} stops={stops.rows} places={places.rows}
            onChange={(key) => changeEnd("origin", key)} />
          <EndpointSelect name="Destination" value={route.destination} exclude={route.origin} stops={stops.rows} places={places.rows}
            onChange={(key) => changeEnd("destination", key)} />
          <label className="tr-field">Transport mode
            <select disabled={!complete} value={mode ? route.mode : ""} onChange={(e) => setRoute({ ...route, mode: e.target.value })}>
              <option value="">{page === "submit" ? "Choose a mode" : "All compatible modes"}</option>
              {options.map((opt) => <option key={opt.id} value={opt.id}>{opt.name}</option>)}
            </select></label>
        </div>
        {complete && !options.length && <p>No active modes serve this route.</p>}
      </section>
      {page === "approved" && <section className="tr-panel"><h2>Route map</h2>
        <p>Select an origin marker, then a destination marker. Places without coordinates remain available in the lists.</p>
        <TransportMap locations={stops.rows} places={places.rows} onSelectEndpoint={selectMarker} onOpenPlace={onOpenPlace} />
        {complete && <LoadState lists={[summary]}><h3>Fare summary</h3>
          {summary.data?.transport_options?.length ? <ul>{summary.data.transport_options.map((row) =>
            <li key={row.transport_mode}>{row.transport_mode}: average {currency.format(row.average_fare)}
              {" · "}{currency.format(row.minimum_fare)} – {currency.format(row.maximum_fare)} ({row.submission_count})</li>)}</ul>
            : <p>No approved fares for this route yet.</p>}
        </LoadState>}
      </section>}
      {page === "submit" ? <SubmitRoute token={token} route={route} mode={mode} onSignIn={signIn}
        onSaved={(row) => { setPage("community"); list.reload(); setNotice("Route #" + row.id + " submitted for approval."); }} />
        : <Contributions list={list} token={token} onSignIn={signIn} community={page === "community"} refresh={refresh} />}
    </LoadState>}
  </section>;
}
