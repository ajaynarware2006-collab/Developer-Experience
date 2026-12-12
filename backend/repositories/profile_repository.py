from sqlalchemy import select
from sqlalchemy.orm import selectinload

from backend.database.connection import SessionLocal
from backend.models.developer_profile import DeveloperProfile
from backend.models.profile_skill import ProfileSkill


def _load(db, **where):
    stmt = select(DeveloperProfile).options(selectinload(DeveloperProfile.skills)).filter_by(**where)
    return db.scalar(stmt)


def _clean_skills(skills: list[str]) -> list[str]:
    seen, out = set(), []
    for s in skills:
        s = s.strip()
        if s and s.lower() not in seen:
            seen.add(s.lower())
            out.append(s[:100])
    return out


def create_profile(user_id: int, career_goal: str, experience_level: str, experience: str,
                   target: str, timeline: str, daily_time: str, skills: list[str]):
    with SessionLocal() as db:
        profile = DeveloperProfile(user_id=user_id, career_goal=career_goal, experience_level=experience_level,
                                   experience=experience, target=target, timeline=timeline, daily_time=daily_time)
        db.add(profile)
        db.flush()
        for skill in _clean_skills(skills):
            profile.skills.append(ProfileSkill(skill=skill))
        db.commit()
        return _load(db, id=profile.id)


def get_profile_by_user_id(user_id: int):
    with SessionLocal() as db:
        return _load(db, user_id=user_id)


def update_profile(user_id: int, career_goal=None, experience_level=None, experience=None,
                   target=None, timeline=None, daily_time=None, skills=None):
    """Only fields that are not None are changed (partial update)."""
    with SessionLocal() as db:
        profile = _load(db, user_id=user_id)
        if profile is None:
            return None
        for field, value in (("career_goal", career_goal), ("experience_level", experience_level),
                             ("experience", experience), ("target", target), ("timeline", timeline),
                             ("daily_time", daily_time)):
            if value is not None:
                setattr(profile, field, value)
        if skills is not None:
            profile.skills.clear()
            db.flush()
            for skill in _clean_skills(skills):
                profile.skills.append(ProfileSkill(skill=skill))
        db.commit()
        return _load(db, id=profile.id)
