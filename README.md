# DEV/XP (v2)

AI roadmap (week-wise + day-wise) · GitHub / LeetCode / LinkedIn tracking · reminders · jobs · 3D-style UI.

## Run (Windows/Mac/Linux)

**Backend** (Python 3.10+) — run from THIS folder (the one containing `backend/`):
```bash
python -m venv .venv && source .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r backend/requirements.txt
cp backend/.env.example backend/.env                    # then fill it in
uvicorn backend.main:app --reload --port 8000
```
Tables are created automatically on startup (`create_all`). Old tables are untouched; new ones are added.

**Frontend** (Node 20+):
```bash
cd frontend
cp .env.example .env        # VITE_API_URL must use the SAME host as the redirect URIs below
npm install
npm run dev                 # http://localhost:5173
```

## backend/.env — what you must set
| Variable | Why |
|---|---|
| `DATABASE_URL` | `postgresql+psycopg2://user:pass@localhost:5432/devxp` |
| `JWT_SECRET_KEY` | any long random string |
| `FRONTEND_URL`, `FRONTEND_URLS` | `http://localhost:5173` (CORS + OAuth redirect) |
| `GITHUB_*`, `GOOGLE_*` | OAuth apps. Callback URLs: `http://localhost:8000/devxp/auth/github/callback` and `.../google/callback` |
| `SMTP_EMAIL`, `SMTP_PASSWORD` | verification codes + reminder emails (Gmail needs an App Password) |
| `ANTHROPIC_API_KEY` | **AI roadmap + suggestions.** Without it DevXP falls back to built-in templates |

**Use `localhost` everywhere OR `127.0.0.1` everywhere** (frontend URL, `VITE_API_URL`, redirect URIs). Mixing them breaks the OAuth state cookie.

## How the main features work
- **AI roadmap**: onboarding answers → outline call (N weeks) → one call per week (7 days × topics, minutes, search link). Runs in the background; the Roadmap page shows progress. If a week fails, that week is filled from templates. Max 16 weeks (`MAX_WEEKS` in `services/roadmap_ai.py`).
- **GitHub**: repos, stars, last commit, *committed today*, streak, languages, heatmap. "Connect GitHub" works for email/password users too. Private repos are not counted (minimum permissions).
- **LeetCode**: public username only (unofficial public GraphQL — can change without notice). Solved counts, solved today, daily challenge, weak topics, daily suggestions.
- **LinkedIn**: LinkedIn gives no API for posts/likes/connections. DevXP reads **your own data export** (.zip/.csv from LinkedIn → Settings → Data privacy → Get a copy of your data) + an "I was active today" button. Skills / post ideas / headline come from AI. Job links open filtered LinkedIn / Google job searches.
- **Reminders**: after your reminder hour (default 20:00 IST, editable) DevXP checks: no commit today, no LeetCode solve, roadmap tasks pending, no LinkedIn activity for 7 days (weekly), new job picks (Mondays). In-app bell + optional email + browser alerts. A background thread runs every 15 min; opening the dashboard also triggers a check. `Notifications → Check now` ignores the hour (for testing).

## Fixed from v1
Build error (`vite-env.d.ts`), tables never created, CORS defaults/500 without CORS headers, OAuth state host mismatch & wrong redirect port, OAuth users shown as "Developer", expired token not handled, partial profile update 500, unauthenticated dashboard route, brute-forceable email code, user deletion on expired code, login without verified email, OAuth email-linking takeover, GitHub token stored in plain text (now encrypted), JWT in URL query (now URL fragment).
Changing `JWT_SECRET_KEY` (or `TOKEN_ENCRYPTION_KEY`) later makes stored GitHub tokens unreadable — users just reconnect.
