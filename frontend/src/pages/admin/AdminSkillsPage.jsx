import React, { useEffect, useState } from "react";
import { Edit2, Trash2 } from "lucide-react";
import { apiRequest } from "../../api";
import AppShell from "../../components/AppShell";

export default function AdminSkillsPage() {
  const [skills, setSkills] = useState([]);
  const [editingId, setEditingId] = useState(null);
  const [editName, setEditName] = useState("");
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");

  const load = async () => {
    try {
      const data = await apiRequest("/api/admin/skills");
      setSkills(data);
    } catch (err) {
      setError(err.message);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleRename = async (id) => {
    setError("");
    setMsg("");
    try {
      await apiRequest(`/api/admin/skills/${id}`, {
        method: "PUT",
        body: { name: editName },
      });
      setEditingId(null);
      setMsg("Skill renamed.");
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDelete = async (id, name) => {
    if (!window.confirm(`Remove skill "${name}" from the shared list and all profiles/posts?`)) return;
    setError("");
    setMsg("");
    try {
      await apiRequest(`/api/admin/skills/${id}`, { method: "DELETE" });
      setMsg("Skill removed.");
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <AppShell title="Skill List Management">
      {msg && <div className="alert alert-success">{msg}</div>}
      {error && <div className="alert alert-error">{error}</div>}

      <div className="card" style={{ maxWidth: 680 }}>
        <p style={{ fontSize: 13.5, color: "var(--text-muted)", marginTop: 0 }}>
          Rename or remove skills from the shared suggestion list. Category names are student-created and not editable here.
        </p>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Skill Name</th>
                <th style={{ width: 190 }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {skills.map((s) => (
                <tr key={s.id}>
                  <td>
                    {editingId === s.id ? (
                      <div style={{ display: "flex", gap: 8 }}>
                        <input className="input" value={editName} onChange={(e) => setEditName(e.target.value)} />
                        <button className="btn btn-primary btn-sm" onClick={() => handleRename(s.id)}>
                          Save
                        </button>
                        <button className="btn btn-secondary btn-sm" onClick={() => setEditingId(null)}>
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <strong>{s.name}</strong>
                    )}
                  </td>
                  <td>
                    <div style={{ display: "flex", gap: 6 }}>
                      <button
                        className="btn btn-secondary btn-sm"
                        onClick={() => {
                          setEditingId(s.id);
                          setEditName(s.name);
                        }}
                      >
                        <Edit2 size={13} />
                        Rename
                      </button>
                      <button className="btn btn-danger-outline btn-sm" onClick={() => handleDelete(s.id, s.name)}>
                        <Trash2 size={13} />
                        Remove
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </AppShell>
  );
}
