"""AI (or template) suggestions for LinkedIn, jobs and LeetCode. Cached in user_integrations.ai_cache."""
from datetime import timedelta
from urllib.parse import quote_plus

from backend.repositories.profile_repository import get_profile_by_user_id
from backend.services import claude_service
from backend.services.integration_store import get_integration, update_integration
from backend.services.timeutil import iso, today_in, utcnow

SYSTEM = ("You are DevXP's career coach for students and early-career developers in India. Be specific and practical. "
          "Respond with ONLY valid JSON, no markdown.")


def _profile_ctx(user_id: int) -> dict | None:
    p = get_profile_by_user_id(user_id)
    if p is None:
        return None
    return {"career_goal": p.career_goal, "level": p.experience_level, "target": p.target,
            "skills": [s.skill for s in p.skills], "about": p.experience}


def _cached(user_id: int, key: str, max_age_days: float, refresh: bool):
    ai = get_integration(user_id).ai_cache or {}
    item = ai.get(key)
    if item and not refresh:
        from datetime import datetime
        age = utcnow() - datetime.fromisoformat(item["at"].rstrip("Z"))
        if age < timedelta(days=max_age_days):
            return item["data"]
    return None


def _store(user_id: int, key: str, data: dict) -> dict:
    ai = dict(get_integration(user_id).ai_cache or {})
    ai[key] = {"at": iso(utcnow()), "data": data}
    update_integration(user_id, ai_cache=ai)
    return data


# --------------------------------------------------------------------------- LinkedIn
def linkedin_suggestions(user_id: int, linkedin: dict, refresh: bool = False) -> dict:
    cached = _cached(user_id, "linkedin", 7, refresh)
    if cached:
        return cached
    ctx = _profile_ctx(user_id) or {}
    have = [s.lower() for s in linkedin.get("skills", [])]
    result = None
    if claude_service.is_configured():
        try:
            prompt = f"""Learner: {ctx}
Their LinkedIn right now: headline={linkedin.get('headline')!r}, skills={linkedin.get('skills', [])}, connections={linkedin.get('connections')}, posts_90d={linkedin.get('posts_90d')}, positions={linkedin.get('positions')}.
Return JSON: {{"skills_to_add": [{{"skill": "...", "why": "short reason"}}] (6 items, not already listed),
"headline": "a strong headline under 120 chars",
"about_tips": ["3 short tips for the About section"],
"post_ideas": [{{"title": "...", "angle": "one sentence on what to write"}}] (4 items, based on what they are learning/building),
"profile_actions": ["3 concrete profile improvements"]}}"""
            result = claude_service.call_claude_json(SYSTEM, prompt, max_tokens=1800)
        except Exception:
            result = None
    if not result:
        wanted = [s for s in ctx.get("skills", []) if s.lower() not in have]
        goal = ctx.get("career_goal", "Software Engineer")
        result = {
            "skills_to_add": [{"skill": s, "why": "Listed in your DevXP profile but missing on LinkedIn"} for s in wanted[:6]]
                             or [{"skill": "Git", "why": "Expected for every developer role"}, {"skill": "SQL", "why": "Asked in most interviews"}],
            "headline": f"{goal} | {', '.join(ctx.get('skills', [])[:3])}".strip(" |"),
            "about_tips": ["Start with what you build and for whom.", "Mention 2–3 projects with links.", "End with what role you are looking for."],
            "post_ideas": [{"title": "What I built this week", "angle": "Share a short demo/GIF of your latest project and one thing you learned."},
                           {"title": "A bug that cost me hours", "angle": "Explain the bug and the fix, it helps others and shows depth."},
                           {"title": "My learning roadmap", "angle": "Post your DevXP weekly plan and ask for feedback."},
                           {"title": "A DSA pattern explained", "angle": "Teach one LeetCode pattern in 5 lines."}],
            "profile_actions": linkedin.get("strength_tips", [])[:3],
            "template": True,
        }
    return _store(user_id, "linkedin", result)


# --------------------------------------------------------------------------- Jobs
def _job_links(query: str, location: str = "India", internship: bool = False) -> dict:
    li = f"https://www.linkedin.com/jobs/search/?keywords={quote_plus(query)}&location={quote_plus(location)}&f_TPR=r604800"
    if internship:
        li += "&f_E=1"
    return {"linkedin": li, "google": f"https://www.google.com/search?q={quote_plus(query + ' ' + location)}&ibp=htl;jobs"}


