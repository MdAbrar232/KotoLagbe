
import { useEffect, useState } from "react";
import "./AdminPanel.css";
import AdminReports from "./reporting/AdminReports.jsx";
import Icon from "./Icon.jsx";
import kotolagbeMark from "./assets/kotolagbe-mark.png";

const API = "http://127.0.0.1:8000/api/admin";
const TOKEN_KEY = "access";

const TABS = [
  ["dashboard", "Dashboard"],
  ["places", "Places"],
  ["users", "Users"],
  ["locations", "Locations"],
  ["transport-modes", "Transport modes"],
  ["fares", "Fare moderation"],
  ["items", "Place items"],
  ["item-prices", "Item prices"],
  ["visits", "Visit submissions"],
  ["reviews", "Reviews"],
  ["photos", "Photos"],
  ["reports", "Content reports"],
  ["activity", "Activity log"],
];

const TAB_GROUPS = [
  {
    label: "Workspace",
    items: [["dashboard", "Dashboard", "grid"]],
  },
  {
    label: "Directory",
    items: [
      ["places", "Places", "pin"],
      ["locations", "Locations", "flag"],
      ["transport-modes", "Transport modes", "route"],
    ],
  },
  {
    label: "Community",
    items: [
      ["users", "Users", "user"],
      ["fares", "Fare moderation", "tag"],
      ["items", "Place items", "book"],
      ["item-prices", "Item prices", "tag"],
      ["visits", "Visit submissions", "compass"],
      ["reviews", "Reviews", "chat"],
      ["photos", "Photos", "photo"],
      ["reports", "Content reports", "flag"],
    ],
  },
  {
    label: "System",
    items: [["activity", "Activity log", "sort"]],
  },
];

