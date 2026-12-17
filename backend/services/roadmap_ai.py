"""AI roadmap generator.
Flow: onboarding profile -> (1) outline call: N weeks with goals -> (2) one call per week: 7 days of topics.
Runs in a background thread; progress is written to roadmap_plans (weeks_done) so the UI can poll.
If ANTHROPIC_API_KEY is missing or a call keeps failing, the built-in template engine fills the gap."""
import json
import math
import re
import threading
from concurrent.futures import ThreadPoolExecutor, as_completed
from types import SimpleNamespace

from backend.database.connection import SessionLocal
from backend.models.roadmap_plan import RoadmapPlan
from backend.services import claude_service
from backend.services.roadmap_engine import generate_roadmap as template_roadmap

MAX_WEEKS = 16
TOPIC_TYPES = {"learn", "practice", "build", "revise"}
_lock = threading.Lock()


# ---------------------------------------------------------------- parsing helpers
def parse_weeks(timeline: str) -> int:
    m = re.search(r"(\d+(?:\.\d+)?)\s*(week|wk|month|mo|year|yr)", (timeline or "").lower())
    if not m:
        return 12
    n, unit = float(m.group(1)), m.group(2)
    weeks = n if unit.startswith(("week", "wk")) else n * 4.33 if unit.startswith(("month", "mo")) else n * 52
    return max(2, min(MAX_WEEKS, round(weeks)))


def parse_minutes(daily_time: str) -> int:
    nums = [float(x) for x in re.findall(r"\d+(?:\.\d+)?", daily_time or "")]
    if not nums:
        return 90
    hours = sum(nums[:2]) / len(nums[:2])
    if "min" in (daily_time or "").lower() and max(nums) > 12:
        return int(max(30, min(300, hours)))
    return int(max(30, min(300, hours * 60)))


# ---------------------------------------------------------------- prompts
SYSTEM = (
    "You are DevXP's senior engineering mentor. You design realistic, specific, project-driven study plans for "
    "students and early-career developers (many are Indian CS students targeting internships and product-company jobs). "
    "Be concrete: name real technologies, concepts and exercises, never vague filler like 'learn basics'. "
    "Respond with ONLY valid JSON, no markdown, no commentary."
)


def _profile_text(ctx: dict) -> str:
    return json.dumps(ctx, ensure_ascii=False)


def _outline(ctx: dict, n_weeks: int) -> dict:
    prompt = f"""Learner profile (JSON): {_profile_text(ctx)}

Create the high-level outline of a {n_weeks}-week plan. Rules:
- Exactly {n_weeks} weeks, ordered so each week builds on the previous (foundations -> core -> projects -> job/interview prep).
- Respect their experience level and existing skills: skip what they already know, go deeper where useful.
- Every 3-4 weeks include a shippable project (deployed or on GitHub) relevant to the career goal.
- If the target is an internship/job, reserve the last 2 weeks for portfolio polish, DSA/interview practice and applications.
- Encourage a daily GitHub commit habit and steady DSA practice where the career goal needs it.

Return JSON: {{"title": "short plan title", "summary": "2-3 sentence overview", "weeks": [{{"week": 1, "title": "...", "goal": "one sentence outcome", "outcomes": ["3 concrete outcomes"], "project": {{"title": "...", "description": "one sentence"}} or null}}]}}"""
    data = claude_service.call_claude_json(SYSTEM, prompt, max_tokens=3500)
    if not isinstance(data, dict) or not isinstance(data.get("weeks"), list) or not data["weeks"]:
        raise claude_service.ClaudeError("Outline missing weeks.")
    return data


def _week_detail(ctx: dict, outline: dict, week: dict, minutes: int) -> dict:
    n = week.get("week")
    overview = [f'W{w.get("week")}: {w.get("title")}' for w in outline["weeks"]]
    prompt = f"""Learner profile (JSON): {_profile_text(ctx)}
Plan overview: {json.dumps(overview)}
Now detail WEEK {n} of {len(outline['weeks'])}: {json.dumps(week, ensure_ascii=False)}

Write the day-by-day plan for this week: exactly 7 days. The learner has about {minutes} minutes per day.
- Each day has 2-4 topics whose minutes add up to roughly {minutes} (day 7 should be lighter: revision, mini-project review, planning next week).
- Topics must be specific and actionable, e.g. "Build a REST endpoint with FastAPI + Pydantic validation", not "Learn FastAPI".
- type is one of: learn, practice, build, revise. Include at least 3 'practice' items in the week (problems / exercises) and at least 2 'build' items.
- search_query: a short YouTube/Google search phrase that finds a good resource for that topic.

Return JSON: {{"week": {n}, "days": [{{"day": 1, "focus": "short day theme", "topics": [{{"title": "...", "type": "learn", "minutes": 45, "search_query": "..."}}]}}]}}"""
    data = claude_service.call_claude_json(SYSTEM, prompt, max_tokens=3000)
    return data


