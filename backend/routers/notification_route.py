from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select, update

from backend.database.connection import SessionLocal
from backend.models.notification import Notification
from backend.services.auth_service import get_current_user
from backend.services.notification_service import evaluate_user
from backend.services.timeutil import iso

router = APIRouter(prefix="/devxp/notifications", tags=["Notifications"])


def _out(n: Notification) -> dict:
    return {"id": n.id, "kind": n.kind, "title": n.title, "message": n.message, "link": n.link,
            "read": n.read, "created_at": iso(n.created_at)}


@router.get("")
def list_notifications(limit: int = 50, user_id: int = Depends(get_current_user)):
    with SessionLocal() as db:
        rows = list(db.scalars(select(Notification).where(Notification.user_id == user_id)
                               .order_by(Notification.id.desc()).limit(min(limit, 100))))
    return {"items": [_out(n) for n in rows], "unread": sum(1 for n in rows if not n.read)}


@router.post("/check")
def check_now(force: bool = False, user_id: int = Depends(get_current_user)):
    """Runs the reminder rules now. force=true ignores the 'after reminder hour' rule (handy for testing)."""
    created = evaluate_user(user_id, force=force)
    return {"created": [_out(n) for n in created]}


@router.post("/read-all")
def read_all(user_id: int = Depends(get_current_user)):
    with SessionLocal() as db:
        db.execute(update(Notification).where(Notification.user_id == user_id, Notification.read.is_(False)).values(read=True))
        db.commit()
    return {"success": True}


@router.post("/{notification_id}/read")
def read_one(notification_id: int, user_id: int = Depends(get_current_user)):
    with SessionLocal() as db:
        n = db.get(Notification, notification_id)
        if n is None or n.user_id != user_id:
            raise HTTPException(404, "Notification not found.")
        n.read = True
        db.commit()
    return {"success": True}