const DASHBOARD_CARDS = [
  {
    key: "places",
    title: "Places",
    description: "Create, update and maintain directory listings.",
    icon: "pin",
    tone: "sage",
    getCount: (summary) => summary?.places,
    countLabel: "listings",
  },
  {
    key: "users",
    title: "Users",
    description: "Manage member accounts and profile details.",
    icon: "user",
    tone: "forest",
    getCount: (summary) => summary?.users,
    countLabel: "accounts",
  },
  {
    key: "locations",
    title: "Locations",
    description: "Maintain areas and mapped locations.",
    icon: "flag",
    tone: "amber",
    getCount: (summary) => summary?.pending_locations,
    countLabel: "pending",
  },
  {
    key: "transport-modes",
    title: "Transport modes",
    description: "Manage the transport options used in route planning.",
    icon: "route",
    tone: "gold",
  },
  {
    key: "fares",
    title: "Fare moderation",
    description: "Review community-submitted transport fares.",
    icon: "tag",
    tone: "cloud",
    getCount: (summary) => summary?.pending_fares,
    countLabel: "pending",
  },
  {
    key: "items",
    title: "Place items",
    description: "Manage products and services listed at places.",
    icon: "book",
    tone: "sage",
    getCount: (summary) => summary?.pending_items,
    countLabel: "pending",
  },
  {
    key: "item-prices",
    title: "Item prices",
    description: "Review price updates submitted by the community.",
    icon: "tag",
    tone: "amber",
    getCount: (summary) => summary?.pending_item_prices,
    countLabel: "pending",
  },
  {
    key: "visits",
    title: "Visit submissions",
    description: "Review community visits and place updates.",
    icon: "compass",
    tone: "gold",
    getCount: (summary) => summary?.pending_visit_submissions ?? summary?.pending_visits,
    countLabel: "pending",
  },
  {
    key: "reviews",
    title: "Reviews",
    description: "Moderate ratings and feedback from users.",
    icon: "chat",
    tone: "cloud",
    getCount: (summary) => summary?.pending_reviews,
    countLabel: "pending",
  },
  {
    key: "photos",
    title: "Photos",
    description: "Review images submitted for place listings.",
    icon: "photo",
    tone: "sage",
    getCount: (summary) => summary?.pending_photos,
    countLabel: "pending",
  },
  {
    key: "reports",
    title: "Content reports",
    description: "Investigate content and safety reports from users.",
    icon: "flag",
    tone: "amber",
  },
  {
    key: "activity",
    title: "Activity log",
    description: "Review recent actions across the admin workspace.",
    icon: "sort",
    tone: "forest",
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

function AdminPanel() {
  const [tab, setTab] = useState("dashboard");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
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

  const reload = () => setReloadKey((key) => key + 1);

  function openTab(nextTab) {
    setTab(nextTab);
    setSearch("");
    setStatusFilter("");
    setError("");
    setDraft(null);
    setUserDraft(null);
    setPendingReject(null);
  }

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
        if (tab === "dashboard") {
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
  }, [tab, search, statusFilter, reloadKey]);

  async function act(path, options = {}, confirmText = "") {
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
            <p className="eyebrow">KOTOLAGBE / OPERATIONS</p>
            <h1>Admin workspace</h1>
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
          <div className="admin-workspace">
            <aside className="admin-sidebar">
              <div className="admin-sidebar-heading">
                <span>CONTROL CENTRE</span>
                <span className="admin-sidebar-dot" />
              </div>
              <nav className="tabs" aria-label="Administration sections">
                {TAB_GROUPS.map((group) => (
                  <div className="admin-nav-group" key={group.label}>
                    <p>{group.label}</p>
                    {group.items.map(([key, label, icon]) => (
                      <button
                        type="button"
                        key={key}
                        className={tab === key ? "active" : ""}
                        aria-current={tab === key ? "page" : undefined}
                        onClick={() => openTab(key)}
                      >
                        <Icon name={icon} />
                        <span>{label}</span>
                        {tab === key && <span className="admin-nav-active-dot" />}
                      </button>
                    ))}
                  </div>
                ))}
              </nav>
              <div className="admin-sidebar-footer">
                <span className="admin-sidebar-avatar">KL</span>
                <span><strong>KotoLagbe</strong><small>Administration</small></span>
              </div>
            </aside>

            <div className="admin-main">
              {tab === "reports" ? (
                <AdminReports token={localStorage.getItem(TOKEN_KEY)} />
              ) : tab === "dashboard" ? (
                <section className="admin-dashboard" aria-labelledby="admin-dashboard-title">
                  <div className="admin-dashboard-heading">
                    <div>
                      <p className="eyebrow">WORKSPACE / OVERVIEW</p>
                      <h2 id="admin-dashboard-title">What would you like to manage?</h2>
                      <p>Choose a control to open its dedicated workspace.</p>
                    </div>
                    <span className="admin-dashboard-status"><span /> Workspace overview</span>
                  </div>

                  {loading && <p className="admin-dashboard-message" role="status">Loading workspace overview…</p>}
                  {error && <p className="admin-dashboard-message error" role="alert">{error}</p>}

                  <div className="admin-control-grid">
                    {DASHBOARD_CARDS.map((card) => {
                      const count = card.getCount ? card.getCount(stats) : null;
                      return (
                        <button
                          type="button"
                          key={card.key}
                          className={`admin-control-card tone-${card.tone}`}
                          onClick={() => openTab(card.key)}
                        >
                          <span className="admin-control-card-top">
                            <span className="admin-control-icon"><Icon name={card.icon} /></span>
                            {count !== null && count !== undefined ? (
                              <span className="admin-control-count">
                                <strong>{count}</strong>
                                <small>{card.countLabel}</small>
                              </span>
                            ) : (
                              <span className="admin-control-open-hint">Open section</span>
                            )}
                          </span>
                          <span className="admin-control-copy">
                            <strong>{card.title}</strong>
                            <small>{card.description}</small>
                          </span>
                          <span className="admin-control-card-footer">
                            <span>Open control</span>
                            <Icon name="arrow" />
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </section>
              ) : <>
          <div className="admin-section-heading">
            <div>
              <p className="eyebrow">MANAGE / {title.toUpperCase()}</p>
              <h2>{title}</h2>
              <p className="admin-section-description">
                Review records, manage submissions and keep the directory up to date.
              </p>
            </div>

            <div className="admin-heading-actions">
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

          <div className="admin-filters">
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

          {!loading && !error && items.length === 0 && (
            <p className="message">Nothing to show.</p>
          )}

          {!loading && items.length > 0 && (
            <div className="table-wrap">
              <table>
                {tab === "places" && (
                  <>
                    <thead>
                      <tr>
                        <th>Name</th>
                        <th>Category</th>
                        <th>Area</th>
                        {moderation && <th>Status</th>}
                        <th>Actions</th>
                      </tr>
                    </thead>

                    <tbody>
                      {items.map((place) => (
                        <tr key={place.id}>
                          <td>{place.name}</td>
                          <td>{place.category}</td>
                          <td>{place.area}</td>

                          {moderation && (
                            <td>
                              <StatusBadge status={place.status} />
                            </td>
                          )}

                          <td className="actions">
                            {moderation &&
                              place.status !== "approved" && (
                                <button
                                  type="button"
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
                              type="button"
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
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </>
                )}

                {tab === "users" && (
                  <>
                    <thead>
                      <tr>
                        <th>Username</th>
                        <th>Full name</th>
                        <th>Email</th>
                        <th>Location</th>
                        <th>Role</th>
                        <th>Status</th>
                        <th>Actions</th>
                      </tr>
                    </thead>

                    <tbody>
                      {items.map((user) => (
                        <tr key={user.id}>
                          <td>{user.username}</td>
                          <td>{user.full_name}</td>
                          <td>{user.email}</td>
                          <td>{user.location}</td>
                          <td>
                            {user.is_staff ? "Admin" : "Member"}
                          </td>
                          <td>
                            <span
                              className={`badge ${
                                user.is_active
                                  ? "approved"
                                  : "rejected"
                              }`}
                            >
                              {user.is_active ? "Active" : "Blocked"}
                            </span>
                          </td>

                          <td className="actions">
                            {!user.is_staff && (
                              <button
                                type="button"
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
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </>
                )}

                {tab === "locations" && (
                  <>
                    <thead>
                      <tr>
                        <th>Name</th>
                        <th>Area</th>
                        <th>Coordinates</th>
                        <th>Contributor</th>
                        <th>Submitted</th>
                        <th>Status</th>
                        <th>Actions</th>
                      </tr>
                    </thead>

                    <tbody>
                      {items.map((location) => (
                        <tr key={location.id}>
                          <td>{location.name}</td>
                          <td>{location.area}</td>
                          <td>
                            {location.latitude}, {location.longitude}
                          </td>
                          <td>
                            {location.contributor || "Admin / legacy"}
                          </td>
                          <td>{formatDate(location.submitted_at)}</td>
                          <td>
                            <StatusBadge status={location.status} />
                          </td>

                          <td className="actions">
                            {location.status !== "approved" && (
                              <button
                                type="button"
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
                              type="button"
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
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </>
                )}

                {tab === "transport-modes" && (
                  <>
                    <thead>
                      <tr>
                        <th>Mode</th>
                        <th>Status</th>
                        <th>Actions</th>
                      </tr>
                    </thead>

                    <tbody>
                      {items.map((mode) => (
                        <tr key={mode.id}>
                          <td>{mode.name}</td>
                          <td>
                            <StatusBadge
                              status={
                                mode.is_active ? "approved" : "rejected"
                              }
                            />
                          </td>

                          <td className="actions">
                            <button
                              type="button"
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
                                type="button"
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
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </>
                )}

                {tab === "fares" && (
                  <>
                    <thead>
                      <tr>
                        <th>Origin</th>
                        <th>Destination</th>
                        <th>Mode</th>
                        <th>Fare (BDT)</th>
                        <th>Contributor</th>
                        <th>Submitted</th>
                        <th>Status</th>
                        <th>Actions</th>
                      </tr>
                    </thead>

                    <tbody>
                      {items.map((fare) => (
                        <tr key={fare.id}>
                          <td>
                            {fare.origin_name}
                            <small>{fare.origin_place ? "Place" : "Location"} · {fare.origin_area}</small>
                          </td>
                          <td>
                            {fare.destination_name}
                            <small>{fare.destination_place ? "Place" : "Location"} · {fare.destination_area}</small>
                          </td>
                          <td>{fare.transport_mode_name}{fare.route_notes && <small>{fare.route_notes}</small>}</td>
                          <td>{Number(fare.fare) === 0 ? "Free" : "৳" + fare.fare}</td>
                          <td>{fare.contributor}</td>
                          <td>{formatDate(fare.submitted_at)}</td>
                          <td>
                            <StatusBadge status={fare.status} />
                          </td>

                          <td className="actions">
                            {fare.status !== "approved" && (
                              <button
                                type="button"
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
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </>
                )}

                {tab === "items" && (
                  <>
                    <thead>
                      <tr>
                        <th>Place</th>
                        <th>Item</th>
                        <th>Category</th>
                        <th>Contributor</th>
                        <th>Submitted</th>
                        <th>Status</th>
                        <th>Rejection reason</th>
                        <th>Actions</th>
                      </tr>
                    </thead>

                    <tbody>
                      {items.map((item) => (
                        <tr key={item.id}>
                          <td>{item.place_name}</td>
                          <td>
                            {item.name}
                            <small>{item.description}</small>
                          </td>
                          <td>{item.category}</td>
                          <td>{item.contributor}</td>
                          <td>{formatDate(item.created_at)}</td>
                          <td>
                            <StatusBadge status={item.status} />
                          </td>
                          <td>{item.rejection_reason || "—"}</td>

                          <td className="actions">
                            {item.status !== "approved" && (
                              <button
                                type="button"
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
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </>
                )}

                {tab === "item-prices" && (
                  <>
                    <thead>
                      <tr>
                        <th>Place</th>
                        <th>Item</th>
                        <th>Item status</th>
                        <th>Price</th>
                        <th>Contributor</th>
                        <th>Submitted</th>
                        <th>Status</th>
                        <th>Rejection reason</th>
                        <th>Actions</th>
                      </tr>
                    </thead>

                    <tbody>
                      {items.map((price) => (
                        <tr key={price.id}>
                          <td>{price.place_name}</td>
                          <td>{price.item_name}</td>
                          <td>
                            <StatusBadge status={price.item_status} />
                          </td>
                          <td>৳{price.price}</td>
                          <td>{price.contributor}</td>
                          <td>{formatDate(price.submitted_at)}</td>
                          <td>
                            <StatusBadge status={price.status} />
                          </td>
                          <td>{price.rejection_reason || "—"}</td>

                          <td className="actions">
                            {price.status !== "approved" && (
                              <button
                                type="button"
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
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </>
                )}

                {tab === "visits" && (
                  <>
                    <thead>
                      <tr>
                        <th>Place</th>
                        <th>Contributor</th>
                        <th>Visit items</th>
                        <th>Total spend</th>
                        <th>Submitted</th>
                        <th>Status</th>
                        <th>Rejection reason</th>
                        <th>Actions</th>
                      </tr>
                    </thead>

                    <tbody>
                      {items.map((visit) => (
                        <tr key={visit.id}>
                          <td>{visit.place_name}</td>
                          <td>{visit.contributor}</td>

                          <td>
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
                          </td>

                          <td>
                            <strong>৳{visit.total_spend}</strong>
                          </td>

                          <td>{formatDate(visit.created_at)}</td>

                          <td>
                            <StatusBadge status={visit.status} />
                          </td>

                          <td>
                            {visit.rejection_reason || "—"}
                          </td>

                          <td className="actions">
                            {visit.status !== "approved" && (
                              <button
                                type="button"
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
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </>
                )}

                {tab === "reviews" && (
                  <>
                    <thead>
                      <tr>
                        <th>Place</th>
                        <th>User</th>
                        <th>Rating</th>
                        <th>Comment</th>
                        <th>Submitted</th>
                        <th>Status</th>
                        <th>Rejection reason</th>
                        <th>Actions</th>
                      </tr>
                    </thead>

                    <tbody>
                      {items.map((review) => (
                        <tr key={review.id}>
                          <td>{review.place_name}</td>
                          <td>{review.username}</td>
                          <td>{review.rating}/5</td>
                          <td>{review.comment || "—"}</td>
                          <td>{formatDate(review.created_at)}</td>
                          <td>
                            <StatusBadge status={review.status} />
                          </td>
                          <td>{review.rejection_reason || "—"}</td>

                          <td className="actions">
                            {review.status !== "approved" && (
                              <button
                                type="button"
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
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </>
                )}

                {tab === "photos" && (
                  <>
                    <thead>
                      <tr>
                        <th>Photo</th>
                        <th>Place</th>
                        <th>Contributor</th>
                        <th>Caption</th>
                        <th>Submitted</th>
                        <th>Status</th>
                        <th>Rejection reason</th>
                        <th>Actions</th>
                      </tr>
                    </thead>

                    <tbody>
                      {items.map((photo) => (
                        <tr key={photo.id}>
                          <td>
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
                          </td>

                          <td>{photo.place_name}</td>
                          <td>{photo.username}</td>
                          <td>{photo.caption || "—"}</td>
                          <td>{formatDate(photo.created_at)}</td>
                          <td>
                            <StatusBadge status={photo.status} />
                          </td>
                          <td>{photo.rejection_reason || "—"}</td>

                          <td className="actions">
                            {photo.status !== "approved" && (
                              <button
                                type="button"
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
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </>
                )}

                {tab === "activity" && (
                  <>
                    <thead>
                      <tr>
                        <th>When</th>
                        <th>Administrator</th>
                        <th>Action</th>
                        <th>Record</th>
                        <th>Details</th>
                      </tr>
                    </thead>

                    <tbody>
                      {items.map((log) => (
                        <tr key={log.id}>
                          <td>{formatDate(log.created_at)}</td>
                          <td>{log.actor_username}</td>
                          <td>{log.action}</td>
                          <td>
                            {log.entity} #{log.entity_id}
                          </td>
                          <td>{log.summary}</td>
                        </tr>
                      ))}
                    </tbody>
                  </>
                )}
              </table>
            </div>
          )}
              </>}
            </div>
          </div>
        </>
      )}

      {draft && (
        <div className="modal-backdrop">
          <form
            className="modal"
            onSubmit={editableTab ? saveRecord : savePlace}
          >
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
        <div className="modal-backdrop">
          <form className="modal" onSubmit={saveUser}>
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
        <div className="modal-backdrop">
          <form className="modal" onSubmit={confirmReject}>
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
    </section>
  );
}

export default AdminPanel;
