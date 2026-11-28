# SkillBridge — Full Project Build Prompt

You are an experienced full-stack engineer and product designer. Build **SkillBridge**, a polished, desktop-focused campus freelancing and talent platform for one college. Implement the application in the repository you have been given. Treat this document as the product requirements source of truth. Do not silently remove, contradict, or invent major product behavior. If a technical detail is unspecified, choose a simple, secure default and document it.

## 1. Product purpose

SkillBridge connects verified students within one college campus. Students can showcase skills, offer services, request project help, discover classmates, and communicate through in-platform chat. Faculty can find and approach students for work. One college administrator verifies accounts and moderates the platform.

This is a B.Tech Computer Science final-year major project. The result should be complete enough for a credible live demo, with clean architecture and a polished user experience.

## 2. Required technology and operating constraints

- Frontend: React.
- Backend: Python with FastAPI.
- Database: PostgreSQL.
- API style: REST.
- Authentication: server-side sessions stored in PostgreSQL; enforce roles and account states on the backend, not only in the UI.
- File storage: local server storage for the college demo. Keep file paths/configuration outside public web roots and serve files only after authorization checks.
- Deployment target: local computer or college network for the project demo. Prioritize desktop browsers; mobile optimization is not required.
- Do not integrate real payments, simulated checkout, payment-provider APIs, or external AI APIs.
- Recommendations are local and explainable: combine skill-tag overlap with TF-IDF/cosine similarity. Do not use ratings in recommendation ranking, and do not show match explanations in the UI.
- No public student registration for admins. There is exactly one pre-created college admin account.
- Never hard-code production credentials or secrets. Supply an `.env.example` and clear setup instructions.

## 3. Visual and interaction design

Use the product name **SkillBridge**. Create a professional, modern, trustworthy campus product UI. Use a consistent visual system, strong typography, clear hierarchy, thoughtful spacing, polished tables/cards/forms, useful empty states, loading states, and actionable error messages. The UI must feel like a finished product rather than a generic admin template.

Make a shared login screen with a clear role selector for **Student**, **Faculty**, and **Admin**. Registration is available to students and faculty; there is no admin signup. After authentication, route each role to a distinct dashboard. Keep navigation and actions appropriate to each role.

## 4. Roles, registration, and authentication

### Student registration
Collect:
- Full name
- Any email address (no email-ownership verification during registration)
- Student ID number
- College ID card image upload
- Department
- Degree/program
- Current year of study
- Password (minimum 8 characters)

Email and student ID must each be unique. The student ID and uploaded college ID image are private; other students must never see them. The admin manually checks the student ID and card against college records accessed separately; do not integrate with college systems. Delete the uploaded ID card image as soon as the admin reaches an approval/rejection decision, but retain the student ID and decision status.

### Faculty registration
Collect email, password (minimum 8 characters), and faculty ID. Faculty may use any email address; do not add email-ownership verification. An admin manually verifies the faculty ID before activating the account. Do not require a faculty-card upload unless the existing project context already contains that requirement; it was not decided.

### Account states and review
- Pending applicants can sign in but see only a verification-pending screen.
- The admin can approve or reject an application after checking the appropriate ID against college records outside the platform.
- Rejection requires a reason. The applicant sees the reason, can correct the application and/or upload a clearer student ID image, and resubmit for review.
- On approval or rejection, send an email notification. On next login, show the updated account status as well.
- Use a development-friendly email configuration: support SMTP via environment variables; when SMTP is not configured, log development email content/reset links safely to the server console so the local demo remains usable. Never expose secrets.
- No separate email verification at registration or after changing an email.

