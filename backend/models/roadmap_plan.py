from datetime import date, datetime

from sqlalchemy import JSON, Date, DateTime, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from backend.database.base import Base
from backend.services.timeutil import utcnow


class RoadmapPlan(Base):
    """AI generated, week-wise / day-wise plan. `plan` = {"weeks": [...]}."""
    __tablename__ = "roadmap_plans"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    status: Mapped[str] = mapped_column(String(20), default="generating")  # generating | ready | failed
    source: Mapped[str] = mapped_column(String(20), default="ai")  # ai | template
    model: Mapped[str | None] = mapped_column(String(80), nullable=True)
    title: Mapped[str] = mapped_column(String(300), default="")
    summary: Mapped[str] = mapped_column(Text, default="")
    total_weeks: Mapped[int] = mapped_column(Integer, default=0)
    weeks_done: Mapped[int] = mapped_column(Integer, default=0)
    start_date: Mapped[date] = mapped_column(Date, nullable=False)
    plan: Mapped[dict] = mapped_column(JSON, default=dict)
    snapshot: Mapped[dict] = mapped_column(JSON, default=dict)
    error: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class TaskProgress(Base):
    __tablename__ = "task_progress"
    __table_args__ = (UniqueConstraint("plan_id", "task_key"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    plan_id: Mapped[int] = mapped_column(ForeignKey("roadmap_plans.id", ondelete="CASCADE"), index=True, nullable=False)
    task_key: Mapped[str] = mapped_column(String(20), nullable=False)  # "week-day-index"
    completed_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