# ---------------------------------------------------------------- normalisation
def _clean_topic(t, default_minutes: int) -> dict | None:
    if isinstance(t, str):
        t = {"title": t}
    if not isinstance(t, dict) or not str(t.get("title", "")).strip():
        return None
    ttype = str(t.get("type", "learn")).lower()
    try:
        minutes = int(t.get("minutes") or default_minutes)
    except (TypeError, ValueError):
        minutes = default_minutes
    title = str(t["title"]).strip()[:220]
    return {
        "title": title,
        "type": ttype if ttype in TOPIC_TYPES else "learn",
        "minutes": max(10, min(240, minutes)),
        "search_query": str(t.get("search_query") or title)[:160],
    }


def normalize_week(week_no: int, outline_week: dict, detail: dict | None, minutes: int, fallback: bool = False) -> dict:
    days_in = {}
    for d in (detail or {}).get("days", []) or []:
        try:
            days_in[int(d.get("day"))] = d
        except (TypeError, ValueError):
            continue
    days = []
    for n in range(1, 8):
        src = days_in.get(n) or {}
        topics = [x for x in (_clean_topic(t, 30) for t in src.get("topics", []) or []) if x]
        if not topics:
            topics = [{"title": "Revise this week's notes and push your work to GitHub", "type": "revise",
                       "minutes": min(60, minutes), "search_query": "how to revise programming concepts effectively"}]
        days.append({"day": n, "focus": str(src.get("focus") or f"Day {n}")[:100], "topics": topics})
    project = outline_week.get("project")
    if isinstance(project, dict) and project.get("title"):
        project = {"title": str(project["title"])[:160], "description": str(project.get("description", ""))[:300]}
    else:
        project = None
    outcomes = [str(o)[:200] for o in (outline_week.get("outcomes") or [])][:5]
    return {
        "week": week_no,
        "title": str(outline_week.get("title") or f"Week {week_no}")[:160],
        "goal": str(outline_week.get("goal") or "")[:300],
        "outcomes": outcomes,
        "project": project,
        "days": days,
        "fallback": fallback,
    }


# ---------------------------------------------------------------- template fallback
def _profile_obj(ctx: dict):
    return SimpleNamespace(
        career_goal=ctx["career_goal"], experience_level=ctx["experience_level"], target=ctx["target"],
        timeline=ctx["timeline"], daily_time=ctx["daily_time"],
        skills=[SimpleNamespace(skill=s) for s in ctx.get("skills", [])],
    )


