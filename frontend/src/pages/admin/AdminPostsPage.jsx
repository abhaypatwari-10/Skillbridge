import React, { useCallback, useEffect, useState } from "react";
import { Eye, EyeOff, Search, Trash2 } from "lucide-react";
import { apiRequest } from "../../api";
import AppShell from "../../components/AppShell";

export default function AdminPostsPage() {
  const [posts, setPosts] = useState([]);
  const [q, setQ] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set("q", q.trim());
      const data = await apiRequest(`/api/admin/posts?${params.toString()}`);
      setPosts(data);
    } catch (err) {
      setError(err.message);
    }
  }, [q]);

  useEffect(() => {
    load();
  }, [load]);

  const handleToggleHide = async (postId) => {
    try {
      await apiRequest(`/api/admin/posts/${postId}/hide`, { method: "POST" });
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleRemove = async (postId) => {
    if (!window.confirm("Permanently remove this post?")) return;
    try {
      await apiRequest(`/api/admin/posts/${postId}`, { method: "DELETE" });
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <AppShell title="All Posts Management">
      {error && <div className="alert alert-error">{error}</div>}

      <div className="card" style={{ marginBottom: 18 }}>
        <div style={{ position: "relative", maxWidth: 440 }}>
          <Search size={15} style={{ position: "absolute", left: 11, top: 12, color: "var(--text-muted)" }} />
          <input
            className="input"
            style={{ paddingLeft: 34 }}
            placeholder="Search posts by title, description, or category..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
      </div>

      <div className="card table-wrap" style={{ padding: 0 }}>
        <table>
          <thead>
            <tr>
              <th>Title</th>
              <th>Author</th>
              <th>Type & Category</th>
              <th>Status</th>
              <th>Visibility</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {posts.map((p) => (
              <tr key={p.id}>
                <td>
                  <strong>{p.title}</strong>
                  <div className="tag-list" style={{ marginTop: 4 }}>
                    {p.skills.map((sk) => (
                      <span key={sk} className="badge badge-gray" style={{ fontSize: 11 }}>{sk}</span>
                    ))}
                  </div>
                </td>
                <td>{p.author_name}</td>
                <td>
                  <span className={`badge ${p.post_type === "project_request" ? "badge-blue" : "badge-teal"}`}>
                    {p.post_type === "project_request" ? "Project" : "Service"}
                  </span>{" "}
                  <span style={{ fontSize: 12.5, color: "var(--text-muted)" }}>{p.category}</span>
                </td>
                <td>{p.status}</td>
                <td>
                  <span className={`badge ${p.is_hidden ? "badge-red" : "badge-green"}`}>
                    {p.is_hidden ? "Hidden" : "Visible"}
                  </span>
                </td>
                <td>
                  <div style={{ display: "flex", gap: 6 }}>
                    <button className="btn btn-secondary btn-sm" onClick={() => handleToggleHide(p.id)}>
                      {p.is_hidden ? <Eye size={13} /> : <EyeOff size={13} />}
                      {p.is_hidden ? "Unhide" : "Hide"}
                    </button>
                    <button className="btn btn-danger-outline btn-sm" onClick={() => handleRemove(p.id)}>
                      <Trash2 size={13} />
                      Remove
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {posts.length === 0 && (
              <tr>
                <td colSpan={6} style={{ textAlign: "center", color: "var(--text-muted)", padding: 28 }}>
                  No posts found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </AppShell>
  );
}
