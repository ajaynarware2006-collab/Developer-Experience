"""Tiny data-access helper for the user_integrations row (created on first use)."""
from sqlalchemy import select

from backend.database.connection import SessionLocal
from backend.models.integration import UserIntegration


def get_integration(user_id: int) -> UserIntegration:
    with SessionLocal() as db:
        row = db.scalar(select(UserIntegration).where(UserIntegration.user_id == user_id))
        if row is None:
            row = UserIntegration(user_id=user_id, linkedin_data={}, github_cache={}, leetcode_cache={}, ai_cache={})
            db.add(row)
            db.commit()
            db.refresh(row)
        return row


def update_integration(user_id: int, **fields) -> UserIntegration:
    get_integration(user_id)
    with SessionLocal() as db:
        row = db.scalar(select(UserIntegration).where(UserIntegration.user_id == user_id))
        for key, value in fields.items():
            setattr(row, key, value)
        db.commit()
        db.refresh(row)
        return row
