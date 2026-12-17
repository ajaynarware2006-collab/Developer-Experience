from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr


class EmailVerificationCreate(BaseModel):
    user_id: int
    code: str
    expires_at: datetime


class EmailVerificationUpdate(BaseModel):
    verified_at: datetime | None = None
    attempts: int | None = None


class EmailVerificationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    expires_at: datetime
    verified_at: datetime | None
    attempts: int
    created_at: datetime


class SendVerificationCodeRequest(BaseModel):
    email: EmailStr


class VerifyCodeRequest(BaseModel):
    email: EmailStr
    code_entered: str
