import { API_BASE } from "./services/api.js";

import { Children, useEffect, useState } from "react";
import "./AdminPanel.css";
import AdminReports from "./reporting/AdminReports.jsx";
import Icon from "./Icon.jsx";
import kotolagbeMark from "./assets/kotolagbe-mark.png";

const API = `${API_BASE}/admin`;
const TOKEN_KEY = "access";

const TAB_GROUPS = [
  { label: "Workspace", items: [["dashboard", "Overview", "grid"], ["queue", "Review queue", "book"]] },
  { label: "Directory", items: [
    ["places", "Places", "pin"],
    ["locations", "Locations", "flag"],
    ["transport-modes", "Transport modes", "route"],
    ["items", "Place items", "book"],
  ] },
  { label: "Moderation", items: [
    ["fares", "Fare moderation", "tag"],
    ["item-prices", "Item prices", "tag"],
    ["visits", "Visit submissions", "compass"],
    ["reviews", "Reviews", "chat"],
    ["photos", "Photos", "photo"],
    ["reports", "Content reports", "flag"],
  ] },
  { label: "People & system", items: [
    ["users", "Members", "user"],
    ["activity", "Activity log", "sort"],
  ] },
];

const TABS = TAB_GROUPS.flatMap(group => group.items);

function adminLink(key) {
  return key === "dashboard" ? "#/admin" : "#/admin/" + key;
}

const DASHBOARD_CARDS = [
  {
    key: "places",
    title: "Places",
    description: "Create, update and maintain directory listings.",
    icon: "pin",
    getCount: (summary) => summary?.places,
    countLabel: "listings",
  },
  {
    key: "users",
    title: "Users",
    description: "Manage member accounts and profile details.",
    icon: "user",
    getCount: (summary) => summary?.users,
    countLabel: "accounts",
  },
  {
    key: "locations",
    title: "Locations",
    description: "Maintain areas and mapped locations.",
    icon: "flag",
    getCount: (summary) => summary?.pending_locations,
    countLabel: "pending",
  },
  {
    key: "transport-modes",
    title: "Transport modes",
    description: "Manage the transport options used in route planning.",
    icon: "route",
  },
  {
    key: "fares",
    title: "Fare moderation",
    description: "Review community-submitted transport fares.",
    icon: "tag",
    getCount: (summary) => summary?.pending_fares,
    countLabel: "pending",
  },
  {
    key: "items",
    title: "Place items",
    description: "Manage products and services listed at places.",
    icon: "book",
    getCount: (summary) => summary?.pending_items,
    countLabel: "pending",
  },
  {
    key: "item-prices",
    title: "Item prices",
    description: "Review price updates submitted by the community.",
    icon: "tag",
    getCount: (summary) => summary?.pending_item_prices,
    countLabel: "pending",
  },
  {
    key: "visits",
    title: "Visit submissions",
    description: "Review community visits and place updates.",
    icon: "compass",
    getCount: (summary) => summary?.pending_visit_submissions ?? summary?.pending_visits,
    countLabel: "pending",
  },
  {
    key: "reviews",
    title: "Reviews",
    description: "Moderate ratings and feedback from users.",
    icon: "chat",
    getCount: (summary) => summary?.pending_reviews,
    countLabel: "pending",
  },
  {
    key: "photos",
    title: "Photos",
    description: "Review images submitted for place listings.",
    icon: "photo",
    getCount: (summary) => summary?.pending_photos,
    countLabel: "pending",
  },
  {
    key: "reports",
    title: "Content reports",
    description: "Investigate content and safety reports from users.",
    icon: "flag",
  },
  {
    key: "activity",
    title: "Activity log",
    description: "Review recent actions across the admin workspace.",
    icon: "sort",
  },
];

const STATUS_TABS = new Set([
  "places",
  "locations",
  "fares",
  "items",
  "item-prices",
  "visits",
  "reviews",
  "photos",
]);

const PLACE_FIELDS = [
  ["name", "Name", "text"],
  ["category", "Category", "text"],
  ["area", "Area", "text"],
  ["address", "Address", "text"],
  ["average_price", "Average price", "number"],
  ["description", "Description", "textarea"],
];

const LOCATION_FIELDS = [
  ["name", "Location name", "text"],
  ["area", "Area", "text"],
  ["description", "Description", "textarea"],
  ["latitude", "Latitude", "number"],
  ["longitude", "Longitude", "number"],
];

const MODE_FIELDS = [["name", "Transport mode name", "text"]];

const USER_FIELDS = [
  ["username", "Username"],
  ["email", "Email"],
  ["full_name", "Full name"],
  ["location", "Location"],
  ["bio", "Bio"],
];

const GENDERS = [
  ["male", "Male"],
  ["female", "Female"],
  ["non_binary", "Non-binary"],
  ["other", "Other"],
  ["prefer_not_to_say", "Prefer not to say"],
];

function authHeaders() {
  const token = localStorage.getItem(TOKEN_KEY);
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function request(path, options = {}) {
  const response = await fetch(`${API}${path}`, {
    ...options,
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      ...authHeaders(),
      ...options.headers,
    },
  });

  if (response.status === 401) {
    throw new Error("AUTH");
  }

  if (response.status === 403) {
    throw new Error("FORBIDDEN");
  }

  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    const first = Object.values(body)
      .flat()
      .find((value) => typeof value === "string");

    throw new Error(
      body.detail || first || `Request failed (HTTP ${response.status}).`
    );
  }

  return response.status === 204 ? null : response.json();
}

function formatDate(value) {
  if (!value) return "—";

  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleString();
}

