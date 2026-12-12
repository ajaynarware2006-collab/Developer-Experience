import re
from datetime import datetime

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from pydantic import BaseModel, Field

from backend.services import linkedin_service, roadmap_service, suggestions_service, sync_service
from backend.services.auth_service import get_current_user
from backend.services.integration_store import get_integration, update_integration
from backend.services.timeutil import get_tz, iso, utcnow
from backend.repositories.user_repository import get_user_by_id

router = APIRouter(prefix="/devxp", tags=["Integrations"])


class SettingsUpdate(BaseModel):
    timezone: str | None = None
    reminder_hour: int | None = Field(default=None, ge=0, le=23)
    notify_email: bool | None = None


class LeetCodeUser(BaseModel):
    username: str = Field(min_length=1, max_length=60)


class LinkedInUrl(BaseModel):
    url: str = Field(min_length=5, max_length=300)


def _settings(user_id: int) -> dict:
    i = get_integration(user_id)
    user = get_user_by_id(user_id)
    return {"timezone": i.timezone, "reminder_hour": i.reminder_hour, "notify_email": i.notify_email,
            "leetcode_username": i.leetcode_username, "linkedin_url": i.linkedin_url,
            "github_connected": bool(user and user.github_access_token),
            "github_username": user.github_username if user else None,
            "linkedin_imported": bool((i.linkedin_data or {}).get("source"))}


@router.get("/integrations/settings")
def get_settings(user_id: int = Depends(get_current_user)):
    return _settings(user_id)


@router.put("/integrations/settings")
def put_settings(data: SettingsUpdate, user_id: int = Depends(get_current_user)):
    fields = {k: v for k, v in data.model_dump().items() if v is not None}
    if "timezone" in fields:
        try:
            from zoneinfo import ZoneInfo
            ZoneInfo(fields["timezone"])
        except Exception:
            raise HTTPException(422, "Unknown timezone (example: Asia/Kolkata).")
    update_integration(user_id, **fields)
    return _settings(user_id)


# ------------------------------------------------------------------ LeetCode
@router.put("/leetcode/username")
def set_leetcode(data: LeetCodeUser, user_id: int = Depends(get_current_user)):
    username = data.username.strip().strip("/").split("/")[-1]
    if not re.fullmatch(r"[A-Za-z0-9_\-]{1,40}", username):
        raise HTTPException(422, "That does not look like a LeetCode username.")
    update_integration(user_id, leetcode_username=username, leetcode_cache={}, leetcode_synced_at=None)
    try:
        return sync_service.leetcode_overview(user_id, force=True)
    except ValueError as error:
        update_integration(user_id, leetcode_username=None)
        raise HTTPException(404, str(error))
    except Exception as error:
        raise HTTPException(502, f"LeetCode is not reachable right now: {error}")


@router.get("/leetcode")
def get_leetcode(refresh: bool = False, user_id: int = Depends(get_current_user)):
    try:
        return sync_service.leetcode_overview(user_id, force=refresh)
    except ValueError as error:
        raise HTTPException(404, str(error))
    except Exception as error:
        raise HTTPException(502, f"LeetCode is not reachable right now: {error}")


@router.get("/leetcode/suggestions")
def leetcode_suggestions(refresh: bool = False, user_id: int = Depends(get_current_user)):
    lc = sync_service.leetcode_overview(user_id)
    if not lc.get("connected"):
        raise HTTPException(400, "Connect LeetCode first.")
    plan = roadmap_service.latest_plan(user_id)
    week_title = None
    if plan and plan.status == "ready":
        pos = roadmap_service.position_today(plan, get_integration(user_id).timezone)
        week_title = next((w["title"] for w in plan.plan["weeks"] if w["week"] == pos["week"]), None)
    return suggestions_service.leetcode_suggestions(user_id, lc, week_title, refresh)


@router.delete("/leetcode")
def remove_leetcode(user_id: int = Depends(get_current_user)):
    update_integration(user_id, leetcode_username=None, leetcode_cache={}, leetcode_synced_at=None)
    return {"success": True}


# ------------------------------------------------------------------ LinkedIn
def _li(user_id: int) -> dict:
    i = get_integration(user_id)
    return linkedin_service.summarize(dict(i.linkedin_data or {}), i.linkedin_url)


@router.get("/linkedin")
def get_linkedin(user_id: int = Depends(get_current_user)):
    return _li(user_id)


@router.put("/linkedin/url")
def set_linkedin_url(data: LinkedInUrl, user_id: int = Depends(get_current_user)):
    url = data.url.strip()
    if "linkedin.com/" not in url:
        raise HTTPException(422, "Paste your LinkedIn profile link, e.g. https://www.linkedin.com/in/your-name")
    if not url.startswith("http"):
        url = "https://" + url
    update_integration(user_id, linkedin_url=url)
    return _li(user_id)


@router.post("/linkedin/import")
async def import_linkedin(file: UploadFile = File(...), user_id: int = Depends(get_current_user)):
    raw = await file.read()
    if len(raw) > 60_000_000:
        raise HTTPException(413, "File is too large (max 60 MB).")
    previous = dict(get_integration(user_id).linkedin_data or {})
    try:
        data = linkedin_service.parse_export(file.filename or "", raw, previous)
    except ValueError as error:
        raise HTTPException(422, str(error))
    except Exception:
        raise HTTPException(422, "Could not read that file. Upload the original .zip or .csv from LinkedIn.")
    update_integration(user_id, linkedin_data=data)
    return _li(user_id)


@router.post("/linkedin/checkin")
def linkedin_checkin(user_id: int = Depends(get_current_user)):
    """'I posted / commented on LinkedIn today' for people who don't want to re-import the export."""
    data = dict(get_integration(user_id).linkedin_data or {})
    data["manual_last_activity_at"] = iso(utcnow())
    data.setdefault("source", "manual")
    linkedin_service.refresh_last_activity(data)
    update_integration(user_id, linkedin_data=data)
    return _li(user_id)


@router.get("/linkedin/suggestions")
def linkedin_suggestions(refresh: bool = False, user_id: int = Depends(get_current_user)):
    return suggestions_service.linkedin_suggestions(user_id, _li(user_id), refresh)


@router.delete("/linkedin")
def remove_linkedin(user_id: int = Depends(get_current_user)):
    update_integration(user_id, linkedin_url=None, linkedin_data={})
    return {"success": True}


# ------------------------------------------------------------------ Jobs
@router.get("/jobs")
def get_jobs(refresh: bool = False, user_id: int = Depends(get_current_user)):
    return suggestions_service.job_suggestions(user_id, refresh)
