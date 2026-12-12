"""Small time helpers. All DB datetimes are naive UTC; user-facing 'today' uses the user's timezone."""
from datetime import date, datetime, timezone
from zoneinfo import ZoneInfo

DEFAULT_TZ = "Asia/Kolkata"


def utcnow() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


def get_tz(name: str | None) -> ZoneInfo:
    try:
        return ZoneInfo(name or DEFAULT_TZ)
    except Exception:
        return ZoneInfo(DEFAULT_TZ)


def now_in(tz_name: str | None) -> datetime:
    return datetime.now(get_tz(tz_name))


def today_in(tz_name: str | None) -> date:
    return now_in(tz_name).date()


def to_local_date(dt: datetime, tz_name: str | None) -> date:
    """dt may be naive-UTC or aware."""
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(get_tz(tz_name)).date()


def iso(dt: datetime | None) -> str | None:
    """Naive UTC -> ISO string with Z so the browser converts correctly."""
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.isoformat() + "Z"
    return dt.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")
