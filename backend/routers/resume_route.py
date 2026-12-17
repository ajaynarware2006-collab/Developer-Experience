from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select

from backend.database.connection import SessionLocal
from backend.models.project import Project, Resume
from backend.repositories.profile_repository import get_profile_by_user_id
from backend.repositories.user_repository import get_user_by_id
from backend.services import resume_service
from backend.services.auth_service import get_current_user
from backend.services.timeutil import iso

router = APIRouter(prefix="/devxp/resume", tags=["Resume"])


class ResumeIn(BaseModel):
    data: dict
    template: str = Field(default="classic", pattern="^(classic|modern)$")


class ScoreIn(BaseModel):
    data: dict | None = None
    job_description: str | None = Field(default=None, max_length=8000)


class AiIn(BaseModel):
    action: str = Field(pattern="^(summary|bullet|project_bullets)$")
    text: str = Field(default="", max_length=1000)
    project_id: int | None = None
    job_description: str | None = Field(default=None, max_length=8000)


def _goal(user_id: int) -> str:
    p = get_profile_by_user_id(user_id)
    return p.career_goal if p else ""


@router.get("")
def get_resume(user_id: int = Depends(get_current_user)):
    with SessionLocal() as db:
        row = db.scalar(select(Resume).where(Resume.user_id == user_id))
        if row is None:
            user, profile = get_user_by_id(user_id), get_profile_by_user_id(user_id)
            row = Resume(user_id=user_id, template="classic", data=resume_service.default_resume(user, profile, user.github_username))
            db.add(row)
            db.commit()
            db.refresh(row)
        return {"data": resume_service.normalize(row.data), "template": row.template, "updated_at": iso(row.updated_at),
                "ats": resume_service.score(row.data, _goal(user_id))}


@router.put("")
def save_resume(body: ResumeIn, user_id: int = Depends(get_current_user)):
    data = resume_service.normalize(body.data)
    with SessionLocal() as db:
        row = db.scalar(select(Resume).where(Resume.user_id == user_id))
        if row is None:
            row = Resume(user_id=user_id)
            db.add(row)
        row.data, row.template = data, body.template
        db.commit()
        db.refresh(row)
        return {"updated_at": iso(row.updated_at)}


@router.post("/score")
def score(body: ScoreIn, user_id: int = Depends(get_current_user)):
    data = body.data
    if data is None:
        with SessionLocal() as db:
            row = db.scalar(select(Resume).where(Resume.user_id == user_id))
            data = row.data if row else {}
    return resume_service.score(data, _goal(user_id), body.job_description)


@router.post("/ai")
def ai(body: AiIn, user_id: int = Depends(get_current_user)):
    profile = get_profile_by_user_id(user_id)
    goal = profile.career_goal if profile else ""
    if body.action == "summary":
        with SessionLocal() as db:
            titles = list(db.scalars(select(Project.title).where(Project.user_id == user_id)))
        return {"summary": resume_service.ai_summary(goal, profile.experience_level if profile else "", [s.skill for s in profile.skills] if profile else [], titles, body.job_description)}
    if body.action == "bullet":
        if not body.text.strip():
            raise HTTPException(422, "Write a bullet first, then ask AI to improve it.")
        return {"bullets": resume_service.ai_bullet(body.text, goal, body.job_description)}
    with SessionLocal() as db:
        p = db.get(Project, body.project_id or 0)
        if p is None or p.user_id != user_id:
            raise HTTPException(404, "Project not found.")
        proj = {"title": p.title, "description": p.description, "tech_stack": p.tech_stack, "highlights": p.highlights}
    return {"bullets": resume_service.ai_project_bullets(proj, goal)}