def template_outline_and_topics(ctx: dict, n_weeks: int, minutes: int) -> tuple[dict, dict[int, dict]]:
    """Spread the rule-based phases/topics across n_weeks x 6 study days (+ day 7 revision)."""
    base = template_roadmap(_profile_obj(ctx))
    flat: list[tuple[str, str]] = []
    for phase in base["phases"]:
        for t in phase.get("topics", []):
            title = t if isinstance(t, str) else (t.get("title") or t.get("name") or str(t))
            flat.append((phase.get("title", "Core skills"), str(title)))
    if not flat:
        flat = [("Core skills", f"Practice {ctx['career_goal']} fundamentals")]
    slots = n_weeks * 6
    weeks_out, details = [], {}
    for w in range(n_weeks):
        days = []
        phase_titles = []
        for d in range(6):
            idx = min(len(flat) - 1, (w * 6 + d) * len(flat) // slots)
            phase_title, topic = flat[idx]
            phase_titles.append(phase_title)
            first_time = (w * 6 + d) == 0 or idx != min(len(flat) - 1, (w * 6 + d - 1) * len(flat) // slots)
            days.append({"day": d + 1, "focus": topic[:80], "topics": [
                {"title": topic if first_time else f"Continue & practise: {topic}", "type": "learn" if first_time else "practice",
                 "minutes": max(20, int(minutes * 0.6)), "search_query": topic},
                {"title": f"Hands-on exercise / mini task for: {topic}", "type": "build",
                 "minutes": max(15, int(minutes * 0.4)), "search_query": f"{topic} project ideas"},
            ]})
        days.append({"day": 7, "focus": "Revision & GitHub push", "topics": [
            {"title": "Revise the week's topics from memory, then fix gaps", "type": "revise", "minutes": max(20, int(minutes * 0.5)), "search_query": "active recall programming"},
            {"title": "Push this week's work to GitHub with a clean README", "type": "build", "minutes": max(15, int(minutes * 0.3)), "search_query": "good github readme"},
        ]})
        title = Counter_first(phase_titles)
        weeks_out.append({"week": w + 1, "title": title, "goal": f"Make progress on: {title}", "outcomes": [], "project": None})
        details[w + 1] = {"days": days}
    outline = {"title": base.get("title") or f"Roadmap to {ctx['career_goal']}",
               "summary": f"A {n_weeks}-week plan toward {ctx['career_goal']}, built from DevXP's curated templates.",
               "weeks": weeks_out}
    return outline, details


def Counter_first(items: list[str]) -> str:
    from collections import Counter
    return Counter(items).most_common(1)[0][0] if items else "Core skills"


# ---------------------------------------------------------------- job runner
def _save(plan_id: int, **fields) -> None:
    with _lock, SessionLocal() as db:
        row = db.get(RoadmapPlan, plan_id)
        if row is None:
            return
        for k, v in fields.items():
            setattr(row, k, v)
        db.commit()


def run_generation(plan_id: int) -> None:
    """Entry point for the background task."""
    try:
        with SessionLocal() as db:
            row = db.get(RoadmapPlan, plan_id)
            ctx = dict(row.snapshot)
        n_weeks = parse_weeks(ctx.get("timeline", ""))
        minutes = parse_minutes(ctx.get("daily_time", ""))
        use_ai = claude_service.is_configured()
        outline, details = None, {}
        source = "ai"

        if use_ai:
            try:
                outline = _outline(ctx, n_weeks)
            except Exception as error:
                _save(plan_id, error=f"AI outline failed, used templates instead: {error}"[:500])
                outline = None
        if outline is None:
            outline, details = template_outline_and_topics(ctx, n_weeks, minutes)
            source = "template"

        # normalise outline length
        ow = outline["weeks"][:n_weeks]
        while len(ow) < n_weeks:
            ow.append({"week": len(ow) + 1, "title": f"Week {len(ow) + 1}", "goal": "", "outcomes": [], "project": None})
        for i, w in enumerate(ow, 1):
            w["week"] = i
        outline["weeks"] = ow
        _save(plan_id, title=str(outline.get("title") or f"Roadmap to {ctx['career_goal']}")[:300],
              summary=str(outline.get("summary") or "")[:1200], total_weeks=n_weeks, source=source,
              model=claude_service.model_name() if source == "ai" else None)

        done: dict[int, dict] = {}

        def publish():
            ordered = [done[k] for k in sorted(done)]
            _save(plan_id, plan={"weeks": ordered}, weeks_done=len(ordered))

        if source == "ai":
            def work(w):
                try:
                    return w["week"], normalize_week(w["week"], w, _week_detail(ctx, outline, w, minutes), minutes), None
                except Exception as error:
                    return w["week"], None, error
            failed = []
            with ThreadPoolExecutor(max_workers=2) as pool:
                futures = [pool.submit(work, w) for w in ow]
                for fut in as_completed(futures):
                    num, week, err = fut.result()
                    if week:
                        done[num] = week
                        publish()
                    else:
                        failed.append(num)
            if failed:  # fill the gaps from templates so the plan is always complete
                _, t_details = template_outline_and_topics(ctx, n_weeks, minutes)
                for num in failed:
                    done[num] = normalize_week(num, ow[num - 1], t_details.get(num), minutes, fallback=True)
                publish()
        else:
            for w in ow:
                done[w["week"]] = normalize_week(w["week"], w, details.get(w["week"]), minutes)
            publish()

        _save(plan_id, status="ready")
    except Exception as error:  # never leave the plan 'generating' forever
        _save(plan_id, status="failed", error=str(error)[:500])
