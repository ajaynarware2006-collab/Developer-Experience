"""LinkedIn does not offer an API for posts / likes / connections to normal apps, and scraping breaks its terms.
So DevXP reads the user's OWN official data export (Settings -> Data privacy -> Get a copy of your data),
plus a manual 'I was active today' check-in. Pass the .zip (or individual CSVs) to `parse_export`."""
import csv
import io
import zipfile
from collections import Counter
from datetime import datetime, timedelta, timezone

from dateutil import parser as dateparser

from backend.services.timeutil import iso, utcnow

WANTED = {
    "connections.csv": "First Name",
    "skills.csv": "Name",
    "shares.csv": "Date",
    "reactions.csv": "Date",
    "comments.csv": "Date",
    "profile.csv": "First Name",
    "positions.csv": "Title",
}


def _decode(raw: bytes) -> str:
    for enc in ("utf-8-sig", "utf-16", "latin-1"):
        try:
            return raw.decode(enc)
        except UnicodeDecodeError:
            continue
    return raw.decode("utf-8", errors="ignore")


def _rows(text: str, must_have: str) -> list[dict]:
    """LinkedIn sometimes puts 'Notes' lines above the real header row, so look for the header."""
    reader = list(csv.reader(io.StringIO(text)))
    for i, row in enumerate(reader):
        if must_have in [c.strip() for c in row]:
            header = [c.strip() for c in row]
            return [dict(zip(header, r)) for r in reader[i + 1:] if any(c.strip() for c in r)]
    return []


def _dt(value: str | None) -> datetime | None:
    if not value or not value.strip():
        return None
    try:
        d = dateparser.parse(value.strip())
    except (ValueError, OverflowError):
        return None
    return d.astimezone(timezone.utc).replace(tzinfo=None) if d.tzinfo else d


def _collect_files(filename: str, raw: bytes) -> dict[str, str]:
    files: dict[str, str] = {}
    name = (filename or "").lower()
    if name.endswith(".zip"):
        with zipfile.ZipFile(io.BytesIO(raw)) as z:
            for info in z.infolist():
                base = info.filename.rsplit("/", 1)[-1].lower()
                if base in WANTED and info.file_size < 50_000_000:
                    files[base] = _decode(z.read(info))
    else:
        base = name.rsplit("/", 1)[-1]
        if base in WANTED:
            files[base] = _decode(raw)
    return files


def parse_export(filename: str, raw: bytes, previous: dict | None = None) -> dict:
    files = _collect_files(filename, raw)
    if not files:
        raise ValueError("No LinkedIn data found. Upload the .zip you downloaded from LinkedIn, or Connections.csv / Skills.csv / Shares.csv.")

    data = dict(previous or {})
    now = utcnow()
    data["source"] = "export"
    data["imported_at"] = iso(now)
    data["files_found"] = sorted(files)

    if "connections.csv" in files:
        rows = _rows(files["connections.csv"], WANTED["connections.csv"])
        data["connections"] = len(rows)
        companies = Counter((r.get("Company") or "").strip() for r in rows if (r.get("Company") or "").strip())
        data["top_companies"] = [{"name": n, "count": c} for n, c in companies.most_common(5)]
        recent = [d for d in (_dt(r.get("Connected On")) for r in rows) if d and d > now - timedelta(days=30)]
        data["new_connections_30d"] = len(recent)
    if "skills.csv" in files:
        data["skills"] = [r["Name"].strip() for r in _rows(files["skills.csv"], "Name") if r.get("Name", "").strip()]
    for fname, key in (("shares.csv", "posts"), ("reactions.csv", "reactions"), ("comments.csv", "comments")):
        if fname in files:
            rows = _rows(files[fname], "Date")
            dates = sorted(d for d in (_dt(r.get("Date")) for r in rows) if d)
            data[key] = len(rows)
            data[f"last_{key}_at"] = iso(dates[-1]) if dates else None
            data[f"{key}_90d"] = sum(1 for d in dates if d > now - timedelta(days=90))
    if "profile.csv" in files:
        rows = _rows(files["profile.csv"], "First Name")
        if rows:
            p = rows[0]
            data["headline"] = (p.get("Headline") or "").strip()
            data["has_summary"] = bool((p.get("Summary") or "").strip())
            data["location"] = (p.get("Geo Location") or "").strip()
            data["industry"] = (p.get("Industry") or "").strip()
    if "positions.csv" in files:
        data["positions"] = [{"title": (r.get("Title") or "").strip(), "company": (r.get("Company Name") or "").strip()}
                             for r in _rows(files["positions.csv"], "Title")][:5]

    refresh_last_activity(data)
    data["profile_strength"], data["strength_tips"] = profile_strength(data)
    return data


def refresh_last_activity(data: dict) -> None:
    stamps = [data.get(k) for k in ("last_posts_at", "last_reactions_at", "last_comments_at", "manual_last_activity_at")]
    stamps = [s for s in stamps if s]
    data["last_activity_at"] = max(stamps) if stamps else None


def profile_strength(data: dict) -> tuple[int, list[str]]:
    score, tips = 0, []
    checks = [
        (bool(data.get("headline")), 15, "Add a clear headline (role + what you build), e.g. 'AI/ML student | Python, FastAPI'."),
        (bool(data.get("has_summary")), 15, "Write an About section (3–4 lines: what you build, what you're looking for)."),
        (len(data.get("skills") or []) >= 8, 20, "List at least 8 relevant skills so recruiters can find you."),
        (bool(data.get("positions")), 10, "Add an experience / internship / project entry."),
        ((data.get("connections") or 0) >= 300, 20, "Grow your network to 300+ (classmates, seniors, recruiters, open-source folks)."),
        ((data.get("posts_90d") or 0) >= 3, 20, "Post 3+ times in 90 days: a project demo, a learning note, a GitHub repo."),
    ]
    for ok, pts, tip in checks:
        if ok:
            score += pts
        else:
            tips.append(tip)
    return score, tips


def summarize(data: dict, url: str | None) -> dict:
    """What the UI/notifications consume."""
    refresh_last_activity(data)
    last = data.get("last_activity_at")
    days_since = None
    if last:
        days_since = (utcnow() - datetime.fromisoformat(last.rstrip("Z"))).days
    out = dict(data)
    out["connected"] = bool(url or data.get("source"))
    out["url"] = url
    out["days_since_activity"] = days_since
    out["inactive_week"] = days_since is None or days_since >= 7
    if "profile_strength" not in out:
        out["profile_strength"], out["strength_tips"] = profile_strength(data)
    return out
