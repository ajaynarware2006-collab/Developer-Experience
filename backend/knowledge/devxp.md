# DEV/XP: product knowledge
<!-- Edit this file: the chatbot reads it on every question. -->

## What DEV/XP is
DEV/XP is an AI-planned developer growth workspace for students and early-career developers. You tell it your goal,
level, timeline and daily time, and it builds a week-by-week, day-by-day roadmap. It then tracks your real progress
on GitHub, LeetCode and LinkedIn and reminds you when you slip. Philosophy: "finish rate over learning rate".

## Features
- **AI roadmap**: onboarding answers go to an LLM (NVIDIA Nemotron 3 Ultra). It first creates an outline of N weeks,
  then one call per week for 7 days of topics (type learn/practice/build/revise, minutes). If the AI is unavailable,
  built-in templates are used. Tasks can be ticked; progress and study streak update. "Move today to first unfinished day"
  re-aligns the plan.
- **GitHub integration**: repos, stars, last commit, "committed today?", current/longest streak, languages, heatmap, top repos.
  Connected with GitHub OAuth (minimum permissions: read:user, user:email). Private repos are not counted.
- **LeetCode integration**: public username only. Solved (easy/medium/hard), solved today, streak, daily challenge,
  weak topics, suggested problems. Uses LeetCode's unofficial public GraphQL endpoint.
- **LinkedIn integration**: LinkedIn offers no API for posts/likes/connections, so DEV/XP reads the user's own LinkedIn
  data export (.zip) plus an "I was active today" button. Shows connections, posts, reactions, skills, profile strength,
  skills to add, post ideas.
- **Reminders**: at the user's reminder time (default 20:00 IST) DEV/XP checks: no commit today, no LeetCode solve,
  roadmap tasks pending, no LinkedIn activity for 7 days, weekly job suggestions. Delivered as in-app notifications,
  optional email and browser alerts.
- **Jobs**: role suggestions matched to the goal with filtered LinkedIn and Google job-search links.
- **Projects**: add projects (title, description, tech stack, repo/live links, highlights), upload project files
  (PDF, images, zip, docs; max 10 MB each), import from GitHub, and get AI project ideas tailored to the goal and skills.
- **Resume builder**: ATS-friendly single-column resume with live preview, two templates, auto-save, AI help for the
  summary and bullet points, an explainable ATS score (0-100) with tips, and job-description keyword matching.
  Export to PDF via the browser's Save-as-PDF (text stays selectable, which ATS parsers need).
- **Assistant**: this chatbot. It knows DEV/XP, its developer, and the user's own goal and progress.

## How it works (3 steps)
1. Answer a few questions (goal, level, about you, timeline, time per day, skills).
2. Get a personalised week-wise, day-wise roadmap.
3. Stay consistent: connect GitHub/LeetCode/LinkedIn, tick tasks, build projects, build a resume, get nudged.

## Tech stack
- Backend: FastAPI, SQLAlchemy 2, PostgreSQL, JWT auth, bcrypt, Fernet-encrypted OAuth tokens.
- Frontend: React 19, TypeScript, Vite, Tailwind CSS v4, TanStack Query, Motion.
- AI: NVIDIA NIM API with Nemotron 3 Ultra (OpenAI-compatible).
- Auth: email + password with 6-digit email verification (the account is created only after the code is verified), GitHub OAuth, Google OAuth.

## Privacy and security
Passwords are hashed with bcrypt. GitHub tokens are stored encrypted. Verification codes are hashed, expire in 10 minutes
and are rate-limited. Every data route checks the logged-in user. Project files are only downloadable by their owner.

## Common questions
- Is it free? DEV/XP is a personal/student project; there is no pricing page. (Developer can update this line.)
- Can it get my LinkedIn posts automatically? No. LinkedIn does not allow that. Use the data export.
- Why is my roadmap "Template based"? The AI key is missing or the AI call failed; regenerate after fixing the key.
- How do I get an NVIDIA API key? build.nvidia.com -> Nemotron 3 Ultra model page -> Get API Key (starts with nvapi-).
