import logging
import os
from contextlib import asynccontextmanager

from dotenv import load_dotenv
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from pathlib import Path  # noqa: E402

_here = Path(__file__).resolve().parent
load_dotenv(_here / '.env')   # backend/.env
load_dotenv(_here.parent / '.env')  # or a .env next to the backend folder
load_dotenv()

import backend.models  # noqa: E402,F401  (registers every table with SQLAlchemy)
from backend.database.base import Base  # noqa: E402
from backend.database.connection import engine  # noqa: E402
from backend.routers.auth_route import router as auth_router  # noqa: E402
from backend.routers.github_route import router as github_router  # noqa: E402
from backend.routers.integrations_route import router as integrations_router  # noqa: E402
from backend.routers.login_route import login_route  # noqa: E402
from backend.routers.notification_route import router as notification_router  # noqa: E402
from backend.routers.overview_route import router as overview_router  # noqa: E402
from backend.routers.profile_route import profile_router  # noqa: E402
from backend.routers.roadmap_route import roadmap_router  # noqa: E402
from backend.routers.verification_route import verification_router  # noqa: E402
from backend.routers.project_route import router as project_router  # noqa: E402
from backend.routers.resume_route import router as resume_router  # noqa: E402
from backend.routers.chat_route import router as chat_router  # noqa: E402
from backend.services import claude_service  # noqa: E402
from backend.services.notification_service import start_scheduler  # noqa: E402

log = logging.getLogger("devxp")


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(engine)  # creates any missing tables (existing ones are left untouched)
    if not claude_service.is_configured():
        log.warning("NVIDIA_API_KEY not set: roadmaps/suggestions will use built-in templates.")
    if os.getenv("ENABLE_SCHEDULER", "1") != "0":
        start_scheduler()
    yield


app = FastAPI(title="DEV/XP API", description="Backend API for DEV/XP", version="2.0.0", lifespan=lifespan)


# Added BEFORE CORS so it sits inside it: even unexpected 500s still carry CORS headers,
# so the browser shows the real error instead of a misleading "CORS / Failed to fetch".
@app.middleware("http")
async def catch_all_errors(request: Request, call_next):
    try:
        return await call_next(request)
    except Exception as error:  # pragma: no cover
        log.exception("Unhandled error on %s", request.url.path)
        return JSONResponse({"detail": f"Server error: {error}"}, status_code=500)


origins = [u.strip().rstrip("/") for u in os.getenv(
    "FRONTEND_URLS", "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000").split(",") if u.strip()]
app.add_middleware(CORSMiddleware, allow_origins=origins, allow_credentials=True, allow_methods=["*"], allow_headers=["*"])

for r in (auth_router, login_route, verification_router, profile_router, roadmap_router, overview_router,
          github_router, integrations_router, notification_router, project_router, resume_router, chat_router):
    app.include_router(r)


@app.get("/health")
def health_check():
    from backend.services import email_service
    return {"status": "ok", "message": "DEV/XP API is running", "ai_configured": claude_service.is_configured(),
            "smtp_configured": email_service.smtp_configured()}
