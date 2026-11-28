import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { GraduationCap, ShieldCheck, UserCheck } from "lucide-react";
import { useAuth } from "../context/AuthContext";

const ROLES = [
  { id: "student", label: "Student", icon: GraduationCap },
  { id: "faculty", label: "Faculty", icon: UserCheck },
  { id: "admin", label: "Admin", icon: ShieldCheck },
];

const FEATURES = [
  { icon: "🎓", text: "Verified campus identities" },
  { icon: "🤝", text: "Student ↔ Faculty collaboration" },
  { icon: "🛡️", text: "Safe, moderated environment" },
  { icon: "⚡", text: "Real-time messaging & media" },
];

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();

  const [role, setRole] = useState("student");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const user = await login(email, password, role);
      if (user.status === "pending" || user.status === "rejected") {
        navigate("/verification-status");
      } else if (user.role === "admin") {
        navigate("/admin/overview");
      } else if (user.role === "faculty") {
        navigate("/faculty/directory");
      } else {
        navigate("/student/opportunities");
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <div className="bg-orbs" aria-hidden="true" />
      <div className="auth-page">
        {/* Hero panel */}
        <div className="auth-hero">
          <div>
            {/* Logo */}
            <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 40 }}>
              <div
                className="brand-mark"
                style={{ width: 44, height: 44, fontSize: 18, borderRadius: 12 }}
              >
                SB
              </div>
              <div>
                <strong
                  style={{
                    fontSize: 22,
                    fontFamily: "Plus Jakarta Sans, sans-serif",
                    display: "block",
                    color: "#fff",
                  }}
                >
                  SkillBridge
                </strong>
                <span style={{ fontSize: 12, color: "rgba(255,255,255,0.65)", letterSpacing: "0.06em", textTransform: "uppercase" }}>
                  Campus Talent Hub
                </span>
              </div>
            </div>

            <h1>Campus Talent,<br />Verified &amp; Connected.</h1>
            <p>
              A trusted campus marketplace where verified students showcase skills, collaborate on
              projects, and connect with faculty across departments.
            </p>

            {/* Feature chips */}
            <div className="auth-features">
              {FEATURES.map((f) => (
                <div key={f.text} className="auth-feature-item">
                  <div className="auth-feature-icon">{f.icon}</div>
                  {f.text}
                </div>
              ))}
            </div>
          </div>

          <div style={{ fontSize: 13, color: "rgba(255,255,255,0.65)" }}>
            Single-campus verified network · Student ID &amp; Faculty ID checked by admin
          </div>
        </div>

        {/* Login panel */}
        <div className="auth-panel">
          <div className="auth-card">
            <h2 style={{ fontSize: 22, marginBottom: 4 }}>Sign in to SkillBridge</h2>
            <p style={{ color: "var(--text-muted)", fontSize: 14, marginTop: 0, marginBottom: 20 }}>
              Select your role and enter your credentials.
            </p>

            {/* Role tabs */}
            <div className="role-tabs">
              {ROLES.map((r) => {
                const Icon = r.icon;
                return (
                  <button
                    key={r.id}
                    type="button"
                    className={`role-tab ${role === r.id ? "active" : ""}`}
                    onClick={() => setRole(r.id)}
                  >
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                      <Icon size={14} />
                      {r.label}
                    </span>
                  </button>
                );
              })}
            </div>

            {error && <div className="alert alert-error">{error}</div>}

            <form onSubmit={handleSubmit}>
              <div className="form-group">
                <label className="form-label">Email Address</label>
                <input
                  className="input"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={role === "admin" ? "admin@campus.edu" : "you@campus.edu"}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Password</label>
                <input
                  className="input"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                />
              </div>

              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: 18,
                }}
              >
                <Link to="/forgot-password" style={{ fontSize: 13 }}>
                  Forgot password?
                </Link>
              </div>

              <button
                className="btn btn-primary"
                style={{ width: "100%", padding: "11px 16px", fontSize: 14 }}
                disabled={submitting}
              >
                {submitting
                  ? "Signing in…"
                  : `Sign in as ${role.charAt(0).toUpperCase() + role.slice(1)}`}
              </button>
            </form>

            {role !== "admin" && (
              <div
                style={{
                  marginTop: 20,
                  paddingTop: 16,
                  borderTop: "1px solid var(--border)",
                  textAlign: "center",
                  fontSize: 13.5,
                  color: "var(--text-secondary)",
                }}
              >
                New to SkillBridge?{" "}
                <Link to={`/register?role=${role}`} style={{ fontWeight: 700 }}>
                  Create a {role === "faculty" ? "Faculty" : "Student"} account
                </Link>
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
