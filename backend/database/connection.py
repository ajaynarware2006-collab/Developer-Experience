import os
from pathlib import Path

from dotenv import load_dotenv
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

_backend = Path(__file__).resolve().parents[1]
load_dotenv(_backend / ".env")
load_dotenv(_backend.parent / ".env")

DATABASE_URL = os.getenv("DATABASE_URL")
if not DATABASE_URL:
    raise RuntimeError(
        f"DATABASE_URL is missing. Create {_backend / '.env'} (copy .env.example) "
        "and set DATABASE_URL=postgresql+psycopg2://user:password@localhost:5432/devxp"
    )

engine = create_engine(DATABASE_URL, echo=False, pool_pre_ping=True)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
