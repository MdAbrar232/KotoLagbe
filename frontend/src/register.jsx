
import { useState } from "react";
import { registerUser } from "./services/auth.js";
import "./Auth.css";
import Icon from "./Icon.jsx";

function Register({ onRegistered, onSwitchToLogin }) {
  const [form, setForm] = useState({
    full_name: "",
    username: "",
    email: "",
    gender: "prefer_not_to_say",
    location: "",
    bio: "",
    password: "",
    confirmPassword: "",
  });

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [submitting, setSubmitting] = useState(false);

  function handleChange(event) {
    const { name, value } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  }

  async function handleSubmit(event) {
    event.preventDefault();

    setError("");
    setSuccess("");

    if (form.password !== form.confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    if (form.password.length < 8) {
      setError("Password must contain at least 8 characters.");
      return;
    }

    setSubmitting(true);

    try {
      await registerUser({
        full_name: form.full_name.trim(),
        username: form.username.trim(),
        email: form.email.trim(),
        gender: form.gender,
        location: form.location.trim(),
        bio: form.bio.trim(),
        password: form.password,
      });

      setSuccess("Welcome to KotoLagbe! Your account is ready.");

      setTimeout(() => {
        onRegistered(form.username.trim());
      }, 1000);

    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="auth-page">
      <div className="auth-layout">

        <aside className="auth-intro" aria-hidden="true">
          <span className="auth-location"><Icon name="pin" />Dhaka, Bangladesh</span>
        </aside>

        <div className="auth-form-card">
          <div className="auth-heading">
            <h1>Create your account</h1>
            <p>Tell us a little about yourself.</p>
          </div>

          <form onSubmit={handleSubmit} className="auth-fields">

            <div className="auth-field full-width">
              <label htmlFor="register-full-name">Full name</label>
              <input id="register-full-name"
                name="full_name"
                value={form.full_name}
                onChange={handleChange}
                placeholder="Your full name"
                maxLength={120}
                required
              />
            </div>

            <div className="auth-field">
              <label htmlFor="register-username">Username</label>
              <input id="register-username"
                name="username"
                value={form.username}
                onChange={handleChange}
                placeholder="Choose a username"
                autoComplete="username"
                required
              />
            </div>

            <div className="auth-field">
              <label htmlFor="register-email">Email address</label>
              <input id="register-email"
                name="email"
                type="email"
                value={form.email}
                onChange={handleChange}
                placeholder="you@example.com"
                autoComplete="email"
                required
              />
            </div>

            <div className="auth-field">
              <label htmlFor="register-gender">Gender</label>
              <select id="register-gender"
                name="gender"
                value={form.gender}
                onChange={handleChange}
              >
                <option value="prefer_not_to_say">Prefer not to say</option>
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="non_binary">Non-binary</option>
                <option value="other">Other</option>
              </select>
            </div>

            <div className="auth-field">
              <label htmlFor="register-location">City / Location</label>
              <input id="register-location"
                name="location"
                value={form.location}
                onChange={handleChange}
                placeholder="e.g. Dhanmondi, Dhaka"
                maxLength={120}
                required
              />
            </div>

            <div className="auth-field full-width">
              <label htmlFor="register-bio">Your bio</label>
              <textarea id="register-bio"
                name="bio"
                value={form.bio}
                onChange={handleChange}
                placeholder="Tell the community something about yourself..."
                maxLength={300}
                rows={3}
              />
              <span className="character-count">
                {form.bio.length}/300
              </span>
            </div>

            <div className="auth-field">
              <label htmlFor="register-password">Password</label>
              <input id="register-password"
                name="password"
                type="password"
                value={form.password}
                onChange={handleChange}
                placeholder="At least 8 characters"
                autoComplete="new-password"
                minLength={8}
                required
              />
            </div>

            <div className="auth-field">
              <label htmlFor="register-confirm-password">Confirm password</label>
              <input id="register-confirm-password"
                name="confirmPassword"
                type="password"
                value={form.confirmPassword}
                onChange={handleChange}
                placeholder="Repeat password"
                autoComplete="new-password"
                required
              />
            </div>

            {error && (
              <p className="auth-alert error full-width" role="alert">{error}</p>
            )}

            {success && (
              <p className="auth-alert success full-width">{success}</p>
            )}

            <button
              type="submit"
              className="auth-primary-button full-width"
              disabled={submitting}
            >
              {submitting ? "Creating account..." : "Join KotoLagbe →"}
            </button>
          </form>

          <p className="auth-bottom-text">
            Already a member?{" "}
            <button type="button" onClick={onSwitchToLogin}>
              Sign in
            </button>
          </p>
        </div>
      </div>
    </section>
  );
}

export default Register;