def job_suggestions(user_id: int, refresh: bool = False) -> dict:
    cached = _cached(user_id, "jobs", 7, refresh)
    if cached:
        return cached
    ctx = _profile_ctx(user_id)
    if ctx is None:
        return {"roles": [], "message": "Complete onboarding first."}
    internship = "intern" in (ctx.get("target") or "").lower()
    roles = None
    if claude_service.is_configured():
        try:
            prompt = f"""Learner: {ctx}
Suggest 6 job/internship search targets that fit them right now (India-friendly, include a mix of product companies and startups).
Return JSON: {{"roles": [{{"title": "...", "level": "Intern|Entry|Junior", "why": "one sentence", "keywords": "search keywords", "skills_to_highlight": ["..."]}}],
"company_types": [{{"type": "e.g. Fintech startups", "examples": ["3 real company names"], "why": "short"}}] (4 items),
"weekly_tip": "one practical tip for applying this week"}}"""
            roles = claude_service.call_claude_json(SYSTEM, prompt, max_tokens=2200)
        except Exception:
            roles = None
    if not roles or not isinstance(roles.get("roles"), list):
        goal = ctx["career_goal"]
        lvl = "Intern" if internship else "Entry"
        roles = {"roles": [
            {"title": f"{goal} {lvl}", "level": lvl, "why": "Direct match with your career goal.", "keywords": f"{goal} {lvl}", "skills_to_highlight": ctx["skills"][:4]},
            {"title": f"Software Engineer {lvl}", "level": lvl, "why": "Broader pool, same fundamentals.", "keywords": f"Software Engineer {lvl}", "skills_to_highlight": ctx["skills"][:4]},
            {"title": f"Python Developer {lvl}", "level": lvl, "why": "Common entry point.", "keywords": f"Python Developer {lvl}", "skills_to_highlight": ["Python"]},
        ], "company_types": [], "weekly_tip": "Apply to 5 roles a week and send a short note to a recruiter for each.", "template": True}
    for r in roles["roles"]:
        r["links"] = _job_links(r.get("keywords") or r.get("title", ""), internship=internship)
    for c in roles.get("company_types", []) or []:
        c["links"] = [{"name": n, "url": f"https://www.google.com/search?q={quote_plus(n + ' careers internship')}"} for n in c.get("examples", [])]
    return _store(user_id, "jobs", roles)


# --------------------------------------------------------------------------- LeetCode
def leetcode_suggestions(user_id: int, lc: dict, week_title: str | None, refresh: bool = False) -> dict:
    today = today_in(get_integration(user_id).timezone).isoformat()
    cached = _cached(user_id, "leetcode", 1, refresh)
    if cached and cached.get("for_date") == today:
        return cached
    focus = [t["name"] for t in lc.get("focus_topics", [])]
    solved = lc.get("solved", {})
    result = None
    if claude_service.is_configured():
        try:
            prompt = f"""LeetCode stats: solved={solved}, weakest core topics={focus}. This week's study theme: {week_title or 'general DSA'}.
Pick 4 problems for TODAY (real LeetCode problems, mix of difficulty suited to their level; prefer weak topics).
Return JSON: {{"plan": "one motivating sentence", "picks": [{{"title": "exact LeetCode problem title", "difficulty": "Easy|Medium|Hard", "topic": "...", "why": "short reason"}}]}}"""
            result = claude_service.call_claude_json(SYSTEM, prompt, max_tokens=900)
        except Exception:
            result = None
    if not result or not isinstance(result.get("picks"), list):
        diff = "Easy" if solved.get("easy", 0) < 60 else "Medium"
        result = {"plan": f"Do one {diff} problem on your weakest topic, then review the daily challenge.",
                  "picks": [{"title": f"Any {diff} problem tagged {t}", "difficulty": diff, "topic": t, "why": "Your lowest-solved core topic."} for t in focus[:3]],
                  "template": True}
    for p in result["picks"]:
        q = p.get("title", "")
        topic = (p.get("topic") or "").lower().replace(" ", "-")
        p["url"] = (f"https://leetcode.com/problemset/?search={quote_plus(q)}" if not q.startswith("Any ")
                    else f"https://leetcode.com/tag/{topic}/")
    result["for_date"] = today
    return _store(user_id, "leetcode", result)
