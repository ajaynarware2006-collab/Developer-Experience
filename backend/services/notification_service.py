"""Creates in-app notifications (+ one e-mail digest) from cached integration data.
Rules (all evaluated in the user's timezone, after their reminder hour unless force=True):
  GitHub   no commit today        LeetCode  nothing solved today
  Roadmap  today's tasks pending  LinkedIn  no activity in 7+ days (once a week)
  Jobs     new weekly suggestions (Mondays)"""
import threading
import time
from datetime import timedelta

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from backend.database.connection import SessionLocal
from backend.models.developer_profile import DeveloperProfile
from backend.models.notification import Notification
from backend.repositories.user_repository import get_user_by_id
from backend.services import email_service, linkedin_service, roadmap_service, sync_service
from backend.services.integration_store import get_integration
from backend.services.timeutil import now_in, today_in


def _create(user_id: int, kind: str, title: str, message: str, key: str, link: str) -> Notification | None:
    with SessionLocal() as db:
        n = Notification(user_id=user_id, kind=kind, title=title, message=message, dedupe_key=key, link=link)
        db.add(n)
        try:
            db.commit()
        except IntegrityError:
            db.rollback()
            return None
        db.refresh(n)
        return n


def evaluate_user(user_id: int, force: bool = False) -> list[Notification]:
    integ = get_integration(user_id)
    now = now_in(integ.timezone)
    if not force and now.hour < integ.reminder_hour:
        return []
    today = today_in(integ.timezone).isoformat()
    created: list[Notification | None] = []

    user = get_user_by_id(user_id)
    if user is None:
        return []

    # --- GitHub
    if user.github_access_token:
        try:
            gh = sync_service.github_overview(user_id, max_age=timedelta(minutes=30))
            if gh.get("connected") and not gh.get("committed_today"):
                streak = gh.get("current_streak", 0)
                msg = (f"No commit yet today. Your {streak}-day streak ends at midnight — push even a small change."
                       if streak else "No commit today yet. Make a small commit to start a new streak.")
                created.append(_create(user_id, "github", "You haven't committed today", msg, f"github-{today}", "/app/integrations"))
        except Exception:
            pass

    # --- LeetCode
    if integ.leetcode_username:
        try:
            lc = sync_service.leetcode_overview(user_id, max_age=timedelta(minutes=30))
            if lc.get("connected") and not lc.get("solved_today"):
                daily = lc.get("daily_challenge") or {}
                extra = f" Today's challenge: {daily['title']} ({daily['difficulty']})." if daily.get("title") else ""
                created.append(_create(user_id, "leetcode", "No LeetCode problem solved today",
                                       f"Solve at least one problem to keep your streak.{extra}", f"leetcode-{today}", "/app/integrations"))
        except Exception:
            pass

    # --- Roadmap
    plan = roadmap_service.latest_plan(user_id)
    if plan and plan.status == "ready":
        info = roadmap_service.describe(plan, integ.timezone, with_weeks=False)
        pending = [t for t in info["today"]["tasks"] if not t["done"]]
        if pending and not info["today"]["finished"]:
            created.append(_create(user_id, "roadmap", f"{len(pending)} roadmap task(s) left today",
                                   f"Week {info['today']['week']} · Day {info['today']['day']}: {info['today']['focus'] or ''}".strip(),
                                   f"roadmap-{today}", "/app/roadmap"))

    # --- LinkedIn (weekly)
    if integ.linkedin_url or integ.linkedin_data:
        li = linkedin_service.summarize(dict(integ.linkedin_data or {}), integ.linkedin_url)
        if li["inactive_week"]:
            iso_week = now.isocalendar()
            days = li["days_since_activity"]
            msg = ("No LinkedIn activity recorded yet. Import your data export or tap 'I was active today' after posting."
                   if days is None else f"No LinkedIn activity for {days} days. Post a project update or comment on 2–3 posts.")
            created.append(_create(user_id, "linkedin", "Quiet week on LinkedIn", msg, f"linkedin-{iso_week.year}-{iso_week.week}", "/app/integrations?tab=linkedin"))

    # --- Jobs (Mondays)
    has_profile = False
    with SessionLocal() as db:
        has_profile = db.scalar(select(DeveloperProfile.id).where(DeveloperProfile.user_id == user_id)) is not None
    if has_profile and now.weekday() == 0:
        iso_week = now.isocalendar()
        created.append(_create(user_id, "jobs", "Fresh job suggestions for this week",
                               "New internship / role suggestions matched to your goal are ready.", f"jobs-{iso_week.year}-{iso_week.week}", "/app/jobs"))

    new = [n for n in created if n is not None]
    if new and integ.notify_email and email_service.smtp_configured():
        try:
            body = "Hi " + user.name.split()[0] + ",\n\n" + "\n\n".join(f"• {n.title}\n  {n.message}" for n in new) + "\n\nOpen DEV/XP to take action.\n— DEV/XP"
            email_service.send_email(user.email, "DEV/XP daily reminders", body)
            with SessionLocal() as db:
                for n in new:
                    row = db.get(Notification, n.id)
                    row.emailed = True
                db.commit()
        except Exception:
            pass
    return new


# ------------------------------------------------------------------ background loop
_started = False


def start_scheduler(interval_seconds: int = 900) -> None:
    global _started
    if _started:
        return
    _started = True

    def loop():
        time.sleep(30)
        while True:
            try:
                with SessionLocal() as db:
                    ids = list(db.scalars(select(DeveloperProfile.user_id)))
                for uid in ids:
                    try:
                        evaluate_user(uid)
                    except Exception:
                        pass
            except Exception:
                pass
            time.sleep(interval_seconds)

    threading.Thread(target=loop, name="devxp-notifier", daemon=True).start()
