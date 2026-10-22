# DEV/XP Frontend

A React + TypeScript + Vite frontend designed to sit alongside the existing FastAPI backend. The UI includes a landing page, signup, email verification, login, multi-step onboarding, dashboard, roadmap, integrations, and editable developer profile.

## 1. Requirements
- Node.js 20+ recommended
- Existing DEV/XP FastAPI backend and PostgreSQL database

## 2. Start the frontend

```bash
cd frontend
npm install
```

Copy `.env.example` to `.env` and set `VITE_API_URL` to the backend origin. By default it uses `http://127.0.0.1:8000`.

```bash
npm run dev
```

Open the Vite URL shown in the terminal (normally `http://localhost:5173`).

## 3. Backend CORS

The backend's `FRONTEND_URLS` currently defaults to `http://localhost:3000`. Add the Vite origin to your backend `.env`:

```env
FRONTEND_URLS=http://localhost:5173,http://127.0.0.1:5173
```

Restart FastAPI after changing CORS.

## 4. Existing backend routes used

- `POST /devxp/signup`
- `POST /devxp/sendcode`
- `POST /devxp/verifycode`
- `POST /devxp/authenticate_user`
- `GET /devxp/me`
- `POST /devxp/logout`
- `GET /devxp/profile/{user_id}`
- `POST /devxp/profile/{user_id}`
- `PUT /devxp/profile/{user_id}`
- `GET /devxp/dashboard/{user_id}`
- `GET /devxp/roadmap/{user_id}`
- `PATCH /devxp/roadmap/{user_id}/tasks/{task_id}?completed=true|false`
- `GET /devxp/github/stats`

Profile onboarding fields are sent using the backend schema: `career_goal`, `experience_level`, `experience`, `target`, `timeline`, `daily_time`, and `skills`.

## Important integration notes
- The frontend uses the bearer token returned by `/devxp/authenticate_user`, and also includes cookies (`credentials: include`) to match the backend's existing auth dependency.
- Signup and email verification use the existing backend endpoints. The backend must have its email service configured for sending verification codes.
- GitHub stats calls the existing backend endpoint. LinkedIn and LeetCode are currently external quick links, not OAuth/API integrations.
- The current backend dashboard route returns a snapshot and the roadmap route generates/persists a roadmap when requested. The dashboard will show a helpful empty state if the profile/roadmap is not ready.
- For production, move auth tokens out of `localStorage` and rely on secure HttpOnly cookies; ensure HTTPS and configure the backend cookie `secure` flag appropriately.
