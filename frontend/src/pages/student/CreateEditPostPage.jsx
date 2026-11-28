import React, { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { FileText, Film, Image as ImageIcon, Link2, Plus, Trash2, X } from "lucide-react";
import { apiRequest } from "../../api";
import AppShell from "../../components/AppShell";

const IMAGE_EXTS = new Set(["png", "jpg", "jpeg", "webp", "gif"]);
const VIDEO_EXTS = new Set(["mp4", "webm", "mov"]);
const DOC_EXTS = new Set(["pdf", "doc", "docx", "ppt", "pptx"]);
const MAX_OTHER_MB = 25;
const MAX_VIDEO_MB = 100;

function validatePostFiles(selectedFiles) {
  for (const file of selectedFiles) {
    const ext = (file.name.split(".").pop() || "").toLowerCase();
    const isImg = IMAGE_EXTS.has(ext);
    const isVid = VIDEO_EXTS.has(ext);
    const isDoc = DOC_EXTS.has(ext);
    if (!isImg && !isVid && !isDoc) {
      return `Unsupported file "${file.name}". Allowed: PNG, JPG, WebP, GIF, MP4, WebM, MOV, PDF, Word, PowerPoint.`;
    }
    const maxMb = isVid ? MAX_VIDEO_MB : MAX_OTHER_MB;
    if (file.size > maxMb * 1024 * 1024) {
      return `File "${file.name}" exceeds the ${maxMb} MB limit.`;
    }
    if (file.size === 0) {
      return `File "${file.name}" is empty.`;
    }
  }
  return "";
}

function isSafeHttpUrl(rawUrl) {
  try {
    const u = new URL(rawUrl.trim());
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

export default function CreateEditPostPage() {
  const [searchParams] = useSearchParams();
  const editId = searchParams.get("edit");
  const navigate = useNavigate();

  const [postType, setPostType] = useState("service_offer");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("");
  const [skillsList, setSkillsList] = useState([]);
  const [skillInput, setSkillInput] = useState("");
  const [deadline, setDeadline] = useState("");
  const [portfolioLinks, setPortfolioLinks] = useState([]);
  const [files, setFiles] = useState([]);
  const [existingAttachments, setExistingAttachments] = useState([]);
  const [removeAttachmentIds, setRemoveAttachmentIds] = useState([]);

  const [suggestedCategories, setSuggestedCategories] = useState([]);
  const [suggestedSkills, setSuggestedSkills] = useState([]);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    Promise.all([
      apiRequest("/api/taxonomy/categories"),
      apiRequest("/api/taxonomy/skills"),
    ])
      .then(([cats, sks]) => {
        setSuggestedCategories(cats);
        setSuggestedSkills(sks);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!editId) return;
    apiRequest(`/api/posts/${editId}`)
      .then((found) => {
        setPostType(found.post_type);
        setTitle(found.title);
        setDescription(found.description || "");
        setCategory(found.category);
        setSkillsList(found.skills || []);
        setDeadline(found.deadline || "");
        setPortfolioLinks(found.portfolio_links || []);
        setExistingAttachments(found.attachments || []);
      })
      .catch((err) => setError(err.message));
  }, [editId]);

  const addSkill = (val) => {
    const cleaned = val.trim();
    if (!cleaned) return;
    if (!skillsList.some((s) => s.toLowerCase() === cleaned.toLowerCase())) {
      setSkillsList([...skillsList, cleaned]);
    }
    setSkillInput("");
  };

  const handleFileSelect = (e) => {
    const picked = Array.from(e.target.files || []);
    const validationErr = validatePostFiles(picked);
    if (validationErr) {
      setError(validationErr);
      e.target.value = "";
      return;
    }
    setError("");
    setFiles((prev) => [...prev, ...picked]);
    e.target.value = "";
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (!category.trim()) {
      setError("Category is required.");
      return;
    }
    if (skillsList.length === 0) {
      setError("Please add at least one skill tag.");
      return;
    }

    const activeLinks = portfolioLinks.filter((l) => l.label.trim() || l.url.trim());
    for (const link of activeLinks) {
      if (!link.url.trim() || !isSafeHttpUrl(link.url)) {
        setError(`Invalid link URL "${link.url}". Only http:// and https:// URLs are allowed.`);
        return;
      }
    }

    const fileErr = validatePostFiles(files);
    if (fileErr) {
      setError(fileErr);
      return;
    }

    setSubmitting(true);
    try {
      const fd = new FormData();
      if (!editId) fd.append("post_type", postType);
      fd.append("title", title);
      fd.append("description", description);
      fd.append("category", category);
      fd.append("skills", JSON.stringify(skillsList));
      fd.append("portfolio_links", JSON.stringify(activeLinks));
      if (deadline) fd.append("deadline", deadline);
      if (editId && removeAttachmentIds.length > 0) {
        fd.append("remove_attachment_ids", removeAttachmentIds.join(","));
      }
      for (const f of files) {
        fd.append("files", f);
      }

      if (editId) {
        await apiRequest(`/api/posts/${editId}`, { method: "PUT", body: fd, isFormData: true });
        navigate(`/student/posts/${editId}`);
      } else {
        const created = await apiRequest("/api/posts", { method: "POST", body: fd, isFormData: true });
        navigate(`/student/posts/${created.id}`);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const visibleExisting = existingAttachments.filter((a) => !removeAttachmentIds.includes(a.id));

  return (
    <AppShell title={editId ? "Edit Post" : "Post a Service or Project"}>
      <div className="card" style={{ maxWidth: 820 }}>
        {error && <div className="alert alert-error">{error}</div>}

        <form onSubmit={handleSubmit}>
          {!editId && (
            <div className="form-group">
              <label className="form-label">Post Type *</label>
              <div className="role-tabs" style={{ gridTemplateColumns: "1fr 1fr", marginBottom: 0 }}>
                <button
                  type="button"
                  className={`role-tab ${postType === "service_offer" ? "active" : ""}`}
                  onClick={() => setPostType("service_offer")}
                >
                  Service Offer (“I can help with...”)
                </button>
                <button
                  type="button"
                  className={`role-tab ${postType === "project_request" ? "active" : ""}`}
                  onClick={() => setPostType("project_request")}
                >
                  Project Request (“I need help with...”)
                </button>
              </div>
            </div>
          )}

          <div className="form-group">
            <label className="form-label">Title *</label>
            <input
              className="input"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                postType === "service_offer"
                  ? "e.g. I can design a clean logo and brand kit"
                  : "e.g. Need help building a React dashboard"
              }
            />
          </div>

          <div className="form-group">
            <label className="form-label">Description (Optional)</label>
            <textarea
              className="textarea"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Share scope, deliverables, or collaboration details..."
            />
          </div>

          <div className="grid-2">
            <div className="form-group">
              <label className="form-label">Category * (choose or type custom)</label>
              <input
                className="input"
                list="category-suggestions"
                required
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="e.g. Web Development"
              />
              <datalist id="category-suggestions">
                {suggestedCategories.map((c) => (
                  <option key={c.id} value={c.name} />
                ))}
              </datalist>
            </div>

            <div className="form-group">
              <label className="form-label">Deadline (Optional)</label>
              <input
                className="input"
                type="date"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
              />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Skill Tags * (at least one)</label>
            <div style={{ display: "flex", gap: 8, marginBottom: 8 }}>
              <input
                className="input"
                list="skill-suggestions"
                value={skillInput}
                onChange={(e) => setSkillInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addSkill(skillInput);
                  }
                }}
                placeholder="Type a skill and click Add"
              />
              <datalist id="skill-suggestions">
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
              {skillsList.map((sk) => (
                <span key={sk} className="badge badge-blue">
                  {sk}
                  <button
                    type="button"
                    onClick={() => setSkillsList(skillsList.filter((x) => x !== sk))}
                    style={{ background: "none", border: "none", cursor: "pointer", padding: 0, display: "inline-flex" }}
                  >
                    <X size={13} />
                  </button>
                </span>
              ))}
            </div>
          </div>

          <hr className="section-divider" />

          <div className="form-group">
            <label className="form-label" style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <Link2 size={14} />
              Portfolio & Reference Links (Optional, http:// or https://)
            </label>
            {portfolioLinks.map((link, idx) => (
              <div key={idx} style={{ display: "grid", gridTemplateColumns: "1fr 1.6fr auto", gap: 8, marginBottom: 8 }}>
                <input
                  className="input"
                  placeholder="Label (e.g. GitHub Repo, Figma)"
                  value={link.label}
                  onChange={(e) => {
                    const next = [...portfolioLinks];
                    next[idx] = { ...next[idx], label: e.target.value };
                    setPortfolioLinks(next);
                  }}
                />
                <input
                  className="input"
                  placeholder="https://github.com/..."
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
                  title="Remove link"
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
              Add External Link
            </button>
          </div>

          <hr className="section-divider" />

          {visibleExisting.length > 0 && (
            <div className="form-group">
              <label className="form-label">Current Media & Attachments</label>
              <div className="media-gallery-grid">
                {visibleExisting.map((att) => (
                  <div key={att.id} className="media-tile">
                    {att.media_kind === "image" ? (
                      <img src={`/api/posts/${editId}/attachments/${att.id}`} alt={att.original_filename} />
                    ) : att.media_kind === "video" ? (
                      <video controls src={`/api/posts/${editId}/attachments/${att.id}`} />
                    ) : (
                      <div style={{ padding: 20, display: "flex", alignItems: "center", gap: 8, color: "var(--text-secondary)" }}>
                        <FileText size={20} />
                        <span style={{ fontSize: 13 }}>{att.original_filename}</span>
                      </div>
                    )}
                    <div className="media-tile-footer">
                      <span className="media-tile-name" title={att.original_filename}>{att.original_filename}</span>
                      <button
                        type="button"
                        className="btn btn-danger-outline btn-sm"
                        onClick={() => setRemoveAttachmentIds([...removeAttachmentIds, att.id])}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="form-group">
            <label className="form-label">
              {postType === "service_offer"
                ? "Showcase Media & Documents (Images, Videos, PDF, Word, PowerPoint)"
                : "Reference Media & Documents (Images, Videos, PDF, Word, PowerPoint)"}
            </label>
            <input
              className="input"
              type="file"
              multiple
              accept=".png,.jpg,.jpeg,.webp,.gif,.mp4,.webm,.mov,.pdf,.doc,.docx,.ppt,.pptx"
              onChange={handleFileSelect}
            />
            <small style={{ color: "var(--text-muted)", display: "block", marginTop: 4 }}>
              Images & documents: max {MAX_OTHER_MB} MB each • Videos (MP4, WebM, MOV): max {MAX_VIDEO_MB} MB each
            </small>

            {files.length > 0 && (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 10 }}>
                {files.map((f, idx) => {
                  const ext = (f.name.split(".").pop() || "").toLowerCase();
                  const Icon = IMAGE_EXTS.has(ext) ? ImageIcon : VIDEO_EXTS.has(ext) ? Film : FileText;
                  return (
                    <span key={`${f.name}-${idx}`} className="badge badge-gray">
                      <Icon size={13} />
                      {f.name} ({(f.size / (1024 * 1024)).toFixed(1)} MB)
                      <button
                        type="button"
                        onClick={() => setFiles(files.filter((_, i) => i !== idx))}
                        style={{ background: "none", border: "none", cursor: "pointer", padding: 0, display: "inline-flex" }}
                      >
                        <X size={13} />
                      </button>
                    </span>
                  );
                })}
              </div>
            )}
          </div>

          <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 20 }}>
            <button type="button" className="btn btn-secondary" onClick={() => navigate("/student/opportunities")}>
              Cancel
            </button>
            <button className="btn btn-primary" disabled={submitting}>
              {submitting ? "Saving..." : editId ? "Save Changes" : "Publish Post"}
            </button>
          </div>
        </form>
      </div>
    </AppShell>
  );
}
