import React, { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Calendar,
  Download,
  Edit2,
  ExternalLink,
  FileText,
  MessageSquare,
  Star,
  Trash2,
  X,
} from "lucide-react";
import { apiRequest } from "../../api";
import AppShell from "../../components/AppShell";
import { useAuth } from "../../context/AuthContext";

function formatSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function PostDetailPage() {
  const { postId } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [post, setPost] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [lightboxImg, setLightboxImg] = useState(null);

  const loadPost = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await apiRequest(`/api/posts/${postId}`);
      setPost(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [postId]);

  useEffect(() => {
    loadPost();
  }, [loadPost]);

  const handleStartChat = async () => {
    try {
      const conv = await apiRequest("/api/chat/conversations/start", {
        method: "POST",
        body: { target_account_id: post.author_id },
      });
      navigate(`/chat?conversation=${conv.id}`);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleStatusChange = async (newStatus) => {
    try {
      const updated = await apiRequest(`/api/posts/${post.id}/status`, {
        method: "PATCH",
        body: { status: newStatus },
      });
      setPost((prev) => ({ ...prev, status: updated.status }));
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDelete = async () => {
    if (!window.confirm("Delete this post permanently?")) return;
    try {
      await apiRequest(`/api/posts/${post.id}`, { method: "DELETE" });
      navigate("/student/opportunities");
    } catch (err) {
      setError(err.message);
    }
  };

  const isOwner = post && post.author_id === user?.id;
  const isProject = post?.post_type === "project_request";
  const images = (post?.attachments || []).filter((a) => a.media_kind === "image");
  const videos = (post?.attachments || []).filter((a) => a.media_kind === "video");
  const docs = (post?.attachments || []).filter((a) => a.media_kind === "document");

  return (
    <AppShell title="Opportunity Details">
      <div style={{ marginBottom: 16 }}>
        <button className="btn btn-secondary btn-sm" onClick={() => navigate("/student/opportunities")}>
          <ArrowLeft size={15} />
          Back to Browse Opportunities
        </button>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {loading ? (
        <div className="card">Loading post details...</div>
      ) : !post ? (
        <div className="empty-state">Post not found.</div>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 20, alignItems: "start" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            <div className="card">
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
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
                  <span style={{ fontSize: 13, color: "var(--text-muted)", display: "inline-flex", alignItems: "center", gap: 5 }}>
                    <Calendar size={14} />
                    Deadline: {post.deadline}
                  </span>
                )}
              </div>

              <h1 style={{ fontSize: 25, lineHeight: 1.25, marginBottom: 12 }}>{post.title}</h1>

              {post.description ? (
                <p style={{ fontSize: 15, color: "var(--text-secondary)", whiteSpace: "pre-line", margin: "0 0 16px" }}>
                  {post.description}
                </p>
              ) : (
                <p style={{ fontSize: 14, color: "var(--text-muted)", fontStyle: "italic", margin: "0 0 16px" }}>
                  No additional description provided.
                </p>
              )}

              <div>
                <div className="form-label">Required / Showcase Skills</div>
                <div className="tag-list">
                  {post.skills.map((sk) => (
                    <span key={sk} className="badge badge-blue">{sk}</span>
                  ))}
                </div>
              </div>
            </div>

            {(images.length > 0 || videos.length > 0) && (
              <div className="card">
                <h3 style={{ fontSize: 17, marginBottom: 14 }}>Media Gallery</h3>
                <div className="media-gallery-grid">
                  {images.map((img) => {
                    const url = `/api/posts/${post.id}/attachments/${img.id}`;
                    return (
                      <div key={img.id} className="media-tile">
                        <img
                          src={url}
                          alt={img.original_filename}
                          onClick={() => setLightboxImg({ url, name: img.original_filename })}
                        />
                        <div className="media-tile-footer">
                          <span className="media-tile-name" title={img.original_filename}>{img.original_filename}</span>
                          <a href={`${url}?download=true`} className="btn btn-secondary btn-sm" title="Download">
                            <Download size={13} />
                          </a>
                        </div>
                      </div>
                    );
                  })}

                  {videos.map((vid) => {
                    const url = `/api/posts/${post.id}/attachments/${vid.id}`;
                    return (
                      <div key={vid.id} className="media-tile" style={{ gridColumn: "span 1" }}>
                        <video controls preload="metadata" src={url} />
                        <div className="media-tile-footer">
                          <span className="media-tile-name" title={vid.original_filename}>{vid.original_filename}</span>
                          <a href={`${url}?download=true`} className="btn btn-secondary btn-sm" title="Download">
                            <Download size={13} />
                          </a>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {docs.length > 0 && (
              <div className="card">
                <h3 style={{ fontSize: 17, marginBottom: 12 }}>Documents</h3>
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {docs.map((doc) => (
                    <div
                      key={doc.id}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        padding: "10px 12px",
                        border: "1px solid var(--border)",
                        borderRadius: 9,
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                        <FileText size={18} color="var(--primary)" />
                        <div>
                          <div style={{ fontSize: 13.5, fontWeight: 600 }}>{doc.original_filename}</div>
                          <div style={{ fontSize: 12, color: "var(--text-muted)" }}>{formatSize(doc.file_size)}</div>
                        </div>
                      </div>
                      <a
                        href={`/api/posts/${post.id}/attachments/${doc.id}?download=true`}
                        className="btn btn-secondary btn-sm"
                      >
                        <Download size={14} />
                        Download
                      </a>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {post.portfolio_links?.length > 0 && (
              <div className="card">
                <h3 style={{ fontSize: 17, marginBottom: 12 }}>Portfolio & External Links</h3>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
                  {post.portfolio_links.map((link, idx) => (
                    <a
                      key={idx}
                      href={link.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-secondary"
                    >
                      <ExternalLink size={14} />
                      {link.label}
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div className="card">
              <div className="stat-label" style={{ marginBottom: 10 }}>Posted By</div>
              <h3 style={{ fontSize: 19, marginBottom: 4 }}>{post.author_name}</h3>
              <div style={{ fontSize: 13.5, color: "var(--text-secondary)", marginBottom: 10 }}>
                {[post.author_degree, post.author_department, post.author_year].filter(Boolean).join(" • ")}
              </div>

              {post.author_average_rating !== null && (
                <div style={{ marginBottom: 14 }}>
                  <span className="badge badge-amber">
                    <Star size={13} />
                    {post.author_average_rating} / 5 ({post.author_rating_count} ratings)
                  </span>
                </div>
              )}

              {!isOwner && user?.role === "student" && (
                <button className="btn btn-primary" style={{ width: "100%" }} onClick={handleStartChat}>
                  <MessageSquare size={16} />
                  Chat with {post.author_name}
                </button>
              )}

              {isOwner && (
                <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 10 }}>
                  <div>
                    <label className="form-label">Update Status</label>
                    <select
                      className="select"
                      value={post.status}
                      onChange={(e) => handleStatusChange(e.target.value)}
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
                  </div>

                  <button
                    className="btn btn-secondary"
                    onClick={() => navigate(`/student/post?edit=${post.id}`)}
                  >
                    <Edit2 size={15} />
                    Edit Post & Media
                  </button>
                  <button className="btn btn-danger-outline" onClick={handleDelete}>
                    <Trash2 size={15} />
                    Delete Post
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {lightboxImg && (
        <div className="lightbox-backdrop" onClick={() => setLightboxImg(null)}>
          <div className="lightbox-content" onClick={(e) => e.stopPropagation()}>
            <div style={{ width: "100%", display: "flex", justifyContent: "space-between", alignItems: "center", color: "#fff" }}>
              <span style={{ fontSize: 14, fontWeight: 600 }}>{lightboxImg.name}</span>
              <button className="btn btn-secondary btn-sm" onClick={() => setLightboxImg(null)}>
                <X size={15} />
                Close
              </button>
            </div>
            <img src={lightboxImg.url} alt={lightboxImg.name} />
          </div>
        </div>
      )}
    </AppShell>
  );
}
