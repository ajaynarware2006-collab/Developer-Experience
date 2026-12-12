"""One call that feeds the whole dashboard."""
from concurrent.futures import ThreadPoolExecutor

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select

from backend.database.connection import SessionLocal
from backend.models.notification import Notification
from backend.repositories.profile_repository import get_profile_by_user_id
from backend.repositories.user_repository import get_user_by_id
from backend.schemas.user import UserResponse
from backend.services import linkedin_service, roadmap_service, sync_service
from backend.services.auth_service import get_current_user
from backend.services.integration_store import get_integration

router = APIRouter(prefix="/devxp", tags=["Dashboard"])


def _safe(fn, *args):
    try:
        return fn(*args)
    except Exception as error:
        return {"connected": True, "error": str(error)}


@router.get("/overview")
def overview(user_id: int = Depends(get_current_user)):
    user = get_user_by_id(user_id)
    if user is None:
        raise HTTPException(404, "User not found.")
    integ = get_integration(user_id)
    profile = get_profile_by_user_id(user_id)

    with ThreadPoolExecutor(max_workers=2) as pool:  # GitHub + LeetCode in parallel
        gh_future = pool.submit(_safe, sync_service.github_overview, user_id)
        lc_future = pool.submit(_safe, sync_service.leetcode_overview, user_id)
        github, leetcode = gh_future.result(), lc_future.result()

    plan = roadmap_service.latest_plan(user_id)
    roadmap = roadmap_service.describe(plan, integ.timezone, with_weeks=False) if plan else None
    linkedin = linkedin_service.summarize(dict(integ.linkedin_data or {}), integ.linkedin_url)
    with SessionLocal() as db:
        unread = db.scalar(select(func.count(Notification.id)).where(Notification.user_id == user_id, Notification.read.is_(False))) or 0

    github_trim = {k: v for k, v in github.items() if k not in ("calendar", "top_repos")}
    return {
        "user": UserResponse.model_validate(user).model_dump(),
        "profile": None if profile is None else {
            "career_goal": profile.career_goal, "experience_level": profile.experience_level, "experience": profile.experience, "target": profile.target,
            "timeline": profile.timeline, "daily_time": profile.daily_time, "skills": [s.skill for s in profile.skills]},
        "roadmap": roadmap,
        "github": github_trim,
        "github_calendar": github.get("calendar", []),
        "leetcode": {k: v for k, v in leetcode.items() if k != "calendar"},
        "leetcode_calendar": leetcode.get("calendar", []),
        "linkedin": {k: linkedin.get(k) for k in ("connected", "url", "connections", "posts", "reactions", "skills",
                                                  "days_since_activity", "inactive_week", "profile_strength", "last_activity_at")},
        "notifications_unread": unread,
        "settings": {"timezone": integ.timezone, "reminder_hour": integ.reminder_hour},
    }