### Login and account security
- Students and faculty sign in with email and password. Their student/faculty ID is for admin verification, not the login name.
- The shared login screen has Student, Faculty, and Admin choices. After authentication, check the account role and state server-side and route to the matching dashboard.
- The admin is pre-created by the college, uses the same login screen, has one account, and needs no extra one-time sign-in verification. The college sets the initial admin password.
- Password reset uses a link sent to the registered email address. Use single-use, expiring reset tokens.
- Students must enter their current password before changing their email. The new email becomes the login email immediately without verification.
- Students can edit their profile details, but student ID and verification status are locked. Admins cannot edit profile fields; they can perform defined approve/reject/suspend/reactivate actions only.
- Prevent a user from accessing another role’s pages or data by changing a URL or API request.

## 5. Student experience

### Student dashboard and profile
The approved student dashboard has these main sections:
1. Browse Opportunities
2. Post a Service or Project
3. View/Edit Profile

A student profile includes full name, department, degree/program, year of study, email, short bio, skills, portfolio links, and average rating. Student email is visible to logged-in, approved students and admins. Student ID and ID-card image remain private. Only approved students and admins can view student profiles.

Students can edit their name, department/program/year, email, bio, skills, and portfolio links. Require the current password for email changes. Skills can be selected from suggestions or entered as custom skills. A new custom skill is added immediately to the shared skill suggestion list. The admin can rename or remove skills.

### Student directory
Approved students can browse and search a directory of approved student profiles. Provide a searchable list without directory filters. A profile has a Chat action.

### Posts
Students can create both:
- **Service offer**, e.g. “I can design a logo.”
- **Project request**, e.g. “I need help building a website.”

Post rules:
- A post title is required; description is optional.
- Category is required. The student may choose a suggested category or type a custom one.
- A custom category is added immediately to the shared category list. Admins cannot rename or remove categories.
- At least one skill tag is required. Custom skills are added immediately to the shared skill list; admins can manage the skill list.
- Deadline is optional.
- Do not include a budget/payment field. Payments are discussed and arranged outside SkillBridge.
- Students may attach images or common documents: PDF, Word, or PowerPoint. Allow any number of attachments, with a maximum of 25 MB per file.
- Posts do not require pre-approval. Once submitted, they appear immediately to authorized users.
- Students can edit or delete their own posts at any time.
- The admin can browse/search all published posts and hide or remove any post without entering a reason. Students cannot report posts.

Post lifecycle:
- Project requests: owner can set status to Open, In Progress, or Completed.
- Service offers: owner can set status to Open or Closed.

Browse Opportunities must support keyword search and filters for post type, category, and skills. Show skill-based recommendations first in the main opportunity list, mixed with other posts. Do not add a save/bookmark feature.

### Recommendations
Implement a local matching module that combines skill-tag overlap with TF-IDF/cosine text similarity between a student’s skills/profile text and post title/description. Do not use external AI APIs, ratings, or match-explanation text. Keep the scoring logic in a small, documented service that can be tuned later.

### Ratings
When a project is marked Completed, both participating students may optionally rate each other. Ratings are 1–5 stars only, no written comments. Each participant can rate the other once per completed project. Ratings are final and cannot be edited. Show average rating on the student profile to approved students. Ratings do not affect recommendation rankings.

## 6. Faculty experience

Faculty accounts have their own dashboard and are not student marketplace profiles. Faculty cannot create service offers or project requests, and must not get student posting/showcase controls. Faculty can browse approved student profiles and approach students for work through the existing in-platform chat. Faculty are verified by the admin using their faculty ID. Keep faculty functionality limited to finding/viewing students and contacting them; do not add faculty marketplace posts or public service listings.

## 7. Chat and communication

- Students can start a chat from a service/project post or from a student profile. The post shows the creator’s profile name (never college student ID) and a Chat action.
- Students can also approach one another from the student directory/profile. Faculty can approach students through the chat interface.
- Use one shared one-to-one conversation per pair of accounts, opened from either a post or profile. A recipient does not need to accept a chat request; messaging starts immediately.
- Support text and attachments. Allowed attachments: images, PDF, Word, and PowerPoint; any number of files; max 25 MB per file.
- Show in-platform notifications for new chat messages; no email message alerts.
- A user can edit or delete their own sent messages. Edited messages show an “Edited” label. Deletion removes the message for both participants.
- If a message is reported and later edited/deleted, retain the original reported version for the admin’s report review.
- Blocking a user prevents them from starting new chats and from sending messages in existing chats. Do not infer that blocking deletes chat history.

