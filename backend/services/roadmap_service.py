"""Read-side helpers for roadmap plans: latest plan, progress, 'today', streak."""
from datetime import date, timedelta

from sqlalchemy import select

from backend.database.connection import SessionLocal
from backend.models.roadmap_plan import RoadmapPlan, TaskProgress
from backend.services.timeutil import iso, to_local_date, today_in


def latest_plan(user_id: int) -> RoadmapPlan | None:
    with SessionLocal() as db:
        return db.scalar(select(RoadmapPlan).where(RoadmapPlan.user_id == user_id).order_by(RoadmapPlan.id.desc()))


def progress_rows(plan_id: int) -> list[TaskProgress]:
    with SessionLocal() as db:
        return list(db.scalars(select(TaskProgress).where(TaskProgress.plan_id == plan_id)))


def task_keys(plan: dict) -> list[str]:
    return [f"{w['week']}-{d['day']}-{i}" for w in plan.get("weeks", []) for d in w["days"] for i in range(len(d["topics"]))]


def streaks(dates: set[date], today: date) -> tuple[int, int]:
    longest = run = 0
    if dates:
        d, end = min(dates), max(dates)
        while d <= end:
            run = run + 1 if d in dates else 0
            longest = max(longest, run)
            d += timedelta(days=1)
    cursor = today if today in dates else today - timedelta(days=1)
    current = 0
    while cursor in dates:
        current += 1
        cursor -= timedelta(days=1)
    return current, longest


def position_today(plan: RoadmapPlan, tz: str) -> dict:
    total_weeks = max(plan.total_weeks, 1)
    offset = (today_in(tz) - plan.start_date).days
    if offset < 0:
        offset = 0
    finished = offset >= total_weeks * 7
    if finished:
        week, day = total_weeks, 7
    else:
        week, day = offset // 7 + 1, offset % 7 + 1
    return {"week": week, "day": day, "date": today_in(tz).isoformat(), "finished": finished}


def describe(plan: RoadmapPlan, tz: str, with_weeks: bool = True) -> dict:
    rows = progress_rows(plan.id)
    done_keys = {r.task_key for r in rows}
    keys = task_keys(plan.plan or {})
    valid_done = [k for k in keys if k in done_keys]
    dates = {to_local_date(r.completed_at, tz) for r in rows}
    current, longest = streaks(dates, today_in(tz))
    pos = position_today(plan, tz)

    today_tasks, focus = [], None
    for w in (plan.plan or {}).get("weeks", []):
        if w["week"] == pos["week"]:
            for d in w["days"]:
                if d["day"] == pos["day"]:
                    focus = d["focus"]
                    today_tasks = [{"key": f"{w['week']}-{d['day']}-{i}", "title": t["title"], "type": t["type"],
                                    "minutes": t["minutes"], "search_query": t["search_query"],
                                    "done": f"{w['week']}-{d['day']}-{i}" in done_keys}
                                   for i, t in enumerate(d["topics"])]
    out = {
        "id": plan.id, "status": plan.status, "source": plan.source, "title": plan.title, "summary": plan.summary,
        "total_weeks": plan.total_weeks, "weeks_done": plan.weeks_done, "start_date": plan.start_date.isoformat(),
        "created_at": iso(plan.created_at), "error": plan.error, "model": plan.model,
        "stats": {"total": len(keys), "completed": len(valid_done),
                  "percent": round(len(valid_done) * 100 / len(keys)) if keys else 0},
        "streak": {"current": current, "longest": longest, "done_today": today_in(tz) in dates},
        "today": {**pos, "focus": focus, "tasks": today_tasks},
    }
    if with_weeks:
        out["weeks"] = (plan.plan or {}).get("weeks", [])
        out["completed_keys"] = valid_done
    return out


def first_incomplete_offset(plan: RoadmapPlan) -> int | None:
    done = {r.task_key for r in progress_rows(plan.id)}
    for w in (plan.plan or {}).get("weeks", []):
        for d in w["days"]:
            if any(f"{w['week']}-{d['day']}-{i}" not in done for i in range(len(d["topics"]))):
                return (w["week"] - 1) * 7 + (d["day"] - 1)
    return None
