import React, { useEffect, useState } from "react";
import { Plus, Trash2, X } from "lucide-react";
import { apiRequest } from "../../api";
import AppShell from "../../components/AppShell";
import { useAuth } from "../../context/AuthContext";

export default function StudentProfilePage() {
  const { user, refreshUser, logout } = useAuth();
  const p = user?.profile || {};

  const [fullName, setFullName] = useState(p.full_name || "");
  const [department, setDepartment] = useState(p.department || "");
  const [degreeProgram, setDegreeProgram] = useState(p.degree_program || "");
  const [yearOfStudy, setYearOfStudy] = useState(p.year_of_study || "1st Year");
  const [bio, setBio] = useState(p.bio || "");
  const [skills, setSkills] = useState(p.skills || []);
  const [skillInput, setSkillInput] = useState("");
  const [portfolioLinks, setPortfolioLinks] = useState(p.portfolio_links || []);
  const [suggestedSkills, setSuggestedSkills] = useState([]);

  // Email change
  const [newEmail, setNewEmail] = useState(user?.email || "");
  const [emailPassword, setEmailPassword] = useState("");

  // Account deletion
  const [deletePassword, setDeletePassword] = useState("");

  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    apiRequest("/api/taxonomy/skills").then(setSuggestedSkills).catch(() => {});
  }, []);

  const addSkill = (val) => {
    const cleaned = val.trim();
    if (!cleaned) return;
    if (!skills.some((s) => s.toLowerCase() === cleaned.toLowerCase())) {
      setSkills([...skills, cleaned]);
    }
    setSkillInput("");
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setMsg("");
    setError("");
    try {
      await apiRequest("/api/profiles/me", {
        method: "PUT",
        body: {
          full_name: fullName,
          department,
          degree_program: degreeProgram,
          year_of_study: yearOfStudy,
          bio,
          skills,
          portfolio_links: portfolioLinks.filter((l) => l.label.trim() && l.url.trim()),
        },
      });
      await refreshUser();
      setMsg("Profile updated successfully.");
    } catch (err) {
      setError(err.message);
    }
  };

  const handleChangeEmail = async (e) => {
    e.preventDefault();
    setMsg("");
    setError("");
    try {
      const res = await apiRequest("/api/profiles/me/email", {
        method: "PUT",
        body: { new_email: newEmail, current_password: emailPassword },
      });
      setEmailPassword("");
      await refreshUser();
      setMsg(res.message);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDeleteAccount = async (e) => {
    e.preventDefault();
    if (!window.confirm("This will permanently delete your profile, posts, chats, and ratings. Continue?")) {
      return;
    }
    setError("");
    try {
      await apiRequest("/api/profiles/me", {
        method: "DELETE",
        body: { current_password: deletePassword },
      });
      await logout();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <AppShell title="View / Edit Profile">
      {msg && <div className="alert alert-success">{msg}</div>}
      {error && <div className="alert alert-error">{error}</div>}

      <div className="grid-2" style={{ alignItems: "start" }}>
        <div className="card">
          <div className="card-header">
            <h3 style={{ fontSize: 17 }}>Student Profile</h3>
            <span className="badge badge-green">Verified Student</span>
          </div>

          <form onSubmit={handleSaveProfile}>
            <div className="grid-2">
              <div className="form-group">
                <label className="form-label">Student ID (Locked)</label>
                <input className="input" value={p.student_id_number || ""} disabled />
              </div>
              <div className="form-group">
                <label className="form-label">Verification Status (Locked)</label>
                <input className="input" value="Approved" disabled />
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Full Name *</label>
              <input className="input" required value={fullName} onChange={(e) => setFullName(e.target.value)} />
            </div>

            <div className="grid-2">
              <div className="form-group">
                <label className="form-label">Department *</label>
                <input className="input" required value={department} onChange={(e) => setDepartment(e.target.value)} />
              </div>
              <div className="form-group">
                <label className="form-label">Degree / Program *</label>
                <input className="input" required value={degreeProgram} onChange={(e) => setDegreeProgram(e.target.value)} />
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Current Year of Study *</label>
              <select className="select" value={yearOfStudy} onChange={(e) => setYearOfStudy(e.target.value)}>
                <option value="1st Year">1st Year</option>
                <option value="2nd Year">2nd Year</option>
                <option value="3rd Year">3rd Year</option>
                <option value="4th Year">4th Year</option>
                <option value="Postgraduate">Postgraduate</option>
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">Short Bio</label>
              <textarea className="textarea" value={bio} onChange={(e) => setBio(e.target.value)} />
            </div>

            <div className="form-group">
              <label className="form-label">Skills</label>
              <div style={{ display: "flex", gap: 8, marginBottom: 8 }}>
                <input
                  className="input"
                  list="profile-skill-suggestions"
                  value={skillInput}
                  onChange={(e) => setSkillInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addSkill(skillInput);
                    }
                  }}
                  placeholder="Add or type a custom skill"
                />
                <datalist id="profile-skill-suggestions">
                  {suggestedSkills.map((s) => (
                    <option key={s.id} value={s.name} />
                  ))}
                </datalist>
                <button type="button" className="btn btn-secondary" onClick={() => addSkill(skillInput)}>
                  <Plus size={15} />
                  Add
                </button>
              </div>
              <div className="tag-list">
                {skills.map((sk) => (
                  <span key={sk} className="badge badge-blue">
                    {sk}
                    <button
                      type="button"
                      onClick={() => setSkills(skills.filter((x) => x !== sk))}
                      style={{ background: "none", border: "none", cursor: "pointer", padding: 0, display: "inline-flex" }}
                    >
                      <X size={13} />
                    </button>
                  </span>
                ))}
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Portfolio Links</label>
              {portfolioLinks.map((link, idx) => (
                <div key={idx} style={{ display: "flex", gap: 8, marginBottom: 8 }}>
                  <input
                    className="input"
                    placeholder="Label (e.g. GitHub)"
                    value={link.label}
                    onChange={(e) => {
                      const next = [...portfolioLinks];
                      next[idx] = { ...next[idx], label: e.target.value };
                      setPortfolioLinks(next);
                    }}
                  />
                  <input
                    className="input"
                    placeholder="https://..."
                    value={link.url}
                    onChange={(e) => {
                      const next = [...portfolioLinks];
                      next[idx] = { ...next[idx], url: e.target.value };
                      setPortfolioLinks(next);
                    }}
                  />
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setPortfolioLinks(portfolioLinks.filter((_, i) => i !== idx))}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setPortfolioLinks([...portfolioLinks, { label: "", url: "" }])}
              >
                <Plus size={14} />
                Add Link
              </button>
            </div>

            <button className="btn btn-primary" style={{ width: "100%" }}>
              Save Profile
            </button>
          </form>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div className="card">
            <h3 style={{ fontSize: 17, marginBottom: 12 }}>Change Login Email</h3>
            <form onSubmit={handleChangeEmail}>
              <div className="form-group">
                <label className="form-label">New Email Address</label>
                <input className="input" type="email" required value={newEmail} onChange={(e) => setNewEmail(e.target.value)} />
              </div>
              <div className="form-group">
                <label className="form-label">Current Password *</label>
                <input
                  className="input"
                  type="password"
                  required
                  value={emailPassword}
                  onChange={(e) => setEmailPassword(e.target.value)}
                />
              </div>
              <button className="btn btn-secondary">Update Email</button>
            </form>
          </div>

          <div className="card" style={{ borderColor: "#fecaca" }}>
            <h3 style={{ fontSize: 17, color: "var(--danger)", marginBottom: 8 }}>Delete Account</h3>
            <p style={{ fontSize: 13.5, color: "var(--text-secondary)", marginTop: 0 }}>
              Permanently deletes your profile, posts, chat conversations (for both participants), and ratings.
              You may re-register later with the same student ID and email, subject to verification again.
            </p>
            <form onSubmit={handleDeleteAccount}>
              <div className="form-group">
                <label className="form-label">Confirm Current Password *</label>
                <input
                  className="input"
                  type="password"
                  required
                  value={deletePassword}
                  onChange={(e) => setDeletePassword(e.target.value)}
                />
              </div>
              <button className="btn btn-danger">Permanently Delete My Account</button>
            </form>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