## 8. Reporting, moderation, and suspension

- Students can report a specific message or an entire conversation. There is no post-reporting feature.
- Admins do not routinely inspect chats. They can review a chat only after a student submits a report.
- For a report, the admin can see the reported message/conversation, nearby messages for context, and both profiles. The admin can open an attachment from the reported chat during that review.
- Admin actions on a report: dismiss it or suspend the reported student. No warning action.
- The report form’s reason-field design was not finalized; use a simple reason selector plus optional text, and keep it easy to change.
- Do not keep a general admin activity/audit log.
- When suspending an account, a reason is optional. If provided, show it to the suspended user; if omitted, show a generic “Your account is suspended. Contact the admin for details.” message.
- A suspended user cannot access the platform. Suspension permanently deletes all their posts and all their chat conversations for both participants. The admin may later reactivate the account, but deleted posts/conversations do not return.

## 9. Account deletion

Students can permanently delete their own account after entering their current password. Deletion removes the profile, posts, chats for both participants, and ratings. A student may later register again using the same student ID and email if available; the new account must go through verification again.

## 10. Admin dashboard

There is one pre-created admin account, with a separate admin dashboard. It should include:
- Summary counts: pending registrations, new chat reports, active posts, and student accounts.
- Aggregate campus charts: popular skills, service categories, completed projects. Do not rank individual students in analytics.
- Student/faculty verification queues with submitted details, decision controls, and rejection reason entry.
- Searchable student account management showing pending, active, rejected, and suspended statuses. Admin can approve/reject, suspend/reactivate, but cannot edit profile fields.
- Searchable all-post management with hide/remove actions and no required removal reason.
- Chat report queue. Open only reported conversations with context as described above.
- Skill-list management (rename/remove skills); category list is not editable by admin.
- New verification requests and chat reports appear in the dashboard; no admin email alerts.

## 11. Data and implementation expectations

Use a clear relational schema for accounts/roles, verification applications, profiles, skills/categories, posts, attachments, conversations, messages, message reports/report snapshots, blocks, reviews, notifications, and sessions. Use migrations or a documented schema initialization approach. Enforce uniqueness for emails and student IDs. Make database constraints and backend validation match the UI.

Use secure password hashing, session cookies with appropriate security settings, CSRF protection for cookie-authenticated state-changing requests, server-side role/state authorization, input validation, safe file-type/size checks, and parameterized database access. Store uploaded files outside the public static directory and authorize every download. Do not store payment credentials or card details because payments are outside the product.

Keep business logic separated into understandable modules. Provide helpful errors and empty/loading states. Ensure the app can start locally with documented commands and environment variables. Include realistic demo seed data for a single campus, but no real personal/student data. Provide demo setup instructions for the pre-created admin account through environment configuration rather than shipping a hard-coded production password.

## 12. Suggested build order

Implement in vertical slices:
1. Project structure, configuration, PostgreSQL connection, schema/migrations, polished visual foundation.
2. Shared role-selection login, student/faculty registration, sessions, role/status guards, pending/rejected screens, admin account bootstrap.
3. Admin verification and student/faculty profile/directory.
4. Service/project posts, attachments, search/filter, status controls, admin post management.
5. One-to-one chat, attachments, message edit/delete, blocks, report snapshots, admin report review.
6. Ratings, skill recommendations, campus analytics, in-app/email notifications, account deletion.
7. Finish UI consistency, seed data, and clear demo/run documentation.

Do not build every module as a disconnected mock screen. Prioritize end-to-end flows and connect the UI to real backend/database behavior. Keep the product demoable offline/on the college network. If scope or runtime limits force a phased implementation, complete the core registration → verification → post/search → chat flow first, then clearly report any unfinished items rather than pretending they work.
