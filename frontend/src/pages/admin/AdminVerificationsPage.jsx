import React, { useEffect, useState } from "react";
import { Check, X } from "lucide-react";
import { apiRequest } from "../../api";
import AppShell from "../../components/AppShell";

export default function AdminVerificationsPage() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectReason, setRejectReason] = useState("");
  const [previewUrl, setPreviewUrl] = useState(null);

  const load = async () => {
    setLoading(true);
    try {
      const data = await apiRequest("/api/admin/verifications");
      setItems(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleApprove = async (accountId) => {
    setError("");
    setMsg("");
    try {
      const res = await apiRequest(`/api/admin/verifications/${accountId}/approve`, { method: "POST" });
      setMsg(res.message);
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleReject = async (e) => {
    e.preventDefault();
    setError("");
    setMsg("");
    try {
      const res = await apiRequest(`/api/admin/verifications/${rejectTarget.account_id}/reject`, {
        method: "POST",
        body: { reason: rejectReason },
      });
      setRejectTarget(null);
      setRejectReason("");
      setMsg(res.message);
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <AppShell title="Verification Queue">
      {msg && <div className="alert alert-success">{msg}</div>}
      {error && <div className="alert alert-error">{error}</div>}

      {loading ? (
        <div className="card">Loading verification requests...</div>
      ) : items.length === 0 ? (
        <div className="empty-state">
          <h3 style={{ marginBottom: 6 }}>No pending verification requests</h3>
          <p style={{ margin: 0, fontSize: 14 }}>All student and faculty registrations have been reviewed.</p>
        </div>
      ) : (
        <div className="card table-wrap" style={{ padding: 0 }}>
          <table>
            <thead>
              <tr>
                <th>Role</th>
                <th>Name & Email</th>
                <th>College ID</th>
                <th>Academic Details</th>
                <th>ID Card</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.account_id}>
                  <td>
                    <span className={`badge ${item.role === "student" ? "badge-blue" : "badge-teal"}`}>
                      {item.role}
                    </span>
                  </td>
                  <td>
                    <strong>{item.full_name}</strong>
                    <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>{item.email}</div>
                  </td>
                  <td>
                    <code>{item.id_number}</code>
                  </td>
                  <td>
                    {item.role === "student" ? (
                      <span>
                        {item.degree_program} • {item.department} • {item.year_of_study}
                      </span>
                    ) : (
                      <span>{item.department || "—"}</span>
                    )}
                  </td>
                  <td>
                    {item.has_id_card_image ? (
                      <button
                        className="btn btn-secondary btn-sm"
                        onClick={() => setPreviewUrl(`/api/admin/verifications/${item.account_id}/id-card`)}
                      >
                        View ID Card
                      </button>
                    ) : (
                      <span style={{ color: "var(--text-muted)", fontSize: 12.5 }}>N/A</span>
                    )}
                  </td>
                  <td>
                    <div style={{ display: "flex", gap: 6 }}>
                      <button className="btn btn-primary btn-sm" onClick={() => handleApprove(item.account_id)}>
                        <Check size={14} />
                        Approve
                      </button>
                      <button
                        className="btn btn-danger-outline btn-sm"
                        onClick={() => setRejectTarget(item)}
                      >
                        <X size={14} />
                        Reject
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {previewUrl && (
        <div className="modal-backdrop" onClick={() => setPreviewUrl(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="card-header">
              <h3 style={{ fontSize: 17 }}>Uploaded College ID Card</h3>
              <button className="btn btn-secondary btn-sm" onClick={() => setPreviewUrl(null)}>
                Close
              </button>
            </div>
            <img src={previewUrl} alt="College ID Card" style={{ width: "100%", borderRadius: 8 }} />
          </div>
        </div>
      )}

      {rejectTarget && (
        <div className="modal-backdrop" onClick={() => setRejectTarget(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <h3 style={{ fontSize: 18, marginBottom: 6 }}>Reject Application</h3>
            <p style={{ fontSize: 13.5, color: "var(--text-muted)", marginTop: 0 }}>
              Provide a clear reason for {rejectTarget.full_name} ({rejectTarget.id_number}).
            </p>
            <form onSubmit={handleReject}>
              <div className="form-group">
                <label className="form-label">Rejection Reason *</label>
                <textarea
                  className="textarea"
                  required
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="e.g. Uploaded ID card image is blurry; please upload a clearer photo."
                />
              </div>
              <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
                <button type="button" className="btn btn-secondary" onClick={() => setRejectTarget(null)}>
                  Cancel
                </button>
                <button className="btn btn-danger">Confirm Rejection</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
