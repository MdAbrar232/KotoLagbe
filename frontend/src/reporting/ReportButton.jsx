import { useState } from "react";
import Icon from "../Icon.jsx";
import { apiRequest } from "../services/api.js";
import "./Reporting.css";

export default function ReportButton({ type, id, label, token, onSignIn }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");

  async function submit(event) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      const saved = await apiRequest("/reports/", { method: "POST", token, body: {
        target_type: type, target_id: id, reason: data.get("reason"), description: data.get("description"),
      } });
      setFeedback("Report #" + saved.id + " submitted for review.");
      setOpen(false);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return <div className="report-control">
    <button className="report-link" type="button" aria-expanded={open} aria-label={"Report " + label} title={"Report " + label}
      onClick={() => { setFeedback(""); setError(""); setOpen(!open); }}>
      <Icon name="flag" />Report
    </button>
    {open && (token ? <form className="report-form" onSubmit={submit}>
      <b>Report {label}</b>
      <label>Reason<select name="reason" required defaultValue="">
        <option value="" disabled>Choose a reason</option>
        <option value="incorrect">Incorrect information</option><option value="outdated">Outdated information</option>
        <option value="inappropriate">Inappropriate content</option><option value="duplicate">Duplicate</option>
        <option value="other">Other</option>
      </select></label>
      <label>Details (optional)<textarea name="description" maxLength={1000} rows={2} /></label>
      <button disabled={busy} type="submit">{busy ? "Sending…" : "Send report"}</button>
      {error && <p role="alert">{error}</p>}
    </form> : <button type="button" onClick={onSignIn}>Sign in to report</button>)}
    {feedback && <span role="status">{feedback}</span>}
  </div>;
}
