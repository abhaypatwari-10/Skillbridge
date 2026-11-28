import React, { useCallback, useEffect, useState } from "react";
import { Search } from "lucide-react";
import { apiRequest } from "../../api";
import AppShell from "../../components/AppShell";

export default function AdminAccountsPage() {
  const [accounts, setAccounts] = useState([]);
  const [q, setQ] = useState("");
  const [role, setRole] = useState("student");
  const [statusFilter, setStatusFilter] = useState("");
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");

  const [suspendTarget, setSuspendTarget] = useState(null);
  const [suspendReason, setSuspendReason] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set("q", q.trim());
      if (role) params.set("role", role);
      if (statusFilter) params.set("status_filter", statusFilter);
      const data = await apiRequest(`/api/admin/accounts?${params.toString()}`);
      setAccounts(data);
    } catch (err) {
      setError(err.message);
    }
  }, [q, role, statusFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const handleReactivate = async (accountId) => {
    setMsg("");
    try {
      const res = await apiRequest(`/api/admin/accounts/${accountId}/reactivate`, { method: "POST" });
      setMsg(res.message);
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleSuspend = async (e) => {
    e.preventDefault();
    setMsg("");
    try {
      const res = await apiRequest(`/api/admin/accounts/${suspendTarget.account_id}/suspend`, {
        method: "POST",
        body: { reason: suspendReason || null },
      });
      setSuspendTarget(null);
      setSuspendReason("");
      setMsg(res.message);
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  const badgeClass = (st) => {
    if (st === "approved") return "badge-green";
    if (st === "pending") return "badge-amber";
    if (st === "rejected") return "badge-red";
    return "badge-gray";
  };

  return (
    <AppShell title="Account Management">
      {msg && <div className="alert alert-success">{msg}</div>}
      {error && <div className="alert alert-error">{error}</div>}

      <div className="card" style={{ marginBottom: 18 }}>
        <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr 1fr", gap: 12 }}>
          <div style={{ position: "relative" }}>
            <Search size={15} style={{ position: "absolute", left: 11, top: 12, color: "var(--text-muted)" }} />
            <input
              className="input"
              style={{ paddingLeft: 34 }}
              placeholder="Search by name, email, ID, or department..."
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
          <select className="select" value={role} onChange={(e) => setRole(e.target.value)}>
            <option value="student">Students</option>
            <option value="faculty">Faculty</option>
            <option value="">All Roles</option>
          </select>
          <select className="select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">All Statuses</option>
            <option value="pending">Pending</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
            <option value="suspended">Suspended</option>
          </select>
        </div>
      </div>

      <div className="card table-wrap" style={{ padding: 0 }}>
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Email</th>
              <th>ID Number</th>
              <th>Department</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {accounts.map((acc) => (
              <tr key={acc.account_id}>
                <td><strong>{acc.full_name}</strong></td>
                <td>{acc.email}</td>
                <td><code>{acc.id_number}</code></td>
                <td>{acc.department || "—"}</td>
                <td>
                  <span className={`badge ${badgeClass(acc.status)}`}>{acc.status}</span>
                </td>
                <td>
                  {acc.status === "suspended" ? (
                    <button className="btn btn-secondary btn-sm" onClick={() => handleReactivate(acc.account_id)}>
                      Reactivate
                    </button>
                  ) : (
                    <button
                      className="btn btn-danger-outline btn-sm"
                      onClick={() => setSuspendTarget(acc)}
                    >
                      Suspend
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {accounts.length === 0 && (
              <tr>
                <td colSpan={6} style={{ textAlign: "center", color: "var(--text-muted)", padding: 28 }}>
                  No accounts match your search.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {suspendTarget && (
        <div className="modal-backdrop" onClick={() => setSuspendTarget(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <h3 style={{ fontSize: 18, marginBottom: 6 }}>Suspend Account</h3>
            <p style={{ fontSize: 13.5, color: "var(--text-secondary)", marginTop: 0 }}>
              Suspending <strong>{suspendTarget.full_name}</strong> permanently deletes all their posts and chat conversations for both participants.
            </p>
            <form onSubmit={handleSuspend}>
              <div className="form-group">
                <label className="form-label">Reason (Optional)</label>
                <textarea
                  className="textarea"
                  value={suspendReason}
                  onChange={(e) => setSuspendReason(e.target.value)}
                  placeholder="Leave blank to show the default suspension notice."
                />
              </div>
              <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
                <button type="button" className="btn btn-secondary" onClick={() => setSuspendTarget(null)}>
                  Cancel
                </button>
                <button className="btn btn-danger">Confirm Suspension</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