function StatusBadge({ status }) {
  return (
    <span className={`badge ${status || "pending"}`}>
      {status || "pending"}
    </span>
  );
}

function RecordCard({ id, url, headings, detail, title, children }) {
  const cells = Children.toArray(children);
  const actions = cells.find(cell => cell.props.className === "actions")?.props.children;
  const fields = cells.flatMap((cell, index) => cell.props.className === "actions"
    ? []
    : [{ label: headings[index], content: cell.props.children }]);
  const photo = fields.find(field => field.label === "Photo");
  const status = fields.find(field => field.label === "Status");
  const facts = fields.filter(field => field !== photo && (detail || field !== status));

  if (!detail) {
    return <article className="control-record">
      {photo && <div className="control-thumbnail">{photo.content}</div>}
      <div className="control-record-copy">
        <a className="control-record-title" href={url}>{title || "Record #" + id}</a>
        <dl>{facts.slice(0, 3).map(({ label, content }) =>
          <div key={label}><dt>{label}</dt><dd>{content}</dd></div>
        )}</dl>
      </div>
      <div className="control-record-end">
        {status?.content}
        <a className="control-button" href={url}>Open record <Icon name="arrow" /></a>
      </div>
    </article>;
  }

  return <div className="control-detail">
    <article className="control-detail-main">
      {photo && <div className="control-photo">{photo.content}</div>}
      <h3>Record details</h3>
      <dl>{facts.map(({ label, content }) =>
        <div key={label}><dt>{label}</dt><dd>{content}</dd></div>
      )}</dl>
    </article>
    {actions && <aside className="control-record-actions">
      <h3>Record actions</h3>
      <div className="actions">{actions}</div>
    </aside>}
  </div>;
}

