from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, EmailStr, Field

from app.core.permissions import Role


class UserCreate(BaseModel):
    full_name: str = Field(min_length=2, max_length=150)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    role: Role
    hospital_id: UUID | None = None
    status: str = Field(default="active", pattern="^(active|inactive|pending)$")


class UserUpdateMe(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=150)
    notification_preferences: dict | None = None
    current_password: str | None = Field(default=None, min_length=1, max_length=128)
    new_password: str | None = Field(default=None, min_length=8, max_length=128)


class UserStatusUpdate(BaseModel):
    status: str = Field(pattern="^(active|inactive|pending)$")


class UserResponse(BaseModel):
    id: UUID
    full_name: str
    email: EmailStr
    role: str
    hospital_id: UUID | None = None
    hospital_code: str | None = None
    hospital_name: str | None = None
    status: str
    notification_preferences: dict = Field(default_factory=dict)
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)
