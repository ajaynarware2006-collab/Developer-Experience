"""AI (or template) project ideas that make a portfolio / resume stronger."""
from backend.repositories.profile_repository import get_profile_by_user_id
from backend.services import claude_service
from backend.services.suggestions_service import SYSTEM, _cached, _store

TEMPLATES = {
    "ai": [
        ("RAG Document Q&A Assistant", "Upload PDFs and ask questions with cited answers.", ["Python", "FastAPI", "LLM API", "Vector DB", "React"], "Medium", 10),
        ("Explainable Fraud Detection Dashboard", "Train a fraud model and explain every prediction with SHAP.", ["Python", "scikit-learn", "SHAP", "Streamlit"], "Medium", 8),
        ("Resume–Job Matcher (NLP)", "Score resumes against job descriptions using embeddings.", ["Python", "NLP", "Embeddings", "FastAPI"], "Medium", 9),
        ("AI Code Review Bot", "A GitHub app that reviews pull requests with an LLM.", ["Python", "GitHub API", "LLM API", "Docker"], "Hard", 14),
    ],
    "backend": [
        ("URL Shortener with Analytics", "Short links, click analytics, rate limiting and caching.", ["FastAPI", "PostgreSQL", "Redis", "Docker"], "Easy", 5),
        ("Job Queue & Notification Service", "Background jobs with retries and email/webhook delivery.", ["Python", "Redis", "Celery", "PostgreSQL"], "Medium", 9),
        ("Multi-tenant SaaS API", "Auth, roles, billing hooks and audit logs.", ["FastAPI", "PostgreSQL", "JWT", "Docker"], "Hard", 14),
    ],
    "frontend": [
        ("Developer Portfolio with CMS", "Animated portfolio with blog and project pages.", ["React", "TypeScript", "Tailwind", "Vite"], "Easy", 6),
        ("Kanban Board with Drag & Drop", "Realtime-feeling board with offline support.", ["React", "TypeScript", "dnd-kit", "IndexedDB"], "Medium", 8),
        ("Design-system Component Library", "Accessible, documented, tested components.", ["React", "Storybook", "Testing Library"], "Hard", 12),
    ],
    "full": [
        ("Team Task Manager", "Auth, projects, tasks, comments, notifications.", ["React", "FastAPI", "PostgreSQL", "JWT"], "Medium", 10),
        ("Campus Recruitment Portal", "Students, recruiters and admins with applications and status tracking.", ["React", "FastAPI", "PostgreSQL"], "Hard", 16),
        ("Expense Tracker with Insights", "Charts, budgets and monthly reports.", ["React", "Node.js", "SQL", "Charts"], "Easy", 6),
    ],
    "data": [
        ("Sales Forecasting Dashboard", "Time-series forecasting with an interactive dashboard.", ["Python", "pandas", "Prophet", "Streamlit"], "Medium", 8),
        ("Customer Churn Analysis", "EDA, modelling and business recommendations.", ["Python", "scikit-learn", "SQL", "Tableau"], "Easy", 6),
    ],
    "devops": [
        ("CI/CD Pipeline for a Web App", "Build, test, scan and deploy on every push.", ["GitHub Actions", "Docker", "AWS", "Terraform"], "Medium", 7),
        ("Monitoring Stack", "Metrics, logs and alerts for a sample service.", ["Prometheus", "Grafana", "Docker", "Linux"], "Medium", 8),
    ],
    "default": [
        ("Personal Finance Analytics System", "Track, categorise and visualise spending.", ["Python", "pandas", "Streamlit", "SQL"], "Easy", 6),
        ("Developer Progress Tracker", "Track GitHub, LeetCode and goals in one place.", ["Python", "FastAPI", "React"], "Medium", 10),
        ("Real-time Chat App", "Rooms, presence and message history.", ["WebSockets", "FastAPI", "React", "PostgreSQL"], "Medium", 9),
    ],
}


def _bucket(goal: str) -> str:
    g = (goal or "").lower()
    for key, name in (("ai", "ai"), ("machine", "ai"), ("data", "data"), ("full", "full"), ("backend", "backend"), ("frontend", "frontend"),
                      ("devops", "devops"), ("cloud", "devops")):
        if key in g:
            return name
    return "default"


def suggestions(user_id: int, existing_titles: list[str], refresh: bool = False) -> dict:
    cached = _cached(user_id, "projects", 3, refresh)
    if cached and not refresh:
        return cached
    p = get_profile_by_user_id(user_id)
    if p is None:
        return {"ideas": [], "message": "Complete onboarding first."}
    result = None
    if claude_service.is_configured():
        try:
            result = claude_service.call_claude_json(SYSTEM, f"""Learner: goal={p.career_goal}, level={p.experience_level}, target={p.target}, skills={[s.skill for s in p.skills]}.
Already built (do not repeat): {existing_titles[:12]}.
Suggest 5 portfolio projects that make recruiters stop scrolling for this goal and level. Mix one quick win and one ambitious flagship.
Return JSON: {{"ideas": [{{"title": "...", "pitch": "one sentence", "why": "why recruiters care", "difficulty": "Easy|Medium|Hard", "days": 7,
"tech_stack": ["..."], "features": ["4 concrete features"], "resume_bullets": ["2 example bullets, no invented numbers"]}}]}}""", max_tokens=2200)
            if not isinstance(result.get("ideas"), list):
                result = None
        except Exception:
            result = None
    if not result:
        lower = {t.lower() for t in existing_titles}
        ideas = [{"title": t, "pitch": pitch, "why": "A realistic, finishable project that shows the skills recruiters screen for.",
                  "difficulty": diff, "days": days, "tech_stack": stack,
                  "features": ["Clean README with screenshots", "Authentication or data persistence", "Deployed demo link", "Tests for the core logic"],
                  "resume_bullets": [f"Built {t} using {', '.join(stack[:3])}.", "Documented setup and deployed a live demo."]}
                 for t, pitch, stack, diff, days in TEMPLATES[_bucket(p.career_goal)] if t.lower() not in lower]
        result = {"ideas": ideas, "template": True}
    result["ideas"] = result["ideas"][:6]
    return _store(user_id, "projects", result)