function AdminPanel({ path }) {
  const [section, query] = path.slice(2).split("?");
  const [, requested, recordId] = section.split("/");
  const tab = TABS.some(([key]) => key === requested) ? requested : "dashboard";
  const overview = tab === "dashboard" || tab === "queue";
  const listParams = new URLSearchParams(query);
  const [search, setSearch] = useState(listParams.get("search") || "");
  const [statusFilter, setStatusFilter] = useState(listParams.get("status") || "");
  const [items, setItems] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [needsLogin, setNeedsLogin] = useState(false);
  const [tokenInput, setTokenInput] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [draft, setDraft] = useState(null);
  const [userDraft, setUserDraft] = useState(null);
  const [formError, setFormError] = useState("");
  const [pendingReject, setPendingReject] = useState(null);
  const [rejectionReason, setRejectionReason] = useState("");
  const [decision, setDecision] = useState(null);
  const [savingDecision, setSavingDecision] = useState(false);
  const editorOpen = Boolean(draft || userDraft || pendingReject || decision);
  const selected = recordId ? items.find(row => String(row.id) === recordId) : null;
  const visibleItems = recordId ? (selected ? [selected] : []) : items;
  const activeFilters = new URLSearchParams();
  if (search.trim()) activeFilters.set("search", search.trim());
  if (statusFilter) activeFilters.set("status", statusFilter);
  const filterSuffix = activeFilters.size ? "?" + activeFilters : "";
  const listUrl = adminLink(tab) + filterSuffix;
  const recordUrl = id => adminLink(tab) + "/" + id + filterSuffix;
  const recordTitle = row => row?.name || row?.place_name || row?.username || row?.origin_name || row?.action
    || (recordId ? "Record #" + recordId : "");

  const reload = () => setReloadKey((key) => key + 1);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [recordId, editorOpen]);

  useEffect(() => {
    if (tab === "reports") return;
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError("");

      const params = new URLSearchParams();

      if (search.trim()) {
        params.set("search", search.trim());
      }

      if (STATUS_TABS.has(tab) && statusFilter) {
        params.set("status", statusFilter);
      }

      const query = params.toString();

      try {
        if (overview) {
          const summary = await request("/stats/");
          if (cancelled) return;
          setItems([]);
          setStats(summary);
          setNeedsLogin(false);
          return;
        }

        const [list, summary] = await Promise.all([
          request(`/${tab}/${query ? `?${query}` : ""}`),
          request("/stats/"),
        ]);

        if (cancelled) return;

        setItems(
          Array.isArray(list) ? list : list?.results || []
        );

        setStats(summary);
        setNeedsLogin(false);
      } catch (err) {
        if (cancelled) return;

        if (err.message === "AUTH") {
          setNeedsLogin(true);
        } else if (err.message === "FORBIDDEN") {
          setError(
            "Your current account is not authorized to access this administration data."
          );
        } else {
          setError(
            err.message || "Could not load administration data."
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    const timeout = setTimeout(load, 180);

    return () => {
      cancelled = true;
      clearTimeout(timeout);
    };
  }, [tab, overview, search, statusFilter, reloadKey]);

  async function act(path, options = {}, confirmText = "") {
    if (/\/(approve|reject)\/$/.test(path) && recordId && !decision && !pendingReject) {
      setDecision({ path, options, label: path.endsWith("/approve/") ? "Approve" : "Reject" });
      return false;
    }

    if (confirmText && !window.confirm(confirmText)) {
      return false;
    }

    setError("");

    try {
      await request(path, options);
      reload();
      return true;
    } catch (err) {
      if (err.message === "AUTH") {
        setError(
          "Your access token was rejected. Sign in again, then retry."
        );
      } else if (err.message === "FORBIDDEN") {
        setError(
          "The server denied this action (403). Your current token may belong to a non-admin account, or the backend permission check is rejecting this request."
        );
      } else {
        setError(err.message || "The action could not be completed.");
      }

      return false;
    }
  }

  function askReject(resource, id, label) {
    setPendingReject({
      path: `/${resource}/${id}/reject/`,
      label,
    });

    setRejectionReason("");
    setFormError("");
  }

  async function confirmReject(event) {
    event.preventDefault();

    if (!rejectionReason.trim()) {
      setFormError(
        "Enter a reason for rejecting this submission."
      );
      return;
    }

    const saved = await act(pendingReject.path, {
      method: "POST",
      body: JSON.stringify({
        reason: rejectionReason.trim(),
      }),
    });

    if (saved) {
      setPendingReject(null);
      setRejectionReason("");
      setFormError("");
    }
  }

  async function saveRecord(event) {
    event.preventDefault();
    setFormError("");

    const endpoint =
      tab === "locations" ? "locations" : "transport-modes";

    const fields =
      tab === "locations" ? LOCATION_FIELDS : MODE_FIELDS;

    const body = {};

    fields.forEach(([key, , type]) => {
      let value = draft[key] ?? "";

      if (type === "number") {
        value = value === "" ? null : Number(value);
      }

      body[key] = value;
    });

    const editing = Boolean(draft.id);

    const path = `/${endpoint}/${editing ? `${draft.id}/` : ""}`;

    try {
      await request(path, {
        method: editing ? "PATCH" : "POST",
        body: JSON.stringify(body),
      });

      setDraft(null);
      reload();
    } catch (err) {
      setFormError(
        err.message === "AUTH"
          ? "Your access token was rejected. Sign in again."
          : err.message === "FORBIDDEN"
            ? "The server denied this action. Check your administrator permissions."
            : err.message
      );
    }
  }

  async function savePlace(event) {
    event.preventDefault();
    setFormError("");

    const body = {};

    PLACE_FIELDS.forEach(([key]) => {
      if (draft[key] !== undefined) {
        body[key] =
          draft[key] === "" && key === "average_price"
            ? null
            : draft[key];
      }
    });

    const editing = Boolean(draft.id);

    try {
      await request(
        `/places/${editing ? `${draft.id}/` : ""}`,
        {
          method: editing ? "PATCH" : "POST",
          body: JSON.stringify(body),
        }
      );

      setDraft(null);
      reload();
    } catch (err) {
      setFormError(
        err.message === "AUTH"
          ? "Your access token was rejected. Sign in again."
          : err.message === "FORBIDDEN"
            ? "The server denied this action. Check your administrator permissions."
            : err.message
      );
    }
  }

  async function saveUser(event) {
    event.preventDefault();
    setFormError("");

    const body = {};

    [...USER_FIELDS.map(([key]) => key), "gender"].forEach(
      (key) => {
        body[key] = userDraft[key] ?? "";
      }
    );

    try {
      await request(`/users/${userDraft.id}/`, {
        method: "PATCH",
        body: JSON.stringify(body),
      });

      setUserDraft(null);
      reload();
    } catch (err) {
      setFormError(
        err.message === "AUTH"
          ? "Your access token was rejected. Sign in again."
          : err.message === "FORBIDDEN"
            ? "The server denied this action. Check your administrator permissions."
            : err.message
      );
    }
  }

  function saveToken() {
    localStorage.setItem(TOKEN_KEY, tokenInput.trim());
    setTokenInput("");
    reload();
  }

  function exportSummary() {
    const rows = [["Section", "Measure", "Count"]];
    for (const card of DASHBOARD_CARDS) {
      const count = card.getCount?.(stats);
      if (count != null && Number.isFinite(Number(count))) rows.push([card.title, card.countLabel, Number(count)]);
    }
    const csv = rows.map((row) => row.join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "kotolagbe-admin-summary.csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const queues = DASHBOARD_CARDS.filter(card => card.countLabel === "pending");
  const counts = queues.map(card => card.getCount(stats));
  const total = counts.every(count => count != null && Number.isFinite(Number(count)))
    ? counts.reduce((sum, count) => sum + Number(count), 0)
    : null;

  const moderation = stats?.moderation_enabled;

  const editableTab =
    tab === "locations" || tab === "transport-modes";

  const canAdd = editableTab || tab === "places";

  const draftFields =
    tab === "locations"
      ? LOCATION_FIELDS
      : tab === "transport-modes"
        ? MODE_FIELDS
        : PLACE_FIELDS;

  const title =
    TABS.find(([key]) => key === tab)?.[1] || "Administration";

  function startNewRecord() {
    setFormError("");

    if (tab === "locations") {
      setDraft({
        name: "",
        area: "",
        description: "",
        latitude: "",
        longitude: "",
      });
    } else if (tab === "transport-modes") {
      setDraft({ name: "" });
    } else {
      setDraft({
        name: "",
        category: "",
        area: "",
        address: "",
        average_price: "",
        description: "",
      });
    }
  }

  return (
    <section className="admin">
      <header className="admin-header">
        <div className="admin-header-brand">
          <span className="admin-logo" aria-hidden="true"><img src={kotolagbeMark} alt="" /></span>
          <div className="admin-header-copy">
            <h1>Admin control centre</h1>
            <p className="admin-header-description">
              Manage the directory, community submissions and platform activity.
            </p>
          </div>
        </div>

        <div className="admin-header-actions">
          <span className={`admin-access-state ${needsLogin ? "is-locked" : ""}`}>
            <span /> {needsLogin ? "Access required" : "Staff access"}
          </span>
          <a className="back-link" href="/">
            Public site <Icon name="arrow" />
          </a>
        </div>
      </header>

      {needsLogin && (
        <section className="login-box">
          <div className="login-icon"><Icon name="staff" /></div>
          <div className="login-copy">
            <h2>Administrator access required</h2>
            <p>Sign in with a staff account, or enter an access token for testing.</p>
          </div>
          <div className="login-row">
            <input
              type="password"
              placeholder="Paste access token"
              aria-label="Access token"
              value={tokenInput}
              onChange={(event) => setTokenInput(event.target.value)}
            />
            <button type="button" className="primary" onClick={saveToken}>
              Continue
            </button>
          </div>
        </section>
      )}

      {!needsLogin && (
        <>
          <div className="admin-board-layout">
            <div className="admin-main control-home">
              {tab !== "dashboard" && <nav className="control-path" aria-label="Breadcrumb">
                <a href="#/admin">Dashboard</a> / {recordId ? <><a href={listUrl}>{title}</a> / <strong>Record #{recordId}</strong></> : <strong>{title}</strong>}
              </nav>}
              {tab === "reports" ? (
                <AdminReports token={localStorage.getItem(TOKEN_KEY)} recordId={recordId} />
              ) : overview ? (
                <section className="control-overview">
                  <div className="admin-dashboard-heading">
                    <h2>{tab === "dashboard" ? "Dashboard" : title}</h2>
                    <button className="admin-export" type="button" disabled={!stats || loading || Boolean(error)} onClick={exportSummary}>
                      Export report
                    </button>
                  </div>
                  {loading && <p role="status">Loading workspace overview…</p>}
                  {error && <p className="message error" role="alert">{error}</p>}
                  {tab === "queue" ? (
                    <div className="control-queue">
                      {queues.map(card => (
                        <a key={card.key} href={adminLink(card.key) + "?status=pending"}>
                          <Icon name={card.icon} />
                          <span>{card.title}<small>{card.description}</small></span>
                          <strong>{card.getCount(stats) ?? "—"}</strong>
                          <Icon name="arrow" />
                        </a>
                      ))}
                      <a href={adminLink("reports")}><Icon name="flag" />Content reports<Icon name="arrow" /></a>
                    </div>
                  ) : (
                    <>
                      <div className="control-summary">
                        <div className="control-banner">
                          <b>Review queue</b>
                          <h3>{total ?? "—"} awaiting review</h3>
                          <p>Pending submissions across {queues.length} queues</p>
                          <a href="#/admin/queue">Open review queue</a>
                        </div>
                        <div className="control-counts">
                          <h3>Directory at a glance</h3>
                          {[
                            ["places", "Places", stats?.places],
                            ["locations", "Pending locations", stats?.pending_locations],
                            ["users", "Members", stats?.users],
                          ].map(([key, label, count]) => (
                            <a key={key} href={adminLink(key) + (key === "locations" ? "?status=pending" : "")}>
                              {label}<strong>{count ?? "—"}</strong>
                            </a>
                          ))}
                        </div>
                      </div>
                      {TAB_GROUPS.slice(1).map(group => (
                        <section className="control-group" key={group.label}>
                          <h3>{group.label}</h3>
                          <div className="control-grid">
                            {group.items.map(([key, label, icon]) => (
                              <a key={key} href={adminLink(key)}>
                                <Icon name={icon} />
                                <strong>{label}</strong>
                                <span>{DASHBOARD_CARDS.find(card => card.key === key).description}</span>
                              </a>
                            ))}
                          </div>
                        </section>
                      ))}
                    </>
                  )}
                </section>
              ) : <>
          <div hidden={editorOpen} className="control-list-page">
          <div className="admin-section-heading">
            <div>
              {recordId && <a className="control-back" href={listUrl}>← Back to {title.toLowerCase()}</a>}
              <h2>{recordId ? recordTitle(selected) : title}</h2>
              {!recordId && <p className="admin-section-description">
                {DASHBOARD_CARDS.find(card => card.key === tab)?.description}
              </p>}
            </div>

            <div hidden={Boolean(recordId)} className="admin-heading-actions">
              <span className="admin-record-count">{items.length} records</span>
              {canAdd && (
                <button
                  type="button"
                  className="primary"
                  onClick={startNewRecord}
                >
                  <span>+</span> Add{" "}
                  {tab === "locations"
                    ? "location"
                    : tab === "transport-modes"
                      ? "transport mode"
                      : "place"}
                </button>
              )}
            </div>
          </div>

          <div hidden={Boolean(recordId)} className="admin-filters">
            {tab !== "activity" && (
              <label className="admin-search-field">
                <Icon name="search" />
                <input
                  type="search"
                  placeholder={`Search ${title.toLowerCase()}...`}
                  aria-label={`Search ${title}`}
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
              </label>
            )}

            {STATUS_TABS.has(tab) &&
              (tab !== "places" || moderation) && (
                <label className="admin-status-field">
                  <Icon name="filter" />
                  <select
                    aria-label="Filter by status"
                    value={statusFilter}
                    onChange={(event) => setStatusFilter(event.target.value)}
                  >
                    <option value="">All statuses</option>
                    <option value="pending">Pending</option>
                    <option value="approved">Approved</option>
                    <option value="rejected">Rejected</option>
                  </select>
                  <Icon name="chevron" />
                </label>
              )}
          </div>

          {loading && <p className="message">Loading...</p>}

          {error && (
            <p className="message error">{error}</p>
          )}

          {!loading && !error && visibleItems.length === 0 && (
            <p className="control-empty">{recordId ? "This record is no longer in the current list." : "No records match this view."}</p>
          )}

          {!loading && visibleItems.length > 0 && (
            <div className="control-records">
                {tab === "places" && (
                  <>
                    {visibleItems.map((place) => (
                        <RecordCard key={place.id} id={place.id} title={recordTitle(place)}
                          url={recordUrl(place.id)}
                          detail={Boolean(recordId)} headings={["Name", "Category", "Area", ...(moderation ? ["Status"] : []), "Actions"]}>

                          <div>{place.name}</div>
                          <div>{place.category}</div>
                          <div>{place.area}</div>

                          {moderation && (
                            <div>
                              <StatusBadge status={place.status} />
                            </div>
                          )}

                          <div className="actions">
                            {moderation &&
                              place.status !== "approved" && (
                                <button
                                  type="button" className="primary"
                                  onClick={() =>
                                    act(
                                      `/places/${place.id}/approve/`,
                                      { method: "POST" }
                                    )
                                  }
                                >
                                  Approve
                                </button>
                              )}

                            {moderation &&
                              place.status !== "rejected" && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    act(
                                      `/places/${place.id}/reject/`,
                                      { method: "POST" }
                                    )
                                  }
                                >
                                  Reject
                                </button>
                              )}

                            <button
                              type="button" className="primary"
                              onClick={() => {
                                setFormError("");
                                setDraft({ ...place });
                              }}
                            >
                              Edit
                            </button>

                            <button
                              type="button"
                              className="danger"
                              onClick={() =>
                                act(
                                  `/places/${place.id}/`,
                                  { method: "DELETE" },
                                  `Delete "${place.name}"?`
                                )
                              }
                            >
                              Delete
                            </button>
                          </div>
                        </RecordCard>
                      ))}
                  </>
                )}

                {tab === "users" && (
                  <>
                    {visibleItems.map((user) => (
                        <RecordCard key={user.id} id={user.id} title={recordTitle(user)}
                          url={recordUrl(user.id)}
                          detail={Boolean(recordId)} headings={["Username", "Full name", "Email", "Location", "Role", "Status", "Actions"]}>

                          <div>{user.username}</div>
                          <div>{user.full_name}</div>
                          <div>{user.email}</div>
                          <div>{user.location}</div>
                          <div>
                            {user.is_staff ? "Admin" : "Member"}
                          </div>
                          <div>
                            <span
                              className={`badge ${
                                user.is_active
                                  ? "approved"
                                  : "rejected"
                              }`}
                            >
                              {user.is_active ? "Active" : "Blocked"}
                            </span>
                          </div>

                          <div className="actions">
                            {!user.is_staff && (
                              <button
                                type="button" className="primary"
                                onClick={() => {
                                  setFormError("");
                                  setUserDraft({ ...user });
                                }}
                              >
                                Edit
                              </button>
                            )}

                            {!user.is_staff &&
                              (user.is_active ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    act(
                                      `/users/${user.id}/block/`,
                                      { method: "POST" },
                                      `Block ${user.username}?`
                                    )
                                  }
                                >
                                  Block
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    act(
                                      `/users/${user.id}/unblock/`,
                                      { method: "POST" }
                                    )
                                  }
                                >
                                  Unblock
                                </button>
                              ))}

                            {!user.is_staff && (
                              <button
                                type="button"
                                className="danger"
                                onClick={() =>
                                  act(
                                    `/users/${user.id}/`,
                                    { method: "DELETE" },
                                    `Delete account ${user.username}? This cannot be undone.`
                                  )
                                }
                              >
                                Delete
                              </button>
                            )}
                          </div>
                        </RecordCard>
                      ))}
                  </>
                )}

                {tab === "locations" && (
                  <>
                    {visibleItems.map((location) => (
                        <RecordCard key={location.id} id={location.id} title={recordTitle(location)}
                          url={recordUrl(location.id)}
                          detail={Boolean(recordId)} headings={["Name", "Area", "Coordinates", "Contributor", "Submitted", "Status", "Actions"]}>

                          <div>{location.name}</div>
                          <div>{location.area}</div>
                          <div>
                            {location.latitude}, {location.longitude}
                          </div>
                          <div>
                            {location.contributor || "Admin / legacy"}
                          </div>
                          <div>{formatDate(location.submitted_at)}</div>
                          <div>
                            <StatusBadge status={location.status} />
                          </div>

                          <div className="actions">
                            {location.status !== "approved" && (
                              <button
                                type="button" className="primary"
                                onClick={() =>
                                  act(
                                    `/locations/${location.id}/approve/`,
                                    { method: "POST" }
                                  )
                                }
                              >
                                Approve
                              </button>
                            )}

                            {location.status !== "rejected" && (
                              <button
                                type="button"
                                onClick={() =>
                                  act(
                                    `/locations/${location.id}/reject/`,
                                    { method: "POST" }
                                  )
                                }
                              >
                                Reject
                              </button>
                            )}

                            <button
                              type="button" className="primary"
                              onClick={() => {
                                setFormError("");
                                setDraft({ ...location });
                              }}
                            >
                              Edit
                            </button>

                            <button
                              type="button"
                              className="danger"
                              onClick={() =>
                                act(
                                  `/locations/${location.id}/`,
                                  { method: "DELETE" },
                                  `Delete location "${location.name}"?`
                                )
                              }
                            >
                              Delete
                            </button>
                          </div>
                        </RecordCard>
                      ))}
                  </>
                )}

                {tab === "transport-modes" && (
                  <>
                    {visibleItems.map((mode) => (
                        <RecordCard key={mode.id} id={mode.id} title={recordTitle(mode)}
                          url={recordUrl(mode.id)}
                          detail={Boolean(recordId)} headings={["Mode", "Status", "Actions"]}>

                          <div>{mode.name}</div>
                          <div>
                            <StatusBadge
                              status={
                                mode.is_active ? "approved" : "rejected"
                              }
                            />
                          </div>

                          <div className="actions">
                            <button
                              type="button" className="primary"
                              onClick={() => {
                                setFormError("");
                                setDraft({ ...mode });
                              }}
                            >
                              Edit
                            </button>

                            {mode.is_active ? (
                              <button
                                type="button"
                                onClick={() =>
                                  act(
                                    `/transport-modes/${mode.id}/deactivate/`,
                                    { method: "POST" },
                                    `Deactivate ${mode.name}? It will no longer appear in public transport choices.`
                                  )
                                }
                              >
                                Deactivate
                              </button>
                            ) : (
                              <button
                                type="button" className="primary"
                                onClick={() =>
                                  act(
                                    `/transport-modes/${mode.id}/activate/`,
                                    { method: "POST" }
                                  )
                                }
                              >
                                Activate
                              </button>
                            )}

                            <button
                              type="button"
                              className="danger"
                              onClick={() =>
                                act(
                                  `/transport-modes/${mode.id}/`,
                                  { method: "DELETE" },
                                  `Delete ${mode.name}?`
                                )
                              }
                            >
                              Delete
                            </button>
                          </div>
                        </RecordCard>
                      ))}
                  </>
                )}

                {tab === "fares" && (
                  <>
                    {visibleItems.map((fare) => (
                        <RecordCard key={fare.id} id={fare.id} title={recordTitle(fare)}
                          url={recordUrl(fare.id)}
                          detail={Boolean(recordId)} headings={["Origin", "Destination", "Mode", "Fare (BDT)", "Contributor", "Submitted", "Status", "Actions"]}>

                          <div>
                            {fare.origin_name}
                            <small>{fare.origin_place ? "Place" : "Location"} · {fare.origin_area}</small>
                          </div>
                          <div>
                            {fare.destination_name}
                            <small>{fare.destination_place ? "Place" : "Location"} · {fare.destination_area}</small>
                          </div>
                          <div>{fare.transport_mode_name}{fare.route_notes && <small>{fare.route_notes}</small>}</div>
                          <div>{Number(fare.fare) === 0 ? "Free" : "৳" + fare.fare}</div>
                          <div>{fare.contributor}</div>
                          <div>{formatDate(fare.submitted_at)}</div>
                          <div>
                            <StatusBadge status={fare.status} />
                          </div>

                          <div className="actions">
                            {fare.status !== "approved" && (
                              <button
                                type="button" className="primary"
                                onClick={() =>
                                  act(
                                    `/fares/${fare.id}/approve/`,
                                    { method: "POST" }
                                  )
                                }
                              >
                                Approve
                              </button>
                            )}

                            {fare.status !== "rejected" && (
                              <button
                                type="button"
                                onClick={() =>
                                  act(
                                    `/fares/${fare.id}/reject/`,
                                    { method: "POST" },
                                    `Reject fare submission #${fare.id}?`
                                  )
                                }
                              >
                                Reject
                              </button>
                            )}
                          </div>
                        </RecordCard>
                      ))}
                  </>
                )}

                {tab === "items" && (
                  <>
                    {visibleItems.map((item) => (
                        <RecordCard key={item.id} id={item.id} title={recordTitle(item)}
                          url={recordUrl(item.id)}
                          detail={Boolean(recordId)} headings={["Place", "Item", "Category", "Contributor", "Submitted", "Status", "Rejection reason", "Actions"]}>

                          <div>{item.place_name}</div>
                          <div>
                            {item.name}
                            <small>{item.description}</small>
                          </div>
                          <div>{item.category}</div>
                          <div>{item.contributor}</div>
                          <div>{formatDate(item.created_at)}</div>
                          <div>
                            <StatusBadge status={item.status} />
                          </div>
                          <div>{item.rejection_reason || "—"}</div>

                          <div className="actions">
                            {item.status !== "approved" && (
                              <button
                                type="button" className="primary"
                                onClick={() =>
                                  act(
                                    `/items/${item.id}/approve/`,
                                    { method: "POST" }
                                  )
                                }
                              >
                                Approve
                              </button>
                            )}

                            {item.status !== "rejected" && (
                              <button
                                type="button"
                                onClick={() =>
                                  askReject("items", item.id, item.name)
                                }
                              >
                                Reject
                              </button>
                            )}
                          </div>
                        </RecordCard>
                      ))}
                  </>
                )}

                {tab === "item-prices" && (
                  <>
                    {visibleItems.map((price) => (
                        <RecordCard key={price.id} id={price.id} title={recordTitle(price)}
                          url={recordUrl(price.id)}
                          detail={Boolean(recordId)} headings={["Place", "Item", "Item status", "Price", "Contributor", "Submitted", "Status", "Rejection reason", "Actions"]}>

                          <div>{price.place_name}</div>
                          <div>{price.item_name}</div>
                          <div>
                            <StatusBadge status={price.item_status} />
                          </div>
                          <div>৳{price.price}</div>
                          <div>{price.contributor}</div>
                          <div>{formatDate(price.submitted_at)}</div>
                          <div>
                            <StatusBadge status={price.status} />
                          </div>
                          <div>{price.rejection_reason || "—"}</div>

                          <div className="actions">
                            {price.status !== "approved" && (
                              <button
                                type="button" className="primary"
                                disabled={price.item_status !== "approved"}
                                title={
                                  price.item_status !== "approved"
                                    ? "Approve the item first."
                                    : "Approve this price"
                                }
                                onClick={() =>
                                  act(
                                    `/item-prices/${price.id}/approve/`,
                                    { method: "POST" }
                                  )
                                }
                              >
                                Approve
                              </button>
                            )}

                            {price.status !== "rejected" && (
                              <button
                                type="button"
                                onClick={() =>
                                  askReject(
                                    "item-prices",
                                    price.id,
                                    `${price.item_name} price`
                                  )
                                }
                              >
                                Reject
                              </button>
                            )}
                          </div>
                        </RecordCard>
                      ))}
                  </>
                )}

                {tab === "visits" && (
                  <>
                    {visibleItems.map((visit) => (
                        <RecordCard key={visit.id} id={visit.id} title={recordTitle(visit)}
                          url={recordUrl(visit.id)}
                          detail={Boolean(recordId)} headings={["Place", "Contributor", "Visit items", "Total spend", "Submitted", "Status", "Rejection reason", "Actions"]}>

                          <div>{visit.place_name}</div>
                          <div>{visit.contributor}</div>

                          <div>
                            {Array.isArray(visit.items) &&
                            visit.items.length > 0 ? (
                              visit.items.map((line, index) => (
                                <div key={line.id || index}>
                                  <strong>
                                    {line.item_name || line.name}
                                  </strong>
                                  {" × "}
                                  {line.quantity}
                                  {" — ৳"}
                                  {line.line_total ??
                                    Number(line.quantity || 0) *
                                      Number(line.unit_price || 0)}
                                </div>
                              ))
                            ) : (
                              "No item details"
                            )}
                          </div>

                          <div>
                            <strong>৳{visit.total_spend}</strong>
                          </div>

                          <div>{formatDate(visit.created_at)}</div>

                          <div>
                            <StatusBadge status={visit.status} />
                          </div>

                          <div>
                            {visit.rejection_reason || "—"}
                          </div>

                          <div className="actions">
                            {visit.status !== "approved" && (
                              <button
                                type="button" className="primary"
                                onClick={() =>
                                  act(
                                    `/visits/${visit.id}/approve/`,
                                    { method: "POST" },
                                    `Approve visit submission #${visit.id}?`
                                  )
                                }
                              >
                                Approve
                              </button>
                            )}

                            {visit.status !== "rejected" && (
                              <button
                                type="button"
                                onClick={() =>
                                  askReject(
                                    "visits",
                                    visit.id,
                                    `Visit submission #${visit.id}`
                                  )
                                }
                              >
                                Reject
                              </button>
                            )}
                          </div>
                        </RecordCard>
                      ))}
                  </>
                )}

                {tab === "reviews" && (
                  <>
                    {visibleItems.map((review) => (
                        <RecordCard key={review.id} id={review.id} title={recordTitle(review)}
                          url={recordUrl(review.id)}
                          detail={Boolean(recordId)} headings={["Place", "User", "Rating", "Comment", "Submitted", "Status", "Rejection reason", "Actions"]}>

                          <div>{review.place_name}</div>
                          <div>{review.username}</div>
                          <div>{review.rating}/5</div>
                          <div>{review.comment || "—"}</div>
                          <div>{formatDate(review.created_at)}</div>
                          <div>
                            <StatusBadge status={review.status} />
                          </div>
                          <div>{review.rejection_reason || "—"}</div>

                          <div className="actions">
                            {review.status !== "approved" && (
                              <button
                                type="button" className="primary"
                                onClick={() =>
                                  act(
                                    `/reviews/${review.id}/approve/`,
                                    { method: "POST" }
                                  )
                                }
                              >
                                Approve
                              </button>
                            )}

                            {review.status !== "rejected" && (
                              <button
                                type="button"
                                onClick={() =>
                                  askReject(
                                    "reviews",
                                    review.id,
                                    `Review #${review.id}`
                                  )
                                }
                              >
                                Reject
                              </button>
                            )}
                          </div>
                        </RecordCard>
                      ))}
                  </>
                )}

                {tab === "photos" && (
                  <>
                    {visibleItems.map((photo) => (
                        <RecordCard key={photo.id} id={photo.id} title={recordTitle(photo)}
                          url={recordUrl(photo.id)}
                          detail={Boolean(recordId)} headings={["Photo", "Place", "Contributor", "Caption", "Submitted", "Status", "Rejection reason", "Actions"]}>

                          <div>
                            <a
                              href={photo.image}
                              target="_blank"
                              rel="noreferrer"
                            >
                              <img
                                className="admin-photo-thumb"
                                src={photo.image}
                                alt={
                                  photo.caption ||
                                  `${photo.place_name} submission`
                                }
                              />
                            </a>
                          </div>

                          <div>{photo.place_name}</div>
                          <div>{photo.username}</div>
                          <div>{photo.caption || "—"}</div>
                          <div>{formatDate(photo.created_at)}</div>
                          <div>
                            <StatusBadge status={photo.status} />
                          </div>
                          <div>{photo.rejection_reason || "—"}</div>

                          <div className="actions">
                            {photo.status !== "approved" && (
                              <button
                                type="button" className="primary"
                                onClick={() =>
                                  act(
                                    `/photos/${photo.id}/approve/`,
                                    { method: "POST" }
                                  )
                                }
                              >
                                Approve
                              </button>
                            )}

                            {photo.status !== "rejected" && (
                              <button
                                type="button"
                                onClick={() =>
                                  askReject(
                                    "photos",
                                    photo.id,
                                    `Photo #${photo.id}`
                                  )
                                }
                              >
                                Reject
                              </button>
                            )}
                          </div>
                        </RecordCard>
                      ))}
                  </>
                )}

                {tab === "activity" && (
                  <>
                    {visibleItems.map((log) => (
                        <RecordCard key={log.id} id={log.id} title={recordTitle(log)}
                          url={recordUrl(log.id)}
                          detail={Boolean(recordId)} headings={["When", "Administrator", "Action", "Record", "Details"]}>

                          <div>{formatDate(log.created_at)}</div>
                          <div>{log.actor_username}</div>
                          <div>{log.action}</div>
                          <div>
                            {log.entity} #{log.entity_id}
                          </div>
                          <div>{log.summary}</div>
                        </RecordCard>
                      ))}
                  </>
                )}
            </div>
          )}
          </div>
              </>}
      {decision && (
        <div className="control-form-page">
          <form className="control-form" onSubmit={async event => {
            event.preventDefault();
            setSavingDecision(true);
            try {
              if (!savingDecision && await act(decision.path, decision.options)) {
                setDecision(null);
                if (statusFilter === "pending") window.location.assign(listUrl);
              }
            } finally {
              setSavingDecision(false);
            }
          }}>
            <p className="control-form-section">{title}</p>
            <h2>{decision.label} submission</h2>
            <p>{recordTitle(selected)}</p>
            {error && <p role="alert" className="form-error">{error}</p>}
            <div className="modal-actions">
              <button type="button" disabled={savingDecision} onClick={() => setDecision(null)}>Cancel</button>
              <button type="submit" className="primary" disabled={savingDecision}>Confirm {decision.label.toLowerCase() === "approve" ? "approval" : "rejection"}</button>
            </div>
          </form>
        </div>
      )}
      {draft && (
        <div className="control-form-page">
          <form
            className="control-form"
            onSubmit={editableTab ? saveRecord : savePlace}
          >
            <p className="control-form-section">{title}</p>
            <h2>
              {draft.id ? "Edit" : "Add"}{" "}
              {tab === "locations"
                ? "location"
                : tab === "transport-modes"
                  ? "transport mode"
                  : "place"}
            </h2>

            {draftFields.map(([key, label, type = "text"]) => (
              <label key={key}>
                {label}

                {type === "textarea" ? (
                  <textarea
                    rows={3}
                    value={draft[key] ?? ""}
                    onChange={(event) =>
                      setDraft({
                        ...draft,
                        [key]: event.target.value,
                      })
                    }
                  />
                ) : (
                  <input
                    type={type}
                    step={type === "number" ? "any" : undefined}
                    required={
                      ![
                        "average_price",
                        "description",
                        "address",
                      ].includes(key)
                    }
                    value={draft[key] ?? ""}
                    onChange={(event) =>
                      setDraft({
                        ...draft,
                        [key]: event.target.value,
                      })
                    }
                  />
                )}
              </label>
            ))}

            {error && <p role="alert" className="form-error">{error}</p>}
            {formError && (
              <p className="form-error">{formError}</p>
            )}

            <div className="modal-actions">
              <button
                type="button"
                onClick={() => setDraft(null)}
              >
                Cancel
              </button>

              <button type="submit" className="primary">
                Save
              </button>
            </div>
          </form>
        </div>
      )}

      {userDraft && (
        <div className="control-form-page">
          <form className="control-form" onSubmit={saveUser}>
            <p className="control-form-section">{title}</p>
            <h2>Edit user</h2>

            {USER_FIELDS.map(([key, label]) => (
              <label key={key}>
                {label}

                {key === "bio" ? (
                  <textarea
                    rows={3}
                    maxLength={300}
                    value={userDraft[key] ?? ""}
                    onChange={(event) =>
                      setUserDraft({
                        ...userDraft,
                        [key]: event.target.value,
                      })
                    }
                  />
                ) : (
                  <input
                    type={key === "email" ? "email" : "text"}
                    required={key !== "location"}
                    value={userDraft[key] ?? ""}
                    onChange={(event) =>
                      setUserDraft({
                        ...userDraft,
                        [key]: event.target.value,
                      })
                    }
                  />
                )}
              </label>
            ))}

            <label>
              Gender
              <select
                value={
                  userDraft.gender ?? "prefer_not_to_say"
                }
                onChange={(event) =>
                  setUserDraft({
                    ...userDraft,
                    gender: event.target.value,
                  })
                }
              >
                {GENDERS.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>

            {error && <p role="alert" className="form-error">{error}</p>}
            {formError && (
              <p className="form-error">{formError}</p>
            )}

            <div className="modal-actions">
              <button
                type="button"
                onClick={() => setUserDraft(null)}
              >
                Cancel
              </button>

              <button type="submit" className="primary">
                Save changes
              </button>
            </div>
          </form>
        </div>
      )}

      {pendingReject && (
        <div className="control-form-page">
          <form className="control-form" onSubmit={confirmReject}>
            <p className="control-form-section">{title}</p>
            <h2>Reject {pendingReject.label}</h2>

            <p className="message">
              A rejection reason is required and will be visible
              to the contributor.
            </p>

            <label>
              Reason
              <textarea
                rows={4}
                value={rejectionReason}
                onChange={(event) =>
                  setRejectionReason(event.target.value)
                }
                required
                maxLength={1000}
              />
            </label>

            {error && <p role="alert" className="form-error">{error}</p>}
            {formError && (
              <p className="form-error">{formError}</p>
            )}

            <div className="modal-actions">
              <button
                type="button"
                onClick={() => setPendingReject(null)}
              >
                Cancel
              </button>

              <button type="submit" className="primary">
                Confirm rejection
              </button>
            </div>
          </form>
        </div>
      )}
            </div>
          </div>
        </>
      )}

    </section>
  );
}

export default AdminPanel;
