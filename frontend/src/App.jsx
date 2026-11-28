import React from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider, useAuth } from "./context/AuthContext";
import LoginPage from "./pages/LoginPage";
import RegisterPage from "./pages/RegisterPage";
import PasswordResetPage from "./pages/PasswordResetPage";
import VerificationStatusPage from "./pages/VerificationStatusPage";
import OpportunitiesPage from "./pages/student/OpportunitiesPage";
import PostDetailPage from "./pages/student/PostDetailPage";
import CreateEditPostPage from "./pages/student/CreateEditPostPage";
import StudentDirectoryPage from "./pages/student/StudentDirectoryPage";
import StudentProfilePage from "./pages/student/StudentProfilePage";
import ChatPage from "./pages/ChatPage";
import AdminOverviewPage from "./pages/admin/AdminOverviewPage";
import AdminVerificationsPage from "./pages/admin/AdminVerificationsPage";
import AdminAccountsPage from "./pages/admin/AdminAccountsPage";
import AdminPostsPage from "./pages/admin/AdminPostsPage";
import AdminReportsPage from "./pages/admin/AdminReportsPage";
import AdminSkillsPage from "./pages/admin/AdminSkillsPage";

function HomeRedirect() {
  const { user, loading } = useAuth();
  if (loading) return <div style={{ padding: 40, textAlign: "center" }}>Loading SkillBridge...</div>;
  if (!user) return <Navigate to="/login" replace />;
  if (user.status === "pending" || user.status === "rejected") {
    return <Navigate to="/verification-status" replace />;
  }
  if (user.role === "admin") return <Navigate to="/admin/overview" replace />;
  if (user.role === "faculty") return <Navigate to="/faculty/directory" replace />;
  return <Navigate to="/student/opportunities" replace />;
}

function ProtectedRoute({ allowedRoles, children }) {
  const { user, loading } = useAuth();
  if (loading) return <div style={{ padding: 40, textAlign: "center" }}>Loading...</div>;
  if (!user) return <Navigate to="/login" replace />;
  if (user.status === "pending" || user.status === "rejected") {
    return <Navigate to="/verification-status" replace />;
  }
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <HomeRedirect />;
  }
  return children;
}

function VerificationGuard({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <div style={{ padding: 40, textAlign: "center" }}>Loading...</div>;
  if (!user) return <Navigate to="/login" replace />;
  if (user.status === "approved") return <HomeRedirect />;
  return children;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<HomeRedirect />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/forgot-password" element={<PasswordResetPage />} />
          <Route path="/reset-password" element={<PasswordResetPage />} />
          <Route
            path="/verification-status"
            element={
              <VerificationGuard>
                <VerificationStatusPage />
              </VerificationGuard>
            }
          />

          {/* Student routes */}
          <Route
            path="/student/opportunities"
            element={
              <ProtectedRoute allowedRoles={["student"]}>
                <OpportunitiesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/student/posts/:postId"
            element={
              <ProtectedRoute allowedRoles={["student", "admin"]}>
                <PostDetailPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/student/post"
            element={
              <ProtectedRoute allowedRoles={["student"]}>
                <CreateEditPostPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/student/directory"
            element={
              <ProtectedRoute allowedRoles={["student"]}>
                <StudentDirectoryPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/student/profile"
            element={
              <ProtectedRoute allowedRoles={["student"]}>
                <StudentProfilePage />
              </ProtectedRoute>
            }
          />

          {/* Faculty routes */}
          <Route
            path="/faculty/directory"
            element={
              <ProtectedRoute allowedRoles={["faculty"]}>
                <StudentDirectoryPage />
              </ProtectedRoute>
            }
          />

          {/* Shared Student + Faculty Chat */}
          <Route
            path="/chat"
            element={
              <ProtectedRoute allowedRoles={["student", "faculty"]}>
                <ChatPage />
              </ProtectedRoute>
            }
          />

          {/* Admin routes */}
          <Route
            path="/admin/overview"
            element={
              <ProtectedRoute allowedRoles={["admin"]}>
                <AdminOverviewPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/verifications"
            element={
              <ProtectedRoute allowedRoles={["admin"]}>
                <AdminVerificationsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/accounts"
            element={
              <ProtectedRoute allowedRoles={["admin"]}>
                <AdminAccountsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/posts"
            element={
              <ProtectedRoute allowedRoles={["admin"]}>
                <AdminPostsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/reports"
            element={
              <ProtectedRoute allowedRoles={["admin"]}>
                <AdminReportsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/skills"
            element={
              <ProtectedRoute allowedRoles={["admin"]}>
                <AdminSkillsPage />
              </ProtectedRoute>
            }
          />

          <Route path="*" element={<HomeRedirect />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
