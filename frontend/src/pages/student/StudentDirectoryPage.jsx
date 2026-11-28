import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ExternalLink, Mail, MessageSquare, Search, Star } from "lucide-react";
import { apiRequest } from "../../api";
import AppShell from "../../components/AppShell";
import { useAuth } from "../../context/AuthContext";

export default function StudentDirectoryPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [q, setQ] = useState("");
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedProfile, setSelectedProfile] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams();
    if (q.trim()) params.set("q", q.trim());
    apiRequest(`/api/profiles/students?${params.toString()}`)
      .then(setStudents)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [q]);

  const openProfile = async (accountId) => {
    try {
      const detail = await apiRequest(`/api/profiles/students/${accountId}`);
      setSelectedProfile(detail);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleStartChat = async (targetId) => {
    try {
      const conv = await apiRequest("/api/chat/conversations/start", {
        method: "POST",
        body: { target_account_id: targetId },
      });
      navigate(`/chat?conversation=${conv.id}`);
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <AppShell title={user?.role === "faculty" ? "Browse Verified Students" : "Student Directory"}>
      <div className="card" style={{ marginBottom: 20 }}>
        <div style={{ position: "relative", maxWidth: 460 }}>
          <Search size={16} style={{ position: "absolute", left: 12, top: 12, color: "var(--text-muted)" }} />
          <input
            className="input"
            style={{ paddingLeft: 36 }}
            placeholder="Search students by name, skill, department, or bio..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {loading ? (
        <div className="card">Loading directory...</div>
      ) : students.length === 0 ? (
        <div className="empty-state">
          <h3 style={{ marginBottom: 6 }}>No students found</h3>
          <p style={{ margin: 0, fontSize: 14 }}>Try a different search keyword.</p>
        </div>
      ) : (
        <div className="grid-3">
          {students.map((st) => (
            <div key={st.account_id} className="card" style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 12 }}>
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
                  <h3 style={{ fontSize: 17 }}>{st.full_name}</h3>
                  {st.average_rating !== null && (
                    <span className="badge badge-amber">
                      <Star size={12} />
                      {st.average_rating} ({st.rating_count})
                    </span>
                  )}
                </div>
                <div style={{ fontSize: 13, color: "var(--text-muted)", marginTop: 3 }}>
                  {st.degree_program} • {st.department} • {st.year_of_study}
                </div>
                {st.bio && (
                  <p style={{ fontSize: 13.5, color: "var(--text-secondary)", margin: "10px 0" }}>
                    {st.bio.length > 110 ? `${st.bio.slice(0, 110)}...` : st.bio}
                  </p>
                )}
                <div className="tag-list" style={{ marginTop: 8 }}>
                  {st.skills.map((sk) => (
                    <span key={sk} className="badge badge-gray">{sk}</span>
                  ))}
                </div>
              </div>

              <div style={{ display: "flex", gap: 8, paddingTop: 10, borderTop: "1px solid var(--border)" }}>
                <button className="btn btn-secondary btn-sm" style={{ flex: 1 }} onClick={() => openProfile(st.account_id)}>
                  View Profile
                </button>
                {st.account_id !== user?.id && (
                  <button className="btn btn-primary btn-sm" onClick={() => handleStartChat(st.account_id)}>
                    <MessageSquare size={14} />
                    Chat
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {selectedProfile && (
        <div className="modal-backdrop" onClick={() => setSelectedProfile(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 640 }}>
            <div className="card-header">
              <div>
                <h2 style={{ fontSize: 21 }}>{selectedProfile.full_name}</h2>
                <div style={{ fontSize: 13.5, color: "var(--text-muted)", marginTop: 2 }}>
                  {selectedProfile.degree_program} • {selectedProfile.department} • {selectedProfile.year_of_study}
                </div>
              </div>
              <button className="btn btn-secondary btn-sm" onClick={() => setSelectedProfile(null)}>
                Close
              </button>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 14, flexWrap: "wrap" }}>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13.5, color: "var(--text-secondary)" }}>
                <Mail size={14} />
                {selectedProfile.email}
              </span>
              {selectedProfile.average_rating !== null && (
                <span className="badge badge-amber">
                  <Star size={12} />
                  {selectedProfile.average_rating} / 5 ({selectedProfile.rating_count} ratings)
                </span>
              )}
            </div>

            {selectedProfile.bio && (
              <p style={{ fontSize: 14, color: "var(--text-secondary)", marginBottom: 14 }}>{selectedProfile.bio}</p>
            )}

            <div style={{ marginBottom: 14 }}>
              <div className="form-label">Skills</div>
              <div className="tag-list">
                {selectedProfile.skills.length > 0 ? (
                  selectedProfile.skills.map((sk) => (
                    <span key={sk} className="badge badge-blue">{sk}</span>
                  ))
                ) : (
                  <span style={{ fontSize: 13, color: "var(--text-muted)" }}>No skills listed yet.</span>
                )}
              </div>
            </div>

            {selectedProfile.portfolio_links?.length > 0 && (
              <div style={{ marginBottom: 16 }}>
                <div className="form-label">Portfolio Links</div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                  {selectedProfile.portfolio_links.map((link, idx) => (
                    <a
                      key={idx}
                      href={link.url}
                      target="_blank"
                      rel="noreferrer"
                      className="btn btn-secondary btn-sm"
                    >
                      <ExternalLink size={13} />
                      {link.label}
                    </a>
                  ))}
                </div>
              </div>
            )}

            {selectedProfile.account_id !== user?.id && (
              <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 12 }}>
                <button className="btn btn-primary" onClick={() => handleStartChat(selectedProfile.account_id)}>
                  <MessageSquare size={15} />
                  Message {selectedProfile.full_name}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </AppShell>
  );
}
