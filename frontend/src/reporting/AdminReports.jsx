import { useState } from "react";
import { apiRequest } from "../services/api.js";
import { useApiData } from "../services/useApiData.js";
import "./Reporting.css";

const states = [["pending", "Pending"], ["reviewed", "Reviewed"], ["dismissed", "Dismissed"], ["action_taken", "Action taken"]];
const labelStatus = (value) => states.find(([code]) => code === value)?.[1] || value;
const when = (value) => new Date(value).toLocaleString();

function Decision({ report, token, onSaved }) {
  const [decision, setDecision] = useState("reviewed");
  const [action, setAction] = useState("correct");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const content = report.current_content;
  if (["dismissed", "action_taken"].includes(report.status)) return null;

  async function submit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true); setError("");
    try {
      await apiRequest("/admin/reports/" + report.id + "/decide/", { method: "POST", token, body: {
        decision, note: form.get("note") || "",
        ...(decision === "action_taken" ? { action, replacement: form.get("replacement") || "" } : {}),
      } });
      onSaved();
    } catch (failure) { setError(failure.message); }
    finally { setBusy(false); }
  }
  return <form className="report-decision" onSubmit={submit}>
    <label>Decision<select value={decision} onChange={(e) => setDecision(e.target.value)}>
      <option value="reviewed">Mark reviewed</option><option value="dismissed">Dismiss report</option>
      {content && <option value="action_taken">Take action on content</option>}
    </select></label>
    {decision === "action_taken" && content && <>
      <label>Content action<select value={action} onChange={(e) => setAction(e.target.value)}>
        <option value="correct">Correct {content.text_field}</option>
        {report.target_type !== "place" && <option value="hide">Remove from public listings</option>}
      </select></label>
      {action === "correct" && <label>Replacement {content.text_field}
        <textarea name="replacement" rows={3} maxLength={content.text_field === "caption" ? 255 : 4000} defaultValue={content.text} /></label>}
    </>}
    <label>Admin note (optional)<textarea name="note" maxLength={1000} rows={2} /></label>
    <button disabled={busy || (decision === "reviewed" && report.status === "reviewed")}>
      {busy ? "Saving…" : "Save decision"}</button>
    {error && <p role="alert">{error}</p>}
  </form>;
}

function ReportDetail({ id, token, onSaved, choose }) {
  const result = useApiData("/admin/reports/" + id + "/", token);
  const report = result.data;
  const history = useApiData(report ? "/admin/reports/?target_type=" + report.target_type + "&target_id=" + report.target_id : null, token);
  if (result.error) return <p role="alert">{result.error.message}</p>;
  if (!report) return <p role="status">Loading report…</p>;
  const current = report.current_content;
  return <article className="report-card" aria-label="Report details">
    <h3>Report #{report.id} · {report.snapshot.name}</h3>
    <p>{report.target_type} #{report.target_id} · {labelStatus(report.status)} · {report.report_count} total report(s)</p>
    <p>Reported by {report.reporter_name || "Deleted account"} on {when(report.created_at)}. Reason: {report.reason}</p>
    {report.description && <p>{report.description}</p>}
    {report.handled_at && <p>Handled by {report.handler_name || "Deleted account"} on {when(report.handled_at)}</p>}
    <h4>Current content</h4>
    {current ? <><b>{current.name}</b><p>{[current.category, current.place, current.address, current.area, current.status].filter(Boolean).join(" · ")}</p>
      <p>{current.text || "No description or caption."}</p>
      {current.image && <img src={current.image} alt={current.name} />}
    </> : <p>The original content was removed.</p>}
    <details><summary>Content when reported</summary>
      <p>{[report.snapshot.name, report.snapshot.category, report.snapshot.place, report.snapshot.address,
        report.snapshot.area, report.snapshot.status, report.snapshot.text].filter(Boolean).join(" · ")}</p></details>
    <h4>Report history</h4><ol>{report.events.map((event) => <li key={event.created_at + event.status}>
      {labelStatus(event.status)} · {event.actor_name || "Deleted account"} · {when(event.created_at)}{event.note && <p>{event.note}</p>}
    </li>)}</ol>
    <details><summary>All reports about this content ({report.report_count})</summary>
      {history.error && <p role="alert">{history.error.message}</p>}
      <ul>{history.rows.map((row) => <li key={row.id}><button onClick={() => choose(row.id)}>
        Report #{row.id} · {row.reason} · {labelStatus(row.status)}</button></li>)}</ul></details>
    <Decision key={report.id + ":" + report.status} report={report} token={token}
      onSaved={() => { result.reload(); history.reload(); onSaved(); }} />
  </article>;
}

export default function AdminReports({ token, recordId }) {
  const [status, setStatus] = useState("pending");
  const [tab, setTab] = useState("reports");
  const [target, setTarget] = useState(null);
  const selected = recordId;
  const reportLink = id => id ? "#/admin/reports/" + id : "#/admin/reports";
  const setSelected = id => window.location.assign(reportLink(id));
  const query = new URLSearchParams();
  if (target) { query.set("target_type", target.target_type); query.set("target_id", target.target_id); }
  if (status) query.set("status", status);
  const rows = useApiData(tab === "reports" ? "/admin/reports/?" + query : "/admin/reports/frequent/", token);
  function showTarget(group) { setTarget(group); setStatus(""); setSelected(null); setTab("reports"); }

  return <section className="reports-panel" aria-label="Content reports">
    <h2>Content reports</h2>
    {selected ? <a className="control-back" href={reportLink(null)}>← Back to reports</a> : <>
    <div className="report-controls">
      <button aria-pressed={tab === "reports"} onClick={() => { setTab("reports"); setTarget(null); }}>Reports</button>
      <button aria-pressed={tab === "frequent"} onClick={() => { setTab("frequent"); setSelected(null); }}>Frequently reported</button>
      {tab === "reports" && <label>Status <select value={status} onChange={(e) => { setStatus(e.target.value); setSelected(null); }}>
        <option value="">All statuses</option>{states.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></label>}
      {target && tab === "reports" && <button onClick={() => setTarget(null)}>Clear content filter</button>}
    </div>
    {rows.loading && <p role="status">Loading reports…</p>}
    {rows.error && <p role="alert">{rows.error.message} <button onClick={rows.reload}>Retry</button></p>}
    {!rows.loading && !rows.error && !rows.rows.length && <p>No matching reports.</p>}
    <ul className="report-list">{rows.rows.map((row) => tab === "frequent"
      ? <li key={row.target_type + row.target_id}><button onClick={() => showTarget(row)}>
        {row.latest_snapshot.name} · {row.target_type} #{row.target_id} · {row.report_count} report(s)</button></li>
      : <li key={row.id}><a className="control-button" href={reportLink(row.id)}>Inspect report #{row.id}</a>
        {" "}{row.snapshot.name} · {row.target_type} · {row.reason} · {labelStatus(row.status)} · {row.report_count} report(s)</li>)}</ul>
    </>}
    {selected && <ReportDetail key={selected} id={selected} token={token} choose={setSelected} onSaved={rows.reload} />}
  </section>;
}
