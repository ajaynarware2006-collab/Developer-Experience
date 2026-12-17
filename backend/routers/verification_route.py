from fastapi import APIRouter, HTTPException

from backend.schemas.verification_code import SendVerificationCodeRequest, VerifyCodeRequest
from backend.services import signup_service
from backend.services.jwt_service import create_access_token

verification_router = APIRouter(prefix="/devxp", tags=["Verification"])


@verification_router.post("/sendcode")
def resend_code(data: SendVerificationCodeRequest):
    try:
        signup_service.resend(data.email)
    except signup_service.SignupError as error:
        raise HTTPException(error.status, str(error))
    return {"success": True, "message": "Verification code sent."}


@verification_router.post("/verifycode")
def verify_code(data: VerifyCodeRequest):
    """On success the account is created (sign-ups) and the user is logged in right away."""
    ok, message, user_id = signup_service.verify(data.email, data.code_entered)
    out = {"success": ok, "message": message}
    if ok and user_id:
        out["access_token"] = create_access_token(user_id)
    return out
