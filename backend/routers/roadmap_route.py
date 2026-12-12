from datetime import timedelta

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import delete, select

from backend.database.connection import SessionLocal
from backend.models.roadmap_plan import RoadmapPlan, TaskProgress
from backend.repositories.profile_repository import get_profile_by_user_id
from backend.services import roadmap_ai, roadmap_service
from backend.services.auth_service import get_current_user
from backend.services.integration_store import get_integration
from backend.services.timeutil import today_in, utcnow

roadmap_router = APIRouter(prefix="/devxp/roadmap", tags=["Roadmap"])


class TaskToggle(BaseModel):
    task_key: str
    completed: bool


@roadmap_router.post("/generate")
def generate(background: BackgroundTasks, user_id: int = Depends(get_current_user)):
    """Takes the onboarding info, asks the AI for a week-wise / day-wise plan (runs in the background)."""
    profile = get_profile_by_user_id(user_id)
    if profile is None:
        raise HTTPException(404, "Complete onboarding first.")
    current = roadmap_service.latest_plan(user_id)
    if current and current.status == "generating" and utcnow() - current.created_at < timedelta(minutes=10):
        return roadmap_service.describe(current, get_integration(user_id).timezone, with_weeks=False)
    snapshot = {
        "career_goal": profile.career_goal, "experience_level": profile.experience_level,
        "experience": profile.experience, "target": profile.target, "timeline": profile.timeline,
        "daily_time": profile.daily_time, "skills": [s.skill for s in profile.skills],
    }
    tz = get_integration(user_id).timezone
    with SessionLocal() as db:
        plan = RoadmapPlan(user_id=user_id, status="generating", title=f"Roadmap to {profile.career_goal}",
                           start_date=today_in(tz), plan={"weeks": []}, snapshot=snapshot,
                           total_weeks=roadmap_ai.parse_weeks(profile.timeline))
        db.add(plan)
        db.commit()
        db.refresh(plan)
    background.add_task(roadmap_ai.run_generation, plan.id)
    return roadmap_service.describe(plan, tz, with_weeks=False)


@roadmap_router.get("")
def get_roadmap(user_id: int = Depends(get_current_user)):
    plan = roadmap_service.latest_plan(user_id)
    if plan is None:
        raise HTTPException(404, "No roadmap yet.")
    return roadmap_service.describe(plan, get_integration(user_id).timezone)


@roadmap_router.patch("/tasks")
def toggle_task(data: TaskToggle, user_id: int = Depends(get_current_user)):
    plan = roadmap_service.latest_plan(user_id)
    if plan is None:
        raise HTTPException(404, "No roadmap yet.")
    if data.task_key not in roadmap_service.task_keys(plan.plan or {}):
        raise HTTPException(400, "Unknown task.")
    with SessionLocal() as db:
        existing = db.scalar(select(TaskProgress).where(TaskProgress.plan_id == plan.id, TaskProgress.task_key == data.task_key))
        if data.completed and existing is None:
            db.add(TaskProgress(user_id=user_id, plan_id=plan.id, task_key=data.task_key))
        elif not data.completed and existing is not None:
            db.execute(delete(TaskProgress).where(TaskProgress.id == existing.id))
        db.commit()
    return roadmap_service.describe(plan, get_integration(user_id).timezone, with_weeks=False)


@roadmap_router.post("/reschedule")
def reschedule(user_id: int = Depends(get_current_user)):
    """Missed some days? Make 'today' point at the first unfinished day."""
    plan = roadmap_service.latest_plan(user_id)
    if plan is None or plan.status != "ready":
        raise HTTPException(400, "Roadmap is not ready.")
    offset = roadmap_service.first_incomplete_offset(plan)
    tz = get_integration(user_id).timezone
    if offset is not None:
        with SessionLocal() as db:
            row = db.get(RoadmapPlan, plan.id)
            row.start_date = today_in(tz) - timedelta(days=offset)
            db.commit()
            db.refresh(row)
            plan = row
    return roadmap_service.describe(plan, tz, with_weeks=False)
