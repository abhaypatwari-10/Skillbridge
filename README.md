# SkillBridge — Campus Freelancing & Talent Platform

SkillBridge connects verified students and faculty within a single college campus. Students can showcase skills, offer services, request project help, discover classmates, and collaborate via in-platform chat. Faculty can browse verified student profiles and approach students for work. One pre-created college administrator verifies accounts and moderates the platform.

## Tech Stack

- **Frontend:** React 18, React Router, Vite, Lucide Icons
- **Backend:** Python, FastAPI, SQLAlchemy, Argon2id (`argon2-cffi`), scikit-learn (local TF-IDF + skill-tag overlap recommendations)
- **Database:** PostgreSQL (with server-side sessions & CSRF tokens)
- **File Storage:** Local server storage outside public web roots (`backend/storage/`), served only after authorization checks

## Local Setup & Run Instructions

### 1. Configure Environment Variables

Copy `.env.example` to `.env` in the repository root and update values as needed:

```bash
cp .env.example .env
```

Key variables:
- `DATABASE_URL`: PostgreSQL connection string (e.g. `postgresql+psycopg://postgres:postgres@localhost:5432/skillbridge`)
- `SECRET_KEY`: Random secret key
- `ADMIN_EMAIL` / `ADMIN_PASSWORD`: Credentials for the single pre-created college admin account (bootstrapped automatically on startup)
- `MAX_UPLOAD_SIZE_MB`: Per-file limit for images, documents, and chat attachments (default `25`)
- `MAX_VIDEO_SIZE_MB`: Per-file limit for post video uploads (default `100`)
- `SMTP_HOST`: Leave empty for local development — emails and password reset links are logged safely to the server console.

### 2. Create the PostgreSQL Database

```bash
createdb skillbridge
```

### 3. Backend Setup & Demo Seed

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt

# Optional: load realistic single-campus demo data
python -m app.seed

# Start FastAPI server
uvicorn app.main:app --reload --port 8000
```

### 4. Frontend Setup

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173` in your desktop browser.

## Demo Accounts (after running `python -m app.seed`)

- **Admin:** `ADMIN_EMAIL` / `ADMIN_PASSWORD` from your `.env` (default in `.env.example`: `admin@campus.edu` / `ChangeMeAdmin123!`)
- **Approved Students** (password `CampusDemo123!`):
  - `aarav.sharma@campus.edu`
  - `meera.nair@campus.edu`
  - `rohan.verma@campus.edu`
  - `ananya.iyer@campus.edu`
- **Pending Student** (password `CampusDemo123!`): `kabir.patel@campus.edu`
- **Approved Faculty** (password `CampusDemo123!`): `dr.kulkarni@campus.edu`
- **Pending Faculty** (password `CampusDemo123!`): `prof.deshmukh@campus.edu`
