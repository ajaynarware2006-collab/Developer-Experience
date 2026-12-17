import mimetypes
import os
import re
import uuid
from pathlib import Path

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from sqlalchemy import func, select

from backend.database.connection import SessionLocal
from backend.models.project import Project, ProjectFile
from backend.services import project_service, resume_service, sync_service
from backend.repositories.profile_repository import get_profile_by_user_id
from backend.services.auth_service import get_current_user
from backend.services.timeutil import iso

router = APIRouter(prefix="/devxp/projects", tags=["Projects"])

UPLOAD_DIR = Path(os.getenv("UPLOAD_DIR") or Path(__file__).resolve().parents[1] / "uploads")
MAX_BYTES = 10 * 1024 * 1024
MAX_FILES_PER_PROJECT = 10
ALLOWED = {".pdf", ".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg", ".zip", ".md", ".txt", ".doc", ".docx", ".ppt", ".pptx", ".xls", ".xlsx",
           ".csv", ".json", ".ipynb", ".py", ".js", ".ts", ".tsx", ".java", ".cpp", ".mp4", ".webm"}


class ProjectIn(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    description: str = Field(default="", max_length=3000)
    tech_stack: list[str] = Field(default_factory=list, max_length=20)
    repo_url: str | None = Field(default=None, max_length=300)
    live_url: str | None = Field(default=None, max_length=300)
    highlights: list[str] = Field(default_factory=list, max_length=8)
    status: str = Field(default="in_progress", pattern="^(idea|in_progress|completed)$")
    source: str = Field(default="manual", pattern="^(manual|github|ai)$")


def _file_out(f: ProjectFile) -> dict:
    return {"id": f.id, "filename": f.filename, "content_type": f.content_type, "size": f.size, "created_at": iso(f.created_at)}


def _out(p: Project, files: list[ProjectFile]) -> dict:
    return {"id": p.id, "title": p.title, "description": p.description, "tech_stack": p.tech_stack or [], "repo_url": p.repo_url,
            "live_url": p.live_url, "highlights": p.highlights or [], "status": p.status, "source": p.source,
            "created_at": iso(p.created_at), "updated_at": iso(p.updated_at), "files": [_file_out(f) for f in files]}


def _clean(data: ProjectIn) -> dict:
    d = data.model_dump()
    d["tech_stack"] = [t.strip()[:40] for t in d["tech_stack"] if t.strip()]
    d["highlights"] = [h.strip()[:400] for h in d["highlights"] if h.strip()]
    for k in ("repo_url", "live_url"):
        v = (d[k] or "").strip()
        d[k] = v if not v or v.startswith(("http://", "https://")) else "https://" + v
    d["title"] = d["title"].strip()
    return d


def _owned(db, project_id: int, user_id: int) -> Project:
    p = db.get(Project, project_id)
    if p is None or p.user_id != user_id:
        raise HTTPException(404, "Project not found.")
    return p


def _files_of(db, project_id: int) -> list[ProjectFile]:
    return list(db.scalars(select(ProjectFile).where(ProjectFile.project_id == project_id).order_by(ProjectFile.id)))


@router.get("")
def list_projects(user_id: int = Depends(get_current_user)):
    with SessionLocal() as db:
        projects = list(db.scalars(select(Project).where(Project.user_id == user_id).order_by(Project.id.desc())))
        return [_out(p, _files_of(db, p.id)) for p in projects]


@router.get("/suggestions")
def suggestions(refresh: bool = False, user_id: int = Depends(get_current_user)):
    with SessionLocal() as db:
        titles = list(db.scalars(select(Project.title).where(Project.user_id == user_id)))
    return project_service.suggestions(user_id, titles, refresh)


@router.post("/import-github")
def import_github(user_id: int = Depends(get_current_user)):
    """Creates projects from your top public GitHub repos (skips ones already imported)."""
    try:
        gh = sync_service.github_overview(user_id)
    except Exception as error:
        raise HTTPException(502, f"GitHub error: {error}")
    if not gh.get("connected"):
        raise HTTPException(400, "Connect GitHub first (Integrations).")
    added = 0
    with SessionLocal() as db:
        existing = {(p.repo_url or "").lower() for p in db.scalars(select(Project).where(Project.user_id == user_id))}
        for r in gh.get("top_repos", []):
            if r["url"].lower() in existing:
                continue
            db.add(Project(user_id=user_id, title=r["name"].replace("-", " ").replace("_", " ")[:200], description=(r.get("description") or "")[:3000],
                           tech_stack=[r["language"]] if r.get("language") else [], repo_url=r["url"], status="completed", source="github", highlights=[]))
            added += 1
        db.commit()
    return {"added": added}


@router.post("")
def create_project(data: ProjectIn, user_id: int = Depends(get_current_user)):
    with SessionLocal() as db:
        if (db.scalar(select(func.count(Project.id)).where(Project.user_id == user_id)) or 0) >= 50:
            raise HTTPException(400, "Project limit reached (50).")
        p = Project(user_id=user_id, **_clean(data))
        db.add(p)
        db.commit()
        db.refresh(p)
        return _out(p, [])


@router.put("/{project_id}")
def update_project(project_id: int, data: ProjectIn, user_id: int = Depends(get_current_user)):
    with SessionLocal() as db:
        p = _owned(db, project_id, user_id)
        for k, v in _clean(data).items():
            setattr(p, k, v)
        db.commit()
        db.refresh(p)
        return _out(p, _files_of(db, p.id))


@router.delete("/{project_id}")
def delete_project(project_id: int, user_id: int = Depends(get_current_user)):
    with SessionLocal() as db:
        p = _owned(db, project_id, user_id)
        for f in _files_of(db, p.id):
            (UPLOAD_DIR / str(user_id) / f.stored_name).unlink(missing_ok=True)
        db.delete(p)
        db.commit()
    return {"success": True}


@router.post("/{project_id}/ai-bullets")
def ai_bullets(project_id: int, user_id: int = Depends(get_current_user)):
    profile = get_profile_by_user_id(user_id)
    with SessionLocal() as db:
        p = _owned(db, project_id, user_id)
        proj = {"title": p.title, "description": p.description, "tech_stack": p.tech_stack, "highlights": p.highlights}
    return {"bullets": resume_service.ai_project_bullets(proj, profile.career_goal if profile else "")}


# ------------------------------------------------------------------ files
@router.post("/{project_id}/files")
async def upload_files(project_id: int, files: list[UploadFile] = File(...), user_id: int = Depends(get_current_user)):
    with SessionLocal() as db:
        _owned(db, project_id, user_id)
        count = db.scalar(select(func.count(ProjectFile.id)).where(ProjectFile.project_id == project_id)) or 0
    if count + len(files) > MAX_FILES_PER_PROJECT:
        raise HTTPException(400, f"A project can hold up to {MAX_FILES_PER_PROJECT} files.")
    folder = UPLOAD_DIR / str(user_id)
    folder.mkdir(parents=True, exist_ok=True)
    saved = []
    for up in files:
        name = re.sub(r"[^\w.\- ]", "_", Path(up.filename or "file").name)[:150] or "file"
        ext = Path(name).suffix.lower()
        if ext not in ALLOWED:
            raise HTTPException(400, f"'{name}': file type {ext or '(none)'} is not allowed.")
        raw = await up.read(MAX_BYTES + 1)
        if len(raw) > MAX_BYTES:
            raise HTTPException(413, f"'{name}' is larger than 10 MB.")
        stored = f"{uuid.uuid4().hex}{ext}"
        (folder / stored).write_bytes(raw)
        saved.append((name, stored, len(raw)))
    with SessionLocal() as db:
        rows = [ProjectFile(project_id=project_id, user_id=user_id, filename=n, stored_name=s, size=z,
                            content_type=mimetypes.guess_type(n)[0] or "application/octet-stream") for n, s, z in saved]
        db.add_all(rows)
        db.commit()
        for r in rows:
            db.refresh(r)
        return [_file_out(r) for r in rows]


@router.get("/{project_id}/files/{file_id}")
def download_file(project_id: int, file_id: int, user_id: int = Depends(get_current_user)):
    with SessionLocal() as db:
        _owned(db, project_id, user_id)
        f = db.get(ProjectFile, file_id)
        if f is None or f.project_id != project_id:
            raise HTTPException(404, "File not found.")
        path = UPLOAD_DIR / str(user_id) / f.stored_name
        name, ctype = f.filename, f.content_type
    if not path.exists():
        raise HTTPException(404, "File is missing on the server.")
    return FileResponse(path, filename=name, media_type=ctype)


@router.delete("/{project_id}/files/{file_id}")
def delete_file(project_id: int, file_id: int, user_id: int = Depends(get_current_user)):
    with SessionLocal() as db:
        _owned(db, project_id, user_id)
        f = db.get(ProjectFile, file_id)
        if f is None or f.project_id != project_id:
            raise HTTPException(404, "File not found.")
        (UPLOAD_DIR / str(user_id) / f.stored_name).unlink(missing_ok=True)
        db.delete(f)
        db.commit()
    return {"success": True}
