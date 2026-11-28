import React, { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { apiRequest } from "../api";

export default function PasswordResetPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token");

  const [email, setEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleForgot = async (e) => {
    e.preventDefault();
    setError("");
    setMsg("");
    setSubmitting(true);
    try {
      const res = await apiRequest("/api/auth/forgot-password", {
        method: "POST",
        body: { email },
      });
      setMsg(res.message);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = async (e) => {
    e.preventDefault();
    setError("");
    setMsg("");
    setSubmitting(true);
    try {
      const res = await apiRequest("/api/auth/reset-password", {
        method: "POST",
        body: { token, new_password: newPassword },
      });
      setMsg(res.message);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: 24 }}>
      <div className="auth-card">
        <h2 style={{ fontSize: 22, marginBottom: 6 }}>
          {token ? "Set New Password" : "Reset Your Password"}
        </h2>
        <p style={{ color: "var(--text-muted)", fontSize: 13.5, marginTop: 0, marginBottom: 18 }}>
          {token
            ? "Choose a new password (minimum 8 characters)."
            : "Enter your registered email address to receive a single-use reset link."}
        </p>

        {error && <div className="alert alert-error">{error}</div>}
        {msg && <div className="alert alert-success">{msg}</div>}

        {token ? (
          <form onSubmit={handleReset}>
            <div className="form-group">
              <label className="form-label">New Password</label>
              <input
                className="input"
                type="password"
                minLength={8}
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
            </div>
            <button className="btn btn-primary" style={{ width: "100%" }} disabled={submitting}>
              {submitting ? "Updating..." : "Reset Password"}
            </button>
          </form>
        ) : (
          <form onSubmit={handleForgot}>
            <div className="form-group">
              <label className="form-label">Registered Email</label>
              <input
                className="input"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <button className="btn btn-primary" style={{ width: "100%" }} disabled={submitting}>
              {submitting ? "Sending..." : "Send Reset Link"}
            </button>
          </form>
        )}

        <div style={{ marginTop: 18, textAlign: "center", fontSize: 13.5 }}>
          <Link to="/login">Return to Sign In</Link>
        </div>
      </div>
    </div>
  );
}
