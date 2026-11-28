import React, { useEffect, useState } from "react";
import { Paperclip } from "lucide-react";
import { apiRequest } from "../../api";
import AppShell from "../../components/AppShell";

export default function AdminReportsPage() {
  const [reports, setReports] = useState([]);
  const [selected, setSelected] = useState(null);
  const [suspendReason, setSuspendReason] = useState("");
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");

  const load = async () => {
    try {
      const data = await apiRequest("/api/admin/reports");
      setReports(data);
    } catch (err) {
      setError(err.message);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const openDetail = async (id) => {
    try {
      const data = await apiRequest(`/api/admin/reports/${id}`);
      setSelected(data);
      setSuspendReason("");
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDismiss = async () => {
    try {
      await apiRequest(`/api/admin/reports/${selected.id}/dismiss`, { method: "POST" });
      setSelected(null);
      setMsg("Report dismissed.");
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleSuspend = async () => {
    if (!window.confirm("Suspend this reported student? This permanently deletes their posts and chats.")) return;
    try {
      await apiRequest(`/api/admin/reports/${selected.id}/suspend`, {
        method: "POST",
        body: { reason: suspendReason || null },
      });
      setSelected(null);
      setMsg("Reported student suspended and report resolved.");
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <AppShell title="Chat Reports">
      {msg && <div className="alert alert-success">{msg}</div>}
      {error && <div className="alert alert-error">{error}</div>}

      <div className="card table-wrap" style={{ padding: 0 }}>
        <table>
          <thead>
            <tr>
              <th>Report ID</th>
              <th>Reporter</th>
              <th>Reported User</th>
              <th>Reason</th>
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {reports.map((r) => (
              <tr key={r.id}>
                <td>#{r.id}</td>
                <td>{r.reporter?.full_name || "Unknown"}</td>
                <td><strong>{r.reported_user?.full_name || "Unknown"}</strong></td>
                <td>{r.reason_category}</td>
                <td>
                  <span
                    className={`badge ${
                      r.status === "pending"
                        ? "badge-amber"
                        : r.status === "dismissed"
                        ? "badge-gray"
                        : "badge-red"
                    }`}
                  >
                    {r.status}
                  </span>
                </td>
                <td>
                  <button className="btn btn-secondary btn-sm" onClick={() => openDetail(r.id)}>
                    Review Snapshot
                  </button>
                </td>
              </tr>
            ))}
            {reports.length === 0 && (
              <tr>
                <td colSpan={6} style={{ textAlign: "center", color: "var(--text-muted)", padding: 28 }}>
                  No chat reports submitted.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {selected && (
        <div className="modal-backdrop" onClick={() => setSelected(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 740 }}>
            <div className="card-header">
              <div>
                <h3 style={{ fontSize: 18 }}>Chat Report #{selected.id}</h3>
                <div style={{ fontSize: 13, color: "var(--text-muted)" }}>
                  {selected.reason_category} {selected.reason_details ? `— ${selected.reason_details}` : ""}
                </div>
              </div>
              <button className="btn btn-secondary btn-sm" onClick={() => setSelected(null)}>
                Close
              </button>
            </div>

            <div className="grid-2" style={{ marginBottom: 16 }}>
              <div className="card" style={{ padding: 12, background: "var(--surface-muted)" }}>
                <div className="stat-label">Reporter</div>
                <strong>{selected.reporter?.full_name}</strong>
                <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                  {selected.reporter?.email} • {selected.reporter?.department}
                </div>
              </div>
              <div className="card" style={{ padding: 12, background: "var(--danger-soft)", borderColor: "#fecaca" }}>
                <div className="stat-label">Reported Account</div>
                <strong>{selected.reported_user?.full_name}</strong>
                <div style={{ fontSize: 12.5, color: "var(--text-secondary)" }}>
                  {selected.reported_user?.email} • {selected.reported_user?.department}
                </div>
              </div>
            </div>

            <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>
              Retained Conversation Snapshot
            </div>
            <div
              style={{
                maxHeight: 280,
                overflowY: "auto",
                border: "1px solid var(--border)",
                borderRadius: 10,
                padding: 12,
                background: "#f8fafc",
                display: "flex",
                flexDirection: "column",
                gap: 8,
                marginBottom: 16,
              }}
            >
              {selected.snapshot_messages.map((m) => {
                const isTarget = selected.reported_message_id === m.id;
                const senderName =
                  m.sender_id === selected.reporter?.account_id
                    ? selected.reporter?.full_name
                    : selected.reported_user?.full_name;
                return (
                  <div
                    key={m.id}
                    style={{
                      padding: 10,
                      borderRadius: 8,
                      background: isTarget ? "#fef2f2" : "#fff",
                      border: isTarget ? "1px solid #fca5a5" : "1px solid var(--border)",
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 4 }}>
                      <strong>{senderName}</strong>
                      <span style={{ color: "var(--text-muted)" }}>
                        {isTarget ? "REPORTED MESSAGE • " : ""}
                        {new Date(m.created_at).toLocaleString()}
                      </span>
                    </div>
                    <div style={{ fontSize: 13.5 }}>{m.content}</div>
                    {m.attachments?.length > 0 && (
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 6 }}>
                        {m.attachments.map((att) => (
                          <a
                            key={att.id}
                            href={`/api/chat/attachments/${att.id}`}
                            target="_blank"
                            rel="noreferrer"
                            className="btn btn-secondary btn-sm"
                          >
                            <Paperclip size={12} />
                            {att.original_filename}
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {selected.status === "pending" && (
              <div>
                <div className="form-group">
                  <label className="form-label">Suspension Reason (Optional, only if suspending)</label>
                  <input
                    className="input"
                    value={suspendReason}
                    onChange={(e) => setSuspendReason(e.target.value)}
                    placeholder="Optional reason shown to the suspended user..."
                  />
                </div>
                <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
                  <button className="btn btn-secondary" onClick={handleDismiss}>
                    Dismiss Report
                  </button>
                  <button className="btn btn-danger" onClick={handleSuspend}>
                    Suspend Reported Student
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </AppShell>
  );
}
