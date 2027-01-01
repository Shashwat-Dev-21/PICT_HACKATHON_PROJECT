from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, EmailStr, Field

from app.core.permissions import Role


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)
    remember_me: bool = False


class AuthUserResponse(BaseModel):
    id: UUID
    full_name: str
    email: EmailStr
    role: Role
    hospital_id: UUID | None = None
    hospital_code: str | None = None
    hospital_name: str | None = None
    status: str
    permissions: list[str]
    notification_preferences: dict = Field(default_factory=dict)

    model_config = ConfigDict(from_attributes=True)


class LoginResponse(BaseModel):
    user: AuthUserResponse
    csrf_token: str
    message: str = "Authenticated"


class AccessRequestCreate(BaseModel):
    full_name: str = Field(min_length=2, max_length=150)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    confirm_password: str = Field(min_length=8, max_length=128)
    organization: str = Field(min_length=2, max_length=200)
    requested_role: Role
    reason: str = Field(min_length=10, max_length=1000)


class AccessRequestResponse(BaseModel):
    id: UUID
    full_name: str
    email: EmailStr
    organization: str
    requested_role: str
    reason: str
    status: str
    reviewed_by: UUID | None = None
    reviewed_at: datetime | None = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class AccessRequestReview(BaseModel):
    decision: str = Field(pattern="^(approved|rejected)$")
    hospital_id: UUID | None = None
    assigned_role: Role | None = None


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ForgotPasswordResponse(BaseModel):
    message: str
    dev_reset_token: str | None = None


class ResetPasswordRequest(BaseModel):
    token: str = Field(min_length=16, max_length=256)
    new_password: str = Field(min_length=8, max_length=128)
    confirm_password: str = Field(min_length=8, max_length=128)
