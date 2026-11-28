import React, { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Calendar, Edit2, FileText, Film, Link2, MessageSquare, Search, Star, Trash2 } from "lucide-react";
import { apiRequest } from "../../api";
import AppShell from "../../components/AppShell";
import { useAuth } from "../../context/AuthContext";

export default function OpportunitiesPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [posts, setPosts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [skills, setSkills] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [q, setQ] = useState("");
  const [postType, setPostType] = useState("");
  const [category, setCategory] = useState("");
  const [selectedSkill, setSelectedSkill] = useState("");
  const [mineOnly, setMineOnly] = useState(false);

  const [ratingPost, setRatingPost] = useState(null);
  const [candidates, setCandidates] = useState([]);
  const [ratingLoading, setRatingLoading] = useState(false);
  const [ratingError, setRatingError] = useState("");

  const loadTaxonomy = async () => {
    try {
      const [cats, sks] = await Promise.all([
        apiRequest("/api/taxonomy/categories"),
        apiRequest("/api/taxonomy/skills"),
      ]);
      setCategories(cats);
      setSkills(sks);
    } catch {
      // ignore
    }
  };

  const loadPosts = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set("q", q.trim());
      if (postType) params.set("post_type", postType);
      if (category) params.set("category", category);
      if (selectedSkill) params.set("skills", selectedSkill);
      if (mineOnly) params.set("mine_only", "true");
      const data = await apiRequest(`/api/posts?${params.toString()}`);
      setPosts(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [q, postType, category, selectedSkill, mineOnly]);

  useEffect(() => {
    loadTaxonomy();
  }, []);

  useEffect(() => {
    loadPosts();
  }, [loadPosts]);

  const handleStartChat = async (authorId) => {
    try {
      const conv = await apiRequest("/api/chat/conversations/start", {
        method: "POST",
        body: { target_account_id: authorId },
      });
      navigate(`/chat?conversation=${conv.id}`);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleStatusChange = async (postId, newStatus) => {
    try {
      await apiRequest(`/api/posts/${postId}/status`, {
        method: "PATCH",
        body: { status: newStatus },
      });
      loadPosts();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDelete = async (postId) => {
    if (!window.confirm("Delete this post permanently?")) return;
    try {
      await apiRequest(`/api/posts/${postId}`, { method: "DELETE" });
      loadPosts();
    } catch (err) {
      setError(err.message);
    }
  };

  const openRatingModal = async (post) => {
    setRatingPost(post);
    setRatingLoading(true);
    setRatingError("");
    try {
      const data = await apiRequest(`/api/posts/${post.id}/rating-candidates`);
      setCandidates(data.candidates || []);
    } catch (err) {
      setRatingError(err.message);
    } finally {
      setRatingLoading(false);
    }
  };

  const submitRating = async (rateeId, stars) => {
    setRatingError("");
    try {
      await apiRequest(`/api/posts/${ratingPost.id}/ratings`, {
        method: "POST",
        body: { ratee_id: rateeId, stars },
      });
      const data = await apiRequest(`/api/posts/${ratingPost.id}/rating-candidates`);
      setCandidates(data.candidates || []);
    } catch (err) {
      setRatingError(err.message);
    }
  };

  return (
    <AppShell title="Browse Opportunities">
      <div className="card" style={{ marginBottom: 20 }}>
        <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr 1fr 1fr auto", gap: 12, alignItems: "end" }}>
          <div>
            <label className="form-label">Search</label>
            <div style={{ position: "relative" }}>
              <Search size={15} style={{ position: "absolute", left: 11, top: 12, color: "var(--text-muted)" }} />
              <input
                className="input"
                style={{ paddingLeft: 34 }}
                placeholder="Keywords, title, skills..."
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label className="form-label">Post Type</label>
            <select className="select" value={postType} onChange={(e) => setPostType(e.target.value)}>
              <option value="">All Types</option>
              <option value="service_offer">Service Offers</option>
              <option value="project_request">Project Requests</option>
            </select>
          </div>

          <div>
            <label className="form-label">Category</label>
            <select className="select" value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="">All Categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.name}>{c.name}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="form-label">Skill</label>
            <select className="select" value={selectedSkill} onChange={(e) => setSelectedSkill(e.target.value)}>
              <option value="">All Skills</option>
              {skills.map((s) => (
                <option key={s.id} value={s.name}>{s.name}</option>
              ))}
            </select>
          </div>

          <label style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 13.5, fontWeight: 600, height: 39, cursor: "pointer" }}>
            <input type="checkbox" checked={mineOnly} onChange={(e) => setMineOnly(e.target.checked)} />
            My Posts
          </label>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {loading ? (
        <div className="card">Loading opportunities...</div>
      ) : posts.length === 0 ? (
        <div className="empty-state">
          <h3 style={{ marginBottom: 6 }}>No opportunities match your filters</h3>
          <p style={{ margin: 0, fontSize: 14 }}>Try clearing filters or post a new service or project request.</p>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          {posts.map((post) => {
            const isOwner = post.author_id === user?.id;
            const isProject = post.post_type === "project_request";
            const images = (post.attachments || []).filter((a) => a.media_kind === "image");
            const videos = (post.attachments || []).filter((a) => a.media_kind === "video");
            const docs = (post.attachments || []).filter((a) => a.media_kind === "document");
            const linksCount = (post.portfolio_links || []).length;
            const hasMediaOrLinks = images.length > 0 || videos.length > 0 || docs.length > 0 || linksCount > 0;

            return (
              <div key={post.id} className="card card-interactive">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 18 }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8, flexWrap: "wrap" }}>
                      <span className={`badge ${isProject ? "badge-blue" : "badge-teal"}`}>
                        {isProject ? "Project Request" : "Service Offer"}
                      </span>
                      <span className="badge badge-gray">{post.category}</span>
                      <span
                        className={`badge ${
                          post.status === "open"
                            ? "badge-green"
                            : post.status === "in_progress"
                            ? "badge-amber"
                            : "badge-gray"
                        }`}
                      >
                        {post.status.replace("_", " ").toUpperCase()}
                      </span>
                      {post.deadline && (
                        <span style={{ fontSize: 12.5, color: "var(--text-muted)", display: "inline-flex", alignItems: "center", gap: 4 }}>
                          <Calendar size={13} />
                          Due {post.deadline}
                        </span>
                      )}
                    </div>

                    <h3
                      style={{ fontSize: 18, marginBottom: 6, cursor: "pointer", color: "var(--text)" }}
                      onClick={() => navigate(`/student/posts/${post.id}`)}
                    >
                      {post.title}
                    </h3>
                    {post.description && (
                      <p style={{ margin: "0 0 12px", color: "var(--text-secondary)", fontSize: 14, whiteSpace: "pre-line" }}>
                        {post.description.length > 220 ? `${post.description.slice(0, 220)}...` : post.description}
                      </p>
                    )}

                    <div className="tag-list">
                      {post.skills.map((sk) => (
                        <span key={sk} className="badge badge-gray">{sk}</span>
                      ))}
                    </div>

                    {hasMediaOrLinks && (
                      <div className="media-preview-strip">
                        {images.slice(0, 3).map((img) => (
                          <img
                            key={img.id}
                            src={`/api/posts/${post.id}/attachments/${img.id}`}
                            alt={img.original_filename}
                            className="media-thumb-mini"
                            onClick={() => navigate(`/student/posts/${post.id}`)}
                            style={{ cursor: "pointer" }}
                          />
                        ))}
                        {images.length > 3 && (
                          <span className="badge badge-gray">+{images.length - 3} more photos</span>
                        )}
                        {videos.length > 0 && (
                          <span className="badge badge-blue">
                            <Film size={12} />
                            {videos.length} video{videos.length > 1 ? "s" : ""}
                          </span>
                        )}
                        {docs.length > 0 && (
                          <span className="badge badge-gray">
                            <FileText size={12} />
                            {docs.length} doc{docs.length > 1 ? "s" : ""}
                          </span>
                        )}
                        {linksCount > 0 && (
                          <span className="badge badge-teal">
                            <Link2 size={12} />
                            {linksCount} link{linksCount > 1 ? "s" : ""}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 8, minWidth: 205 }}>
                    <div style={{ textAlign: "right" }}>
                      <div style={{ fontSize: 13.5, fontWeight: 600 }}>{post.author_name}</div>
                      <div style={{ fontSize: 12, color: "var(--text-muted)" }}>{post.author_department}</div>
                    </div>

                    <div style={{ display: "flex", gap: 8 }}>
                      <button
                        className="btn btn-secondary btn-sm"
                        onClick={() => navigate(`/student/posts/${post.id}`)}
                      >
                        View Details
                      </button>
                      {!isOwner && (
                        <button className="btn btn-primary btn-sm" onClick={() => handleStartChat(post.author_id)}>
                          <MessageSquare size={14} />
                          Chat
                        </button>
                      )}
                    </div>

                    {!isOwner && isProject && post.status === "completed" && (
                      <button className="btn btn-secondary btn-sm" onClick={() => openRatingModal(post)}>
                        <Star size={14} />
                        Rate Collaborator
                      </button>
                    )}

                    {isOwner && (
                      <div style={{ display: "flex", flexDirection: "column", gap: 6, alignItems: "flex-end" }}>
                        <select
                          className="select"
                          style={{ padding: "5px 8px", fontSize: 12.5, width: "auto" }}
                          value={post.status}
                          onChange={(e) => handleStatusChange(post.id, e.target.value)}
                        >
                          {isProject ? (
                            <>
                              <option value="open">Open</option>
                              <option value="in_progress">In Progress</option>
                              <option value="completed">Completed</option>
                            </>
                          ) : (
                            <>
                              <option value="open">Open</option>
                              <option value="closed">Closed</option>
                            </>
                          )}
                        </select>

                        <div style={{ display: "flex", gap: 6 }}>
                          {isProject && post.status === "completed" && (
                            <button className="btn btn-secondary btn-sm" onClick={() => openRatingModal(post)}>
                              <Star size={13} />
                              Rate
                            </button>
                          )}
                          <button
                            className="btn btn-secondary btn-sm"
                            onClick={() => navigate(`/student/post?edit=${post.id}`)}
                          >
                            <Edit2 size={13} />
                            Edit
                          </button>
                          <button className="btn btn-danger-outline btn-sm" onClick={() => handleDelete(post.id)}>
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {ratingPost && (
        <div className="modal-backdrop" onClick={() => setRatingPost(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="card-header">
              <div>
                <h3 style={{ fontSize: 18 }}>Rate Project Collaborator</h3>
                <p style={{ margin: "3px 0 0", fontSize: 13, color: "var(--text-muted)" }}>{ratingPost.title}</p>
              </div>
              <button className="btn btn-secondary btn-sm" onClick={() => setRatingPost(null)}>
                Close
              </button>
            </div>

            {ratingError && <div className="alert alert-error">{ratingError}</div>}

            {ratingLoading ? (
              <p>Loading participants...</p>
            ) : candidates.length === 0 ? (
              <p style={{ color: "var(--text-muted)", fontSize: 14 }}>
                No eligible student collaborators found in chat for this completed project.
              </p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                {candidates.map((c) => (
                  <div
                    key={c.account_id}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      padding: 12,
                      border: "1px solid var(--border)",
                      borderRadius: 10,
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 600 }}>{c.full_name}</div>
                      <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>{c.department}</div>
                    </div>

                    {c.already_rated_stars ? (
                      <span className="badge badge-green">Rated {c.already_rated_stars} / 5 ★</span>
                    ) : (
                      <div style={{ display: "flex", gap: 4 }}>
                        {[1, 2, 3, 4, 5].map((star) => (
                          <button
                            key={star}
                            className="btn btn-secondary btn-sm"
                            onClick={() => submitRating(c.account_id, star)}
                            title={`Rate ${star} star${star > 1 ? "s" : ""}`}
                          >
                            {star}★
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </AppShell>
  );
}
