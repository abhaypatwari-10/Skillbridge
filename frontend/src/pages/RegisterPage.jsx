import React, { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { apiRequest } from "../api";

export default function RegisterPage() {
  const [searchParams] = useSearchParams();
  const initialRole = searchParams.get("role") === "faculty" ? "faculty" : "student";
  const [role, setRole] = useState(initialRole);

  // Student fields
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [studentId, setStudentId] = useState("");
  const [department, setDepartment] = useState("");
  const [degreeProgram, setDegreeProgram] = useState("");
  const [yearOfStudy, setYearOfStudy] = useState("1st Year");
  const [password, setPassword] = useState("");
  const [idCardFile, setIdCardFile] = useState(null);

  // Faculty fields
  const [facultyId, setFacultyId] = useState("");
  const [facultyName, setFacultyName] = useState("");
  const [facultyDept, setFacultyDept] = useState("");

  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSuccessMsg("");
    setSubmitting(true);

    try {
      if (role === "student") {
        if (!idCardFile) {
          throw new Error("Please upload an image of your college ID card.");
        }
        const fd = new FormData();
        fd.append("full_name", fullName);
        fd.append("email", email);
        fd.append("student_id_number", studentId);
        fd.append("department", department);
        fd.append("degree_program", degreeProgram);
        fd.append("year_of_study", yearOfStudy);
        fd.append("password", password);
        fd.append("id_card_image", idCardFile);
        const res = await apiRequest("/api/auth/register/student", {
          method: "POST",
          body: fd,
          isFormData: true,
        });
        setSuccessMsg(res.message);
      } else {
        const res = await apiRequest("/api/auth/register/faculty", {
          method: "POST",
          body: {
            email,
            password,
            faculty_id_number: facultyId,
            full_name: facultyName || null,
            department: facultyDept || null,
          },
        });
        setSuccessMsg(res.message);
      }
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
          <div>
            <h2 style={{ fontSize: 22 }}>Create SkillBridge Account</h2>
            <p style={{ margin: "4px 0 0", fontSize: 13.5, color: "var(--text-muted)" }}>
              Accounts require college administrator verification before full access.
            </p>
          </div>
          <Link to="/login" className="btn btn-secondary btn-sm">
            Back to Sign In
          </Link>
        </div>

        <div className="role-tabs" style={{ gridTemplateColumns: "1fr 1fr" }}>
          <button
            type="button"
            className={`role-tab ${role === "student" ? "active" : ""}`}
            onClick={() => {
              setRole("student");
              setError("");
              setSuccessMsg("");
            }}
          >
            Student Registration
          </button>
          <button
            type="button"
            className={`role-tab ${role === "faculty" ? "active" : ""}`}
            onClick={() => {
              setRole("faculty");
              setError("");
              setSuccessMsg("");
            }}
          >
            Faculty Registration
          </button>
        </div>

        {error && <div className="alert alert-error">{error}</div>}
        {successMsg && (
          <div className="alert alert-success">
            <div>
              <strong>Submitted!</strong> {successMsg}{" "}
              <Link to="/login" style={{ fontWeight: 600 }}>
                Sign in to check status
              </Link>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit}>
          {role === "student" ? (
            <>
              <div className="grid-2">
                <div className="form-group">
                  <label className="form-label">Full Name *</label>
                  <input className="input" required value={fullName} onChange={(e) => setFullName(e.target.value)} />
                </div>
                <div className="form-group">
                  <label className="form-label">Email Address *</label>
                  <input className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
                </div>
              </div>

              <div className="grid-2">
                <div className="form-group">
                  <label className="form-label">Student ID Number *</label>
                  <input
                    className="input"
                    required
                    value={studentId}
                    onChange={(e) => setStudentId(e.target.value)}
                    placeholder="e.g. CS2023-014"
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Department *</label>
                  <input
                    className="input"
                    required
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    placeholder="e.g. Computer Science"
                  />
                </div>
              </div>

              <div className="grid-2">
                <div className="form-group">
                  <label className="form-label">Degree / Program *</label>
                  <input
                    className="input"
                    required
                    value={degreeProgram}
                    onChange={(e) => setDegreeProgram(e.target.value)}
                    placeholder="e.g. B.Tech"
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Current Year of Study *</label>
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
                <label className="form-label">College ID Card Image * (PNG/JPG/WebP, max 25 MB)</label>
                <input
                  className="input"
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  required
                  onChange={(e) => setIdCardFile(e.target.files?.[0] || null)}
                />
                <small style={{ color: "var(--text-muted)" }}>
                  Private: only viewed by the college admin during verification and deleted immediately after decision.
                </small>
              </div>
            </>
          ) : (
            <>
              <div className="grid-2">
                <div className="form-group">
                  <label className="form-label">Email Address *</label>
                  <input className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
                </div>
                <div className="form-group">
                  <label className="form-label">Faculty ID Number *</label>
                  <input
                    className="input"
                    required
                    value={facultyId}
                    onChange={(e) => setFacultyId(e.target.value)}
                    placeholder="e.g. FAC-CSE-101"
                  />
                </div>
              </div>
              <div className="grid-2">
                <div className="form-group">
                  <label className="form-label">Full Name (Optional)</label>
                  <input className="input" value={facultyName} onChange={(e) => setFacultyName(e.target.value)} />
                </div>
                <div className="form-group">
                  <label className="form-label">Department (Optional)</label>
                  <input className="input" value={facultyDept} onChange={(e) => setFacultyDept(e.target.value)} />
                </div>
              </div>
            </>
          )}

          <div className="form-group">
            <label className="form-label">Password * (minimum 8 characters)</label>
            <input
              className="input"
              type="password"
              minLength={8}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          <button className="btn btn-primary" style={{ width: "100%" }} disabled={submitting}>
            {submitting ? "Submitting..." : "Submit Registration"}
          </button>
        </form>
      </div>
    </div>
  );
}
