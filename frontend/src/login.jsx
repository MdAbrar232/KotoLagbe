
import { useState } from "react";
import { loginUser } from "./services/auth.js";
import "./Auth.css";
import mark from "./assets/kotolagbe-mark.png";

function Login({
  initialUsername = "",
  onLoginSuccess,
  onSwitchToRegister,
}) {
  const [username, setUsername] = useState(initialUsername);
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();

    setError("");
    setSubmitting(true);

    try {
      const data = await loginUser(username.trim(), password);

      localStorage.setItem("access", data.access);
      localStorage.setItem("refresh", data.refresh);
      localStorage.setItem("username", data.username);

      onLoginSuccess(data);

    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="auth-page">
      <div className="auth-layout auth-signin-layout">

        <aside className="auth-intro auth-signin-intro">
          <span className="auth-wordmark"><img src={mark} alt="" width="36" height="36" />KotoLagbe?</span>
          <div>
            <p className="auth-promise">Know what it costs <em>before you go.</em></p>
            <p className="auth-intro-copy">Save places, report prices and help others plan a visit to Dhaka.</p>
          </div>
        </aside>

        <div className="auth-form-card login-card">
          <div className="auth-heading">
            <h1>Welcome back</h1>
            <p>Sign in to your KotoLagbe account.</p>
          </div>

          <form onSubmit={handleSubmit} className="auth-fields">

            <div className="auth-field full-width">
              <label htmlFor="login-username">Username</label>
              <input id="login-username"
                type="text"
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                placeholder="Enter your username"
                autoComplete="username"
                required
              />
            </div>

            <div className="auth-field full-width">
              <label htmlFor="login-password">Password</label>
              <input id="login-password"
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Enter your password"
                autoComplete="current-password"
                required
              />
            </div>

            {error && (
              <p className="auth-alert error full-width" role="alert">{error}</p>
            )}

            <button
              type="submit"
              className="auth-primary-button full-width"
              disabled={submitting}
            >
              {submitting ? "Signing in..." : "Sign in →"}
            </button>
          </form>

          <p className="auth-bottom-text">
            New to KotoLagbe?{" "}
            <button type="button" onClick={onSwitchToRegister}>
              Create an account
            </button>
          </p>
        </div>
      </div>
    </section>
  );
}

export default Login;
