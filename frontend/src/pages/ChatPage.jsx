import React, { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Ban, Edit2, Flag, Paperclip, Send, Trash2 } from "lucide-react";
import { apiRequest } from "../api";
import AppShell from "../components/AppShell";
import { useAuth } from "../context/AuthContext";

export default function ChatPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeConvId = searchParams.get("conversation");

  const [conversations, setConversations] = useState([]);
  const [thread, setThread] = useState(null);
  const [text, setText] = useState("");
  const [files, setFiles] = useState([]);
  const [editingMsgId, setEditingMsgId] = useState(null);
  const [editingText, setEditingText] = useState("");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);

  // Report modal
  const [reportTarget, setReportTarget] = useState(null); // { conversationId, messageId? }
  const [reasonCategory, setReasonCategory] = useState("Harassment or abuse");
  const [reasonDetails, setReasonDetails] = useState("");
  const [reportSuccess, setReportSuccess] = useState("");

  const loadConversations = useCallback(async () => {
    try {
      const data = await apiRequest("/api/chat/conversations");
      setConversations(data);
    } catch (err) {
      setError(err.message);
    }
  }, []);

  const loadThread = useCallback(async (convId) => {
    if (!convId) {
      setThread(null);
      return;
    }
    try {
      const data = await apiRequest(`/api/chat/conversations/${convId}/messages`);
      setThread(data);
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  useEffect(() => {
    loadThread(activeConvId);
  }, [activeConvId, loadThread]);

  const handleSend = async (e) => {
    e.preventDefault();
    if (!activeConvId) return;
    setError("");
    setSending(true);
    try {
      const fd = new FormData();
      fd.append("content", text);
      for (const f of files) fd.append("files", f);
      await apiRequest(`/api/chat/conversations/${activeConvId}/messages`, {
        method: "POST",
        body: fd,
        isFormData: true,
      });
      setText("");
      setFiles([]);
      await loadThread(activeConvId);
      await loadConversations();
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  };

  const handleEditSave = async (msgId) => {
    try {
      await apiRequest(`/api/chat/messages/${msgId}`, {
        method: "PUT",
        body: { content: editingText },
      });
      setEditingMsgId(null);
      setEditingText("");
      await loadThread(activeConvId);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDeleteMsg = async (msgId) => {
    if (!window.confirm("Delete this message for both participants?")) return;
    try {
      await apiRequest(`/api/chat/messages/${msgId}`, { method: "DELETE" });
      await loadThread(activeConvId);
      await loadConversations();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleToggleBlock = async () => {
    if (!thread?.partner) return;
    const partnerId = thread.partner.account_id;
    try {
      if (thread.blocked_by_me) {
        await apiRequest(`/api/chat/block/${partnerId}`, { method: "DELETE" });
      } else {
        await apiRequest(`/api/chat/block/${partnerId}`, { method: "POST" });
      }
      await loadThread(activeConvId);
      await loadConversations();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleSubmitReport = async (e) => {
    e.preventDefault();
    if (!reportTarget) return;
    setError("");
    try {
      await apiRequest("/api/chat/reports", {
        method: "POST",
        body: {
          conversation_id: reportTarget.conversationId,
          reported_message_id: reportTarget.messageId || null,
          reason_category: reasonCategory,
          reason_details: reasonDetails || null,
        },
      });
      setReportTarget(null);
      setReasonDetails("");
      setReportSuccess("Report submitted for admin review.");
    } catch (err) {
      setError(err.message);
    }
  };

  const isBlocked = thread?.blocked_by_me || thread?.blocked_by_partner;

  return (
    <AppShell title="Messages">
      {error && <div className="alert alert-error">{error}</div>}
      {reportSuccess && <div className="alert alert-success">{reportSuccess}</div>}

      <div className="chat-layout">
        <div className="chat-list">
          <div style={{ padding: "14px 16px", borderBottom: "1px solid var(--border)", fontWeight: 700, fontSize: 14 }}>
            Conversations
          </div>
          {conversations.length === 0 ? (
            <div style={{ padding: 20, fontSize: 13.5, color: "var(--text-muted)" }}>
              No conversations yet. Start a chat from a post or the student directory.
            </div>
          ) : (
            conversations.map((c) => (
              <div
                key={c.id}
                className={`chat-item ${String(c.id) === String(activeConvId) ? "active" : ""}`}
                onClick={() => setSearchParams({ conversation: String(c.id) })}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <strong style={{ fontSize: 14 }}>{c.partner.display_name}</strong>
                  <span className="badge badge-gray" style={{ fontSize: 10.5 }}>
                    {c.partner.role}
                  </span>
                </div>
                <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 2 }}>
                  {c.partner.subtitle}
                </div>
                {c.last_message && (
                  <div
                    style={{
                      fontSize: 12.5,
                      color: "var(--text-secondary)",
                      marginTop: 5,
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                    }}
                  >
                    {c.last_message.content || "Attachment"}
                  </div>
                )}
              </div>
            ))
          )}
        </div>

        <div className="chat-thread">
          {!thread ? (
            <div style={{ flex: 1, display: "grid", placeItems: "center", color: "var(--text-muted)", fontSize: 14 }}>
              Select a conversation to view messages.
            </div>
          ) : (
            <>
              <div className="chat-header">
                <div>
                  <strong style={{ fontSize: 16 }}>{thread.partner.display_name}</strong>
                  <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                    {thread.partner.role.toUpperCase()} • {thread.partner.subtitle}
                  </div>
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  {user?.role === "student" && (
                    <button
                      className="btn btn-secondary btn-sm"
                      onClick={() => setReportTarget({ conversationId: thread.conversation_id })}
                    >
                      <Flag size={14} />
                      Report Conversation
                    </button>
                  )}
                  <button
                    className={`btn btn-sm ${thread.blocked_by_me ? "btn-secondary" : "btn-danger-outline"}`}
                    onClick={handleToggleBlock}
                  >
                    <Ban size={14} />
                    {thread.blocked_by_me ? "Unblock" : "Block"}
                  </button>
                </div>
              </div>

              <div className="chat-messages">
                {thread.messages.length === 0 ? (
                  <div style={{ textAlign: "center", color: "var(--text-muted)", marginTop: 40, fontSize: 13.5 }}>
                    No messages yet. Say hello!
                  </div>
                ) : (
                  thread.messages.map((m) => {
                    const mine = m.sender_id === user?.id;
                    return (
                      <div key={m.id} className={`msg-row ${mine ? "mine" : ""}`}>
                        <div className="msg-bubble">
                          {editingMsgId === m.id ? (
                            <div style={{ display: "flex", gap: 6, minWidth: 260 }}>
                              <input
                                className="input"
                                value={editingText}
                                onChange={(e) => setEditingText(e.target.value)}
                              />
                              <button className="btn btn-secondary btn-sm" onClick={() => handleEditSave(m.id)}>
                                Save
                              </button>
                              <button className="btn btn-secondary btn-sm" onClick={() => setEditingMsgId(null)}>
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <>
                              {m.content && <div style={{ whiteSpace: "pre-wrap" }}>{m.content}</div>}
                              {m.attachments?.length > 0 && (
                                <div style={{ display: "flex", flexDirection: "column", gap: 4, marginTop: m.content ? 8 : 0 }}>
                                  {m.attachments.map((att) => (
                                    <a
                                      key={att.id}
                                      href={`/api/chat/attachments/${att.id}`}
                                      target="_blank"
                                      rel="noreferrer"
                                      style={{
                                        display: "inline-flex",
                                        alignItems: "center",
                                        gap: 5,
                                        color: mine ? "#fff" : "var(--primary)",
                                        fontSize: 13,
                                        textDecoration: "underline",
                                      }}
                                    >
                                      <Paperclip size={13} />
                                      {att.original_filename}
                                    </a>
                                  ))}
                                </div>
                              )}
                            </>
                          )}
                        </div>

                        <div className="msg-meta">
                          <span>{new Date(m.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
                          {m.is_edited && <span>• Edited</span>}
                          {mine && editingMsgId !== m.id && (
                            <>
                              <button
                                onClick={() => {
                                  setEditingMsgId(m.id);
                                  setEditingText(m.content);
                                }}
                                style={{ background: "none", border: "none", cursor: "pointer", color: "var(--text-muted)", padding: 0 }}
                                title="Edit message"
                              >
                                <Edit2 size={12} />
                              </button>
                              <button
                                onClick={() => handleDeleteMsg(m.id)}
                                style={{ background: "none", border: "none", cursor: "pointer", color: "var(--danger)", padding: 0 }}
                                title="Delete message"
                              >
                                <Trash2 size={12} />
                              </button>
                            </>
                          )}
                          {!mine && user?.role === "student" && (
                            <button
                              onClick={() => setReportTarget({ conversationId: thread.conversation_id, messageId: m.id })}
                              style={{ background: "none", border: "none", cursor: "pointer", color: "var(--text-muted)", padding: 0 }}
                              title="Report message"
                            >
                              <Flag size={12} />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="chat-composer">
                {isBlocked ? (
                  <div className="alert alert-warning" style={{ marginBottom: 0 }}>
                    {thread.blocked_by_me
                      ? "You have blocked this user. Unblock them to resume messaging."
                      : "You cannot send messages in this conversation."}
                  </div>
                ) : (
                  <form onSubmit={handleSend}>
                    <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                      <input
                        className="input"
                        placeholder="Write a message..."
                        value={text}
                        onChange={(e) => setText(e.target.value)}
                      />
                      <label className="btn btn-secondary btn-sm" style={{ cursor: "pointer", whiteSpace: "nowrap" }}>
                        <Paperclip size={15} />
                        {files.length > 0 ? `${files.length} file(s)` : "Attach"}
                        <input
                          type="file"
                          multiple
                          accept=".png,.jpg,.jpeg,.webp,.gif,.pdf,.doc,.docx,.ppt,.pptx"
                          style={{ display: "none" }}
                          onChange={(e) => {
                            const picked = Array.from(e.target.files || []);
                            const allowed = new Set(["png", "jpg", "jpeg", "webp", "gif", "pdf", "doc", "docx", "ppt", "pptx"]);
                            for (const f of picked) {
                              const ext = (f.name.split(".").pop() || "").toLowerCase();
                              if (!allowed.has(ext)) {
                                setError(`Unsupported chat attachment "${f.name}". Chat accepts images and PDF/Word/PowerPoint documents only (max 25 MB).`);
                                e.target.value = "";
                                return;
                              }
                              if (f.size > 25 * 1024 * 1024) {
                                setError(`Chat attachment "${f.name}" exceeds the 25 MB limit.`);
                                e.target.value = "";
                                return;
                              }
                            }
                            setError("");
                            setFiles(picked);
                          }}
                        />
                      </label>
                      <button className="btn btn-primary" disabled={sending}>
                        <Send size={15} />
                        Send
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {reportTarget && (
        <div className="modal-backdrop" onClick={() => setReportTarget(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <h3 style={{ fontSize: 18, marginBottom: 6 }}>
              {reportTarget.messageId ? "Report Message" : "Report Conversation"}
            </h3>
            <p style={{ fontSize: 13.5, color: "var(--text-muted)", marginTop: 0, marginBottom: 14 }}>
              An immutable snapshot of the conversation will be shared with the college admin for review.
            </p>
            <form onSubmit={handleSubmitReport}>
              <div className="form-group">
                <label className="form-label">Reason *</label>
                <select className="select" value={reasonCategory} onChange={(e) => setReasonCategory(e.target.value)}>
                  <option value="Harassment or abuse">Harassment or abuse</option>
                  <option value="Spam or scam">Spam or scam</option>
                  <option value="Inappropriate content">Inappropriate content</option>
                  <option value="Academic integrity violation">Academic integrity violation</option>
                  <option value="Other">Other</option>
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Additional Details (Optional)</label>
                <textarea
                  className="textarea"
                  value={reasonDetails}
                  onChange={(e) => setReasonDetails(e.target.value)}
                  placeholder="Provide any context for the admin..."
                />
              </div>
              <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
                <button type="button" className="btn btn-secondary" onClick={() => setReportTarget(null)}>
                  Cancel
                </button>
                <button className="btn btn-danger">Submit Report</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
