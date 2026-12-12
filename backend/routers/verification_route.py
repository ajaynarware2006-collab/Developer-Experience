from fastapi import APIRouter, HTTPException

from backend.schemas.verification_code import SendVerificationCodeRequest, VerifyCodeRequest
from backend.services.email_service import send_verification_code
from backend.services.verification_service import VerificationError, create_email_verification, verify_email_code

verification_router = APIRouter(prefix="/devxp", tags=["Verification"])


@verification_router.post("/sendcode")
def send_verification_code_route(data: SendVerificationCodeRequest):
    try:
        _, code = create_email_verification(data.user_id, data.email)
    except VerificationError as error:
        raise HTTPException(error.status, str(error))
    try:
        send_verification_code(data.email, code)
    except Exception as error:
        raise HTTPException(502, f"Could not send the email ({error}). Check SMTP_EMAIL / SMTP_PASSWORD in backend/.env")
    return {"success": True, "message": "Verification code sent successfully."}


@verification_router.post("/verifycode")
def verify_code(data: VerifyCodeRequest):
    success, message = verify_email_code(data.user_id, data.code_entered)
    return {"success": success, "message": message}
