from datetime import datetime

from sqlalchemy import JSON, Boolean, DateTime, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from backend.database.base import Base
from backend.services.timeutil import utcnow


class UserIntegration(Base):
    """Per-user integration settings + cached data from GitHub / LeetCode / LinkedIn."""
    __tablename__ = "user_integrations"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False)

    timezone: Mapped[str] = mapped_column(String(60), default="Asia/Kolkata")
    reminder_hour: Mapped[int] = mapped_column(Integer, default=20)
    notify_email: Mapped[bool] = mapped_column(Boolean, default=True)

    leetcode_username: Mapped[str | None] = mapped_column(String(100), nullable=True)
    linkedin_url: Mapped[str | None] = mapped_column(String(300), nullable=True)
    linkedin_data: Mapped[dict] = mapped_column(JSON, default=dict)

    github_cache: Mapped[dict] = mapped_column(JSON, default=dict)
    github_synced_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    leetcode_cache: Mapped[dict] = mapped_column(JSON, default=dict)
    leetcode_synced_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    ai_cache: Mapped[dict] = mapped_column(JSON, default=dict)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, onupdate=utcnow)
