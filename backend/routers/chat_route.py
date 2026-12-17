from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field

from backend.repositories.profile_repository import get_profile_by_user_id
from backend.services import chat_service, roadmap_service
from backend.services.auth_service import get_current_user
from backend.services.integration_store import get_integration

router = APIRouter(prefix="/devxp/chat", tags=["Assistant"])


class Msg(BaseModel):
    role: str
    content: str = Field(max_length=2000)


class ChatIn(BaseModel):
    messages: list[Msg] = Field(min_length=1, max_length=30)


def _context(user_id: int) -> str:
    lines = []
    p = get_profile_by_user_id(user_id)
    if p:
        lines.append(f"Goal: {p.career_goal}; level: {p.experience_level}; target: {p.target}; timeline: {p.timeline}; "
                     f"time/day: {p.daily_time}; skills: {', '.join(s.skill for s in p.skills)}")
    integ = get_integration(user_id)
    plan = roadmap_service.latest_plan(user_id)
    if plan and plan.status == "ready":
        info = roadmap_service.describe(plan, integ.timezone, with_weeks=False)
        lines.append(f"Roadmap: {info['stats']['percent']}% done ({info['stats']['completed']}/{info['stats']['total']} tasks), streak {info['streak']['current']} days; "
                     f"today = week {info['today']['week']} day {info['today']['day']}: {info['today']['focus']}")
    gh, lc = integ.github_cache or {}, integ.leetcode_cache or {}
    if gh.get("username"):
        lines.append(f"GitHub: {gh.get('repository_count')} repos, streak {gh.get('current_streak')}, committed today: {gh.get('committed_today')}")
    if lc.get("username"):
        lines.append(f"LeetCode: {lc.get('solved', {}).get('all')} solved, solved today: {lc.get('solved_today')}")
    return "\n".join(lines)


@router.post("")
def chat(body: ChatIn, user_id: int = Depends(get_current_user)):
    try:
        return chat_service.chat([m.model_dump() for m in body.messages], user_context=_context(user_id))
    except ValueError as error:
        raise HTTPException(422, str(error))


@router.post("/public")
def public_chat(body: ChatIn, request: Request):
    """Logged-out visitors (landing page): only DEV/XP + developer knowledge, no personal data, rate limited."""
    ip = request.client.host if request.client else "unknown"
    if not chat_service.allow_public(ip):
        raise HTTPException(429, "You've asked a lot of questions. Please sign up to keep chatting, or try again in an hour.")
    try:
        return chat_service.chat([m.model_dump() for m in body.messages], max_tokens=500)
    except ValueError as error:
        raise HTTPException(422, str(error))
