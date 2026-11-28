import React, { useEffect, useState } from "react";
import { apiRequest } from "../../api";
import AppShell from "../../components/AppShell";

function BarChartCard({ title, items, labelKey = "name" }) {
  const max = Math.max(...items.map((i) => i.count), 1);
  return (
    <div className="card">
      <h3 style={{ fontSize: 15, marginBottom: 16, fontWeight: 700 }}>{title}</h3>
      {items.length === 0 ? (
        <p style={{ color: "var(--text-muted)", fontSize: 13.5, margin: 0 }}>No data yet.</p>
      ) : (
        items.map((item) => (
          <div key={item[labelKey]} className="bar-row">
            <div className="bar-label" title={item[labelKey]}>
              {item[labelKey]}
            </div>
            <div className="bar-track">
              <div className="bar-fill" style={{ width: `${(item.count / max) * 100}%` }} />
            </div>
            <strong style={{ fontSize: 13, width: 28, textAlign: "right", color: "var(--text-secondary)" }}>
              {item.count}
            </strong>
          </div>
        ))
      )}
    </div>
  );
}

const STAT_ICONS = {
  "Pending Registrations": "⏳",
  "New Chat Reports": "🚨",
  "Active Posts": "📋",
  "Student Accounts": "🎓",
};

function StatCard({ label, value, accent }) {
  return (
    <div className="stat-card">
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
        <div className="stat-label">{label}</div>
        <span style={{ fontSize: 20 }}>{STAT_ICONS[label] || "📊"}</span>
      </div>
      <div className="stat-value" style={accent ? { color: accent } : {}}>
        {value}
      </div>
    </div>
  );
}

export default function AdminOverviewPage() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    apiRequest("/api/admin/overview")
      .then(setData)
      .catch((err) => setError(err.message));
  }, []);

  return (
    <AppShell title="Campus Overview">
      {error && <div className="alert alert-error">{error}</div>}
      {!data ? (
        <div className="card">
          <div style={{ display: "flex", gap: 12, flexDirection: "column" }}>
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="skeleton" style={{ height: 24, borderRadius: 8 }} />
            ))}
          </div>
        </div>
      ) : (
        <>
          <div className="grid-4" style={{ marginBottom: 24 }}>
            <StatCard
              label="Pending Registrations"
              value={data.counts.pending_registrations}
              accent={data.counts.pending_registrations > 0 ? "var(--warning)" : undefined}
            />
            <StatCard
              label="New Chat Reports"
              value={data.counts.new_chat_reports}
              accent={data.counts.new_chat_reports > 0 ? "var(--danger)" : undefined}
            />
            <StatCard label="Active Posts" value={data.counts.active_posts} />
            <StatCard label="Student Accounts" value={data.counts.student_accounts} />
          </div>

          <div className="grid-3">
            <BarChartCard title="Popular Skills" items={data.charts.popular_skills} />
            <BarChartCard
              title="Service & Project Categories"
              items={data.charts.service_categories}
            />
            <BarChartCard
              title="Project Outcomes"
              items={data.charts.project_outcomes}
              labelKey="label"
            />
          </div>
        </>
      )}
    </AppShell>
  );
}
