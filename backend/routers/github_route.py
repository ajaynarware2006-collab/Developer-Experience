from fastapi import APIRouter, Depends, HTTPException

from backend.repositories.user_repository import clear_github_data, get_user_by_id
from backend.routers.auth_route import github_authorize_url
from backend.services import sync_service
from backend.services.auth_service import get_current_user
from backend.services.jwt_service import create_state_token

router = APIRouter(prefix="/devxp/github", tags=["GitHub"])


@router.get("/stats")
def github_stats(refresh: bool = False, user_id: int = Depends(get_current_user)):
    user = get_user_by_id(user_id)
    if not user:
        raise HTTPException(404, "User not found.")
    if not user.github_access_token:
        return {"connected": False}
    try:
        return sync_service.github_overview(user_id, force=refresh)
    except Exception as error:
        raise HTTPException(502, f"GitHub API error: {error}")


@router.post("/connect-url")
def connect_url(user_id: int = Depends(get_current_user)):
    """Lets an e-mail/password user attach GitHub (the state token remembers who is connecting)."""
    return {"url": github_authorize_url(create_state_token("github_connect", user_id))}


@router.delete("")
def disconnect(user_id: int = Depends(get_current_user)):
    clear_github_data(user_id)
    return {"success": True}
