# DEV/XP

**An AI-planned developer growth workspace.** Tell DEV/XP your goal, level and available time, and it builds a week-by-week, day-by-day roadmap. Then it tracks your real progress on GitHub, LeetCode and LinkedIn, helps you build projects and an ATS-ready resume, and nudges you when you slip. An assistant that knows DEV/XP (and its developer) answers your questions.

![Stack](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white)
![Stack](https://img.shields.io/badge/React_19-61DAFB?logo=react&logoColor=black)
![Stack](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Stack](https://img.shields.io/badge/Tailwind_v4-06B6D4?logo=tailwindcss&logoColor=white)
![Stack](https://img.shields.io/badge/PostgreSQL-4169E1?logo=postgresql&logoColor=white)

> Guiding principle: **finish rate over learning rate.**

---

## Features

### AI roadmap
- Onboarding answers (goal, level, experience, target, timeline, daily time, skills) are sent to NVIDIA Nemotron 3 Ultra.
- Two-step generation: a plan outline for N weeks, then one call per week with 7 days of topics (type, minutes, resource search link).
- Runs in the background; the UI shows live progress. If a week fails, it is filled from built-in templates, so a plan is always complete.
- Tick tasks to track progress and study streak. "Move today to first unfinished day" re-aligns the plan if you miss days.
- Works without an API key too (template roadmap).

### Projects, resume and assistant
- **Projects:** add projects (description, tech stack, repo/live links, resume highlights), upload files (PDF, images, zip, docs; 10 MB each, 10 per project), import from GitHub, and get AI project ideas for your goal.
- **Resume builder:** single-column ATS-friendly resume, live preview (Classic / Modern), auto-save, AI summary and bullet rewriting, project import, explainable ATS score (0-100) with tips, job-description keyword match, PDF export (browser *Save as PDF*, text stays selectable) and .txt export.
- **Assistant:** chatbot that knows DEV/XP and its developer (edit `backend/knowledge/*.md`), plus your own goal and progress. Works logged-out on the landing page (rate-limited) and inside the app. Works without an AI key too, by quoting the knowledge files.

### Integrations
| Source | What you see |
|---|---|
| **GitHub** | Repos, stars, last commit, *committed today?*, current and longest streak, languages, contribution heatmap, top repos |
| **LeetCode** | Solved (easy / medium / hard), *solved today?*, streak, daily challenge, weakest topics, daily problem suggestions, recent submissions |
| **LinkedIn** | Connections, posts, reactions, skills, last activity, profile strength score, skills to add, headline and post ideas |

### Reminders and notifications
At your reminder time (default 20:00 IST), DEV/XP checks:
- no commit today
- no LeetCode problem solved today
- roadmap tasks still pending today
- no LinkedIn activity for 7 days (weekly)
- fresh job suggestions (Mondays)

Delivered as an in-app bell, optional email, and browser alerts.

### Jobs
Role suggestions matched to your goal, with one-click filtered LinkedIn and Google job searches.

### Auth and UI
Email + password sign-up that is **saved only after the 6-digit email code is verified** (until then it is just a pending sign-up), GitHub and Google OAuth. UI palette: midnight navy (60%), powder blue (30%), orange (10%), with dark and light themes, a collapsible premium sidebar, and a landing page with a swinging pendulum (straight rope) whose bob is the DEV/XP logo, with a big question revealed behind it on every half swing.

---

## Tech stack

- **Backend:** FastAPI, SQLAlchemy 2, PostgreSQL, PyJWT, bcrypt, Fernet encryption for stored tokens
- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, TanStack Query, Motion, React Router, Sonner, react-markdown, lucide-react
- **AI:** NVIDIA NIM API, Nemotron 3 Ultra (OpenAI-compatible, plain `requests`)

---

## Project structure

```
DevXP/
├── backend/
│   ├── main.py                  # app, CORS, startup (creates tables, starts reminder loop)
│   ├── database/                # engine, session, Base
│   ├── knowledge/               # devxp.md, developer.md: what the chatbot knows (edit these)
│   ├── uploads/                 # project files (created automatically, keep out of git)
│   ├── models/                  # users, profiles, roadmap_plans, task_progress, integrations, notifications, projects, resumes
│   ├── repositories/            # DB access (users, profiles, email verification)
│   ├── routers/                 # auth, login, verification, profile, roadmap, github, projects, resume, chat,
│   │                            # integrations (LeetCode/LinkedIn/jobs), notifications, overview
│   ├── services/                # roadmap_ai, claude_service (NVIDIA client), chat_service, resume_service, project_service, github_service, leetcode_service,
│   │                            # linkedin_service, suggestions_service, notification_service, ...
│   ├── requirements.txt
│   └── .env.example
└── frontend/
    └── src/
        ├── pages/               # Landing, Auth, Onboarding, Dashboard, Roadmap, Projects, Resume,
        │                        # Assistant, Integrations, Jobs, Notifications, Profile
        ├── components/          # Pendulum, Layout (sidebar), Chat, Modal, Tilt, Scene3D, theme, Brand icons, ui
        ├── api.ts  auth.tsx  data.tsx  types.ts  styles.css
        └── ...
```

---

## Getting started

### Prerequisites
- Python 3.10+
- Node.js 20+
- PostgreSQL (create a database, e.g. `CREATE DATABASE devxp;`)

### 1. Backend

Run these from the folder that **contains** `backend/`:

```bash
python -m venv .venv
# Windows: .venv\Scripts\activate      Mac/Linux: source .venv/bin/activate
pip install -r backend/requirements.txt

# create backend/.env from the template, then fill it in
copy backend\.env.example backend\.env        # Mac/Linux: cp backend/.env.example backend/.env

python -m uvicorn backend.main:app --reload --port 8000
```

Tables are created automatically on startup. API docs: http://localhost:8000/docs

### 2. Frontend

```bash
cd frontend
copy .env.example .env        # Mac/Linux: cp .env.example .env
npm install
npm run dev                   # http://localhost:5173
```

### 3. Environment variables (`backend/.env`)

| Variable | Required | Notes |
|---|---|---|
| `DATABASE_URL` | yes | `postgresql+psycopg2://user:password@localhost:5432/devxp` |
| `JWT_SECRET_KEY` | yes | any long random string |
| `FRONTEND_URL` | yes | `http://localhost:5173` (OAuth redirects back here) |
| `FRONTEND_URLS` | yes | comma-separated allowed origins (CORS) |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `GITHUB_REDIRECT_URI` | for GitHub login/connect | callback: `http://localhost:8000/devxp/auth/github/callback` |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` | for Google login | callback: `http://localhost:8000/devxp/auth/google/callback` |
| `SMTP_EMAIL`, `SMTP_PASSWORD` | for verification codes and reminder emails | Gmail needs an App Password |
| `NVIDIA_API_KEY` | for AI roadmap, chatbot, resume and project AI | from build.nvidia.com, starts with `nvapi-`; no quotes or spaces. Without it, templates / knowledge-file answers are used |
| `NVIDIA_MODEL` | no | defaults to `nvidia/nemotron-3-ultra-550b-a55b` |
| `NVIDIA_ENABLE_THINKING` | no | `0` (default) is faster; `1` enables reasoning mode |
| `DEV_PRINT_CODES` | no | `1` prints the sign-up code in the server console instead of e-mailing it (local testing without SMTP only) |
| `UPLOAD_DIR` | no | where project files are stored (default `backend/uploads`) |
| `TOKEN_ENCRYPTION_KEY` | no | separate key for encrypting GitHub tokens (defaults to `JWT_SECRET_KEY`) |
| `COOKIE_SECURE` | no | set `1` in production (HTTPS) |
| `ENABLE_SCHEDULER` | no | set `0` to disable the background reminder loop |

`frontend/.env`: `VITE_API_URL=http://localhost:8000`

> **Use the same host everywhere.** Either `localhost` or `127.0.0.1`, in `VITE_API_URL`, `FRONTEND_URL(S)` and the OAuth redirect URIs. Mixing them breaks the OAuth state cookie ("Invalid OAuth state").

### GitHub OAuth app
GitHub → Settings → Developer settings → OAuth Apps → New. Homepage `http://localhost:5173`, callback `http://localhost:8000/devxp/auth/github/callback`. DEV/XP requests only `read:user user:email`, so private repositories are not counted.

---

## How the integrations work

- **GitHub:** OAuth token (stored encrypted) + GitHub REST/GraphQL API. "Committed today" uses your contribution calendar in your timezone.
- **LeetCode:** only your public username is needed. It uses LeetCode's unofficial public GraphQL endpoint, which can change without notice.
- **LinkedIn:** LinkedIn gives apps no API for posts, likes or connections, and scraping violates its terms. So DEV/XP reads **your own data export**: LinkedIn → Settings → Data privacy → *Get a copy of your data* (Connections, Skills, Shares, Reactions, Profile), then upload the `.zip` on the LinkedIn tab. An "I was active today" button records activity between exports.

---

## API overview

All routes are under `/devxp` and (except auth and verification) need `Authorization: Bearer <token>`.

| Area | Endpoints |
|---|---|
| Auth | `POST /signup`, `POST /authenticate_user`, `GET/PATCH /me`, `GET /auth/github`, `GET /auth/google` |
| Verification | `POST /sendcode`, `POST /verifycode` |
| Profile | `GET/POST/PUT /profile/{user_id}` |
| Roadmap | `POST /roadmap/generate`, `GET /roadmap`, `PATCH /roadmap/tasks`, `POST /roadmap/reschedule` |
| Dashboard | `GET /overview` |
| Projects | `GET/POST /projects`, `PUT/DELETE /projects/{id}`, `GET /projects/suggestions`, `POST /projects/import-github`, `POST /projects/{id}/ai-bullets`, `POST/GET/DELETE /projects/{id}/files` |
| Resume | `GET/PUT /resume`, `POST /resume/score`, `POST /resume/ai` |
| Assistant | `POST /chat`, `POST /chat/public` |
| GitHub | `GET /github/stats`, `POST /github/connect-url`, `DELETE /github` |
| LeetCode | `PUT /leetcode/username`, `GET /leetcode`, `GET /leetcode/suggestions` |
| LinkedIn | `PUT /linkedin/url`, `POST /linkedin/import`, `POST /linkedin/checkin`, `GET /linkedin`, `GET /linkedin/suggestions` |
| Jobs | `GET /jobs` |
| Notifications | `GET /notifications`, `POST /notifications/check`, `POST /notifications/read-all` |
| Settings | `GET/PUT /integrations/settings` |

---

## Security notes

- Passwords hashed with bcrypt; GitHub tokens encrypted at rest (Fernet).
- Email verification codes are hashed, expire in 10 minutes, and are rate-limited (cooldown + hourly cap + attempt limit).
- A sign-up creates no account until the emailed code is verified; unverified sign-ups expire after 24 hours.
- Login requires a verified email. OAuth account linking only trusts provider-verified emails.
- OAuth login returns the JWT in the URL **fragment**, which is removed from history immediately.
- Every data route checks the logged-in user; there are no public per-user endpoints.

---

## Troubleshooting

| Problem | Fix |
|---|---|
| `Expected string or URL object, got None` | `DATABASE_URL` not found. Create `backend/.env` (copy `.env.example`) and set it. |
| `No module named backend` | Run uvicorn from the folder that contains `backend/`, not from inside it. |
| Browser shows "Failed to fetch" or a CORS error | Check the backend terminal for the real error; make sure `FRONTEND_URLS` includes your frontend URL. |
| `Invalid OAuth state` | Use the same host (`localhost` or `127.0.0.1`) everywhere. |
| Verification email not arriving | Set `SMTP_EMAIL` and `SMTP_PASSWORD` (Gmail App Password). For local testing set `DEV_PRINT_CODES=1` and read the code in the uvicorn terminal. Sign-up shows an error and saves nothing if the email cannot be sent. |
| Roadmap says "Template based" | Add a valid `NVIDIA_API_KEY` to `backend/.env`, restart uvicorn, regenerate. `401 ... Missing dot delimiter` means the key is wrong. |
| Chatbot only quotes notes | AI key missing or invalid; the assistant falls back to `backend/knowledge/*.md`. |
| Stored GitHub tokens stop working | You changed `JWT_SECRET_KEY` / `TOKEN_ENCRYPTION_KEY`; users just reconnect GitHub. |

---

## Roadmap ideas

- Streaming chatbot replies
- Alembic migrations
- Refresh tokens
- Docker compose (API + Postgres + frontend)
- Web push notifications
- More job sources

---

## License

Personal project. Add a license of your choice before publishing.
