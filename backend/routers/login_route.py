from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, Field

from backend.repositories.user_repository import get_user_by_id, update_user_name
from backend.schemas.user import Login, UserResponse
from backend.services.auth_service import authenticate_user, get_current_user
from backend.services.jwt_service import create_access_token

login_route = APIRouter(prefix="/devxp", tags=["Login"])


class LoginResponse(UserResponse):
    access_token: str


class NameUpdate(BaseModel):
    name: str = Field(min_length=1, max_length=120)


@login_route.get("/me", response_model=UserResponse)
def get_me(user_id: int = Depends(get_current_user)):
    user = get_user_by_id(user_id)
    if user is None:
        raise HTTPException(404, "User not found.")
    return user


@login_route.patch("/me", response_model=UserResponse)
def update_me(data: NameUpdate, user_id: int = Depends(get_current_user)):
    user = update_user_name(user_id, data.name)
    if user is None:
        raise HTTPException(404, "User not found.")
    return user


@login_route.post("/authenticate_user", response_model=LoginResponse)
def authenticate_user_route(userlogin: Login):
    user = authenticate_user(userlogin.email, userlogin.password)
    if user is None:
        raise HTTPException(401, "Invalid email or password.")
    if not user.email_verified:
        # frontend sends the user to the verify screen when it sees this code
        raise HTTPException(403, detail={"code": "EMAIL_NOT_VERIFIED", "user_id": user.id, "email": user.email,
                                         "message": "Please verify your email first."})
    token = create_access_token(user.id)
    return LoginResponse(**UserResponse.model_validate(user).model_dump(), access_token=token)


@login_route.post("/logout")
def logout(response: Response):
    response.delete_cookie("access_token", path="/")
    return {"success": True, "message": "Logged out successfully."}
