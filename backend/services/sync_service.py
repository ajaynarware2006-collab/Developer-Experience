"""Refreshes + caches GitHub / LeetCode data. Callers never talk to the external APIs directly."""
from datetime import datetime, timedelta

from backend.repositories.user_repository import get_github_token, get_user_by_id
from backend.services.github_service import get_github_overview
from backend.services.integration_store import get_integration, update_integration
from backend.services.leetcode_service import get_leetcode_overview
from backend.services.timeutil import today_in, utcnow

STALE_AFTER = timedelta(minutes=15)


def _fresh(cache: dict, synced_at: datetime | None, tz: str, max_age: timedelta) -> bool:
    return bool(cache) and synced_at is not None and utcnow() - synced_at < max_age \
        and cache.get("checked_date") == today_in(tz).isoformat()


def github_overview(user_id: int, force: bool = False, max_age: timedelta = STALE_AFTER) -> dict:
    user = get_user_by_id(user_id)
    token = get_github_token(user) if user else None
    if not token:
        return {"connected": False}
    integ = get_integration(user_id)
    if not force and _fresh(integ.github_cache, integ.github_synced_at, integ.timezone, max_age):
        return integ.github_cache
    try:
        data = get_github_overview(token, integ.timezone)
    except Exception as error:
        if integ.github_cache:  # serve the stale copy rather than nothing
            return {**integ.github_cache, "stale": True, "error": str(error)}
        raise
    update_integration(user_id, github_cache=data, github_synced_at=utcnow())
    return data


def leetcode_overview(user_id: int, force: bool = False, max_age: timedelta = STALE_AFTER) -> dict:
    integ = get_integration(user_id)
    if not integ.leetcode_username:
        return {"connected": False}
    if not force and _fresh(integ.leetcode_cache, integ.leetcode_synced_at, integ.timezone, max_age):
        return integ.leetcode_cache
    try:
        data = get_leetcode_overview(integ.leetcode_username, integ.timezone)
    except ValueError:
        raise
    except Exception as error:
        if integ.leetcode_cache:
            return {**integ.leetcode_cache, "stale": True, "error": str(error)}
        raise
    update_integration(user_id, leetcode_cache=data, leetcode_synced_at=utcnow())
    return data
