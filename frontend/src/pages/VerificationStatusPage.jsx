import React, { useState } from "react";
import { Clock, LogOut, XCircle } from "lucide-react";
import { apiRequest } from "../api";
import { useAuth } from "../context/AuthContext";

export default function VerificationStatusPage() {
  const { user, logout, refreshUser } = useAuth();
  const isRejected = user?.status === "rejected";
  const isStudent = user?.role === "student";

  const [fullName, setFullName] = useState(user?.profile?.full_name || "");
  const [email, setEmail] = useState(user?.email || "");
  const [idNumber, setIdNumber] = useState(
    isStudent ? user?.profile?.student_id_number || "" : user?.profile?.faculty_id_number || ""
  );
  const [department, setDepartment] = useState(user?.profile?.department || "");
  const [degreeProgram, setDegreeProgram] = useState(user?.profile?.degree_program || "");
  const [yearOfStudy, setYearOfStudy] = useState(user?.profile?.year_of_study || "1st Year");
  const [idCardFile, setIdCardFile] = useState(null);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleResubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      if (isStudent) {
        const fd = new FormData();
        fd.append("full_name", fullName);
        fd.append("email", email);
        fd.append("student_id_number", idNumber);
        fd.append("department", department);
        fd.append("degree_program", degreeProgram);
        fd.append("year_of_study", yearOfStudy);
        if (idCardFile) fd.append("id_card_image", idCardFile);
        await apiRequest("/api/auth/resubmit/student", {
          method: "POST",
          body: fd,
          isFormData: true,
        });
      } else {
        await apiRequest("/api/auth/resubmit/faculty", {
          method: "POST",
          body: {
            email,
            faculty_id_number: idNumber,
            full_name: fullName || null,
            department: department || null,
          },
        });
      }
      await refreshUser();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: 28 }}>
      <div className="auth-card" style={{ maxWidth: 560 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            {isRejected ? <XCircle size={26} color="var(--danger)" /> : <Clock size={26} color="var(--warning)" />}
            <div>
              <h2 style={{ fontSize: 20 }}>
                {isRejected ? "Application Not Approved" : "Verification Pending"}
              </h2>
              <div style={{ fontSize: 13, color: "var(--text-muted)" }}>{user?.email}</div>
            </div>
          </div>
          <button className="btn btn-secondary btn-sm" onClick={logout}>
            <LogOut size={15} />
            Sign Out
          </button>
        </div>

        {!isRejected ? (
          <div className="alert alert-warning" style={{ marginBottom: 0 }}>
            <div>
              Your {user?.role} registration is currently under review by the college administrator.
              You will receive an email notification once verified.
            </div>
          </div>
        ) : (
          <>
            <div className="alert alert-error">
              <div>
                <strong>Rejection Reason:</strong> {user?.rejection_reason}
              </div>
            </div>

            {error && <div className="alert alert-error">{error}</div>}

            <form onSubmit={handleResubmit}>
              <p style={{ fontSize: 13.5, color: "var(--text-secondary)", marginTop: 0 }}>
                Correct your application details below{isStudent ? " and upload a clearer college ID card image" : ""}, then resubmit for review.
              </p>

              <div className="grid-2">
                <div className="form-group">
                  <label className="form-label">Full Name</label>
                  <input className="input" required={isStudent} value={fullName} onChange={(e) => setFullName(e.target.value)} />
                </div>
                <div className="form-group">
                  <label className="form-label">Email</label>
                  <input className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
                </div>
              </div>

              <div className="grid-2">
                <div className="form-group">
                  <label className="form-label">{isStudent ? "Student ID Number" : "Faculty ID Number"}</label>
                  <input className="input" required value={idNumber} onChange={(e) => setIdNumber(e.target.value)} />
                </div>
                <div className="form-group">
                  <label className="form-label">Department</label>
                  <input className="input" required={isStudent} value={department} onChange={(e) => setDepartment(e.target.value)} />
                </div>
              </div>

              {isStudent && (
                <>
                  <div className="grid-2">
                    <div className="form-group">
                      <label className="form-label">Degree / Program</label>
                      <input className="input" required value={degreeProgram} onChange={(e) => setDegreeProgram(e.target.value)} />
                    </div>
                    <div className="form-group">
                      <label className="form-label">Year of Study</label>
                      <select className="select" value={yearOfStudy} onChange={(e) => setYearOfStudy(e.target.value)}>
                        <option value="1st Year">1st Year</option>
                        <option value="2nd Year">2nd Year</option>
                        <option value="3rd Year">3rd Year</option>
                        <option value="4th Year">4th Year</option>
                        <option value="Postgraduate">Postgraduate</option>
                      </select>
                    </div>
                  </div>
                  <div className="form-group">
                    <label className="form-label">Upload Clearer College ID Card Image *</label>
                    <input
                      className="input"
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      required
                      onChange={(e) => setIdCardFile(e.target.files?.[0] || null)}
                    />
                  </div>
                </>
              )}

              <button className="btn btn-primary" style={{ width: "100%" }} disabled={submitting}>
                {submitting ? "Resubmitting..." : "Resubmit Application"}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
