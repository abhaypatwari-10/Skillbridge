import React, { useEffect, useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import {
  Bell,
  Briefcase,
  CheckCircle2,
  FileText,
  LayoutDashboard,
  LogOut,
  MessageSquare,
  Moon,
  PlusCircle,
  ShieldAlert,
  Sun,
  Tags,
  User,
  Users,
} from "lucide-react";
import { apiRequest } from "../api";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";

export default function AppShell({ title, children }) {
  const { user, logout, refreshUser } = useAuth();
  const { dark, toggle: toggleTheme } = useTheme();
  const navigate = useNavigate();
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);

  const loadNotifications = async () => {
    try {
      const data = await apiRequest("/api/notifications");
      setNotifications(data);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (user?.status === "approved") {
      loadNotifications();
    }
  }, [user?.status, user?.unread_notifications]);

  const handleMarkRead = async () => {
    await apiRequest("/api/notifications/read-all", { method: "POST" });
    await refreshUser();
    await loadNotifications();
  };

  const handleAcknowledgeStatus = async () => {
    await apiRequest("/api/auth/acknowledge-status", { method: "POST" });
    await refreshUser();
  };

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  const studentNav = [
    { to: "/student/opportunities", label: "Browse Opportunities", icon: Briefcase },
    { to: "/student/post", label: "Post a Service or Project", icon: PlusCircle },
    { to: "/student/directory", label: "Student Directory", icon: Users },
    { to: "/chat", label: "Messages", icon: MessageSquare },
    { to: "/student/profile", label: "View / Edit Profile", icon: User },
  ];

  const facultyNav = [
    { to: "/faculty/directory", label: "Browse Students", icon: Users },
    { to: "/chat", label: "Messages", icon: MessageSquare },
  ];

  const adminNav = [
    { to: "/admin/overview", label: "Campus Overview", icon: LayoutDashboard },
    { to: "/admin/verifications", label: "Verification Queue", icon: CheckCircle2 },
    { to: "/admin/accounts", label: "Account Management", icon: Users },
    { to: "/admin/posts", label: "All Posts", icon: FileText },
    { to: "/admin/reports", label: "Chat Reports", icon: ShieldAlert },
    { to: "/admin/skills", label: "Skill Management", icon: Tags },
  ];

  const navItems =
    user?.role === "admin" ? adminNav : user?.role === "faculty" ? facultyNav : studentNav;

  const displayName =
    user?.profile?.full_name || user?.email || "SkillBridge User";

  return (
    <>
      {/* Animated gradient orbs (behind everything) */}
      <div className="bg-orbs" aria-hidden="true" />

      <div className="app-shell">
        <aside className="sidebar">
          {/* Brand */}
          <div className="brand">
            <div className="brand-mark">SB</div>
            <div className="brand-text">
              <strong>SkillBridge</strong>
              <span>Campus Talent Hub</span>
            </div>
          </div>

          {/* Navigation */}
          <nav className="nav-list">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) => `nav-item ${isActive ? "active" : ""}`}
                >
                  <Icon size={17} />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </nav>

          {/* Footer */}
          <div className="sidebar-footer">
            {/* Dark mode toggle */}
            <button
              className="theme-toggle"
              onClick={toggleTheme}
              title={dark ? "Switch to light mode" : "Switch to dark mode"}
            >
              {dark ? <Sun size={15} /> : <Moon size={15} />}
              <span>{dark ? "Light mode" : "Dark mode"}</span>
              <div className="theme-toggle-track">
                <div className="theme-toggle-thumb" />
              </div>
            </button>

            <div className="user-chip">
              <div className="name">{displayName}</div>
              <div className="meta">
                {user?.role?.toUpperCase()} • {user?.email}
              </div>
            </div>
            <button
              className="btn btn-secondary btn-sm"
              style={{ width: "100%" }}
              onClick={handleLogout}
            >
              <LogOut size={15} />
              Sign Out
            </button>
          </div>
        </aside>

        <div className="main-area">
          <header className="topbar">
            <h2 className="topbar-title">{title}</h2>

            <div style={{ display: "flex", alignItems: "center", gap: 12, position: "relative" }}>
              <button
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  setNotifOpen((o) => !o);
                  if (!notifOpen) loadNotifications();
                }}
              >
                <Bell size={16} />
                <span>Notifications</span>
                {user?.unread_notifications > 0 && (
                  <span className="nav-badge">{user.unread_notifications}</span>
                )}
              </button>

              {notifOpen && (
                <div
                  className="card card-glass"
                  style={{
                    position: "absolute",
                    top: "calc(100% + 10px)",
                    right: 0,
                    width: 360,
                    zIndex: 40,
                    padding: 16,
                    boxShadow: "0 16px 40px rgba(15, 23, 42, 0.18)",
                    animation: "modalSlideUp 0.2s cubic-bezier(0.34,1.56,0.64,1)",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      marginBottom: 12,
                    }}
                  >
                    <strong style={{ fontSize: 14 }}>Notifications</strong>
                    <button className="btn btn-secondary btn-sm" onClick={handleMarkRead}>
                      Mark all read
                    </button>
                  </div>
                  {notifications.length === 0 ? (
                    <p style={{ fontSize: 13, color: "var(--text-muted)", margin: "12px 0" }}>
                      No notifications yet.
                    </p>
                  ) : (
                    <div
                      style={{
                        maxHeight: 300,
                        overflowY: "auto",
                        display: "flex",
                        flexDirection: "column",
                        gap: 8,
                      }}
                    >
                      {notifications.map((n) => (
                        <div
                          key={n.id}
                          onClick={() => {
                            setNotifOpen(false);
                            if (n.link) navigate(n.link);
                          }}
                          style={{
                            padding: "9px 12px",
                            borderRadius: 9,
                            background: n.is_read
                              ? "var(--surface-muted)"
                              : "var(--primary-soft)",
                            cursor: n.link ? "pointer" : "default",
                            fontSize: 13,
                            border: "1px solid var(--border)",
                            transition: "background 0.14s",
                          }}
                        >
                          <div style={{ fontWeight: 600, color: "var(--text)" }}>{n.title}</div>
                          {n.body && (
                            <div style={{ color: "var(--text-secondary)", marginTop: 2 }}>
                              {n.body}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </header>

          <main className="page-content">
            {user?.status_updated_unseen && user?.status === "approved" && (
              <div className="alert alert-success">
                <div>
                  <strong>Account Verified:</strong> Your campus account has been approved by the
                  college administrator. Welcome to SkillBridge!
                </div>
                <button className="btn btn-secondary btn-sm" onClick={handleAcknowledgeStatus}>
                  Dismiss
                </button>
              </div>
            )}
            {children}
          </main>
        </div>
      </div>
    </>
  );
}
