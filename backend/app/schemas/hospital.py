from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, EmailStr, Field


class HospitalCreate(BaseModel):
    hospital_code: str = Field(min_length=2, max_length=32, pattern="^[A-Za-z0-9_-]+$")
    hospital_name: str = Field(min_length=2, max_length=200)
    location: str = Field(min_length=2, max_length=150)
    hospital_type: str = Field(default="Simulated General Hospital", min_length=2, max_length=80)
    contact_email: EmailStr | None = None
    group_code: str | None = Field(default=None, max_length=16)
    status: str = Field(default="online", pattern="^(online|offline|inactive)$")
    is_simulated: bool = True


class HospitalUpdate(BaseModel):
    hospital_name: str | None = Field(default=None, min_length=2, max_length=200)
    location: str | None = Field(default=None, min_length=2, max_length=150)
    hospital_type: str | None = Field(default=None, min_length=2, max_length=80)
    contact_email: EmailStr | None = None
    group_code: str | None = Field(default=None, max_length=16)
    status: str | None = Field(default=None, pattern="^(online|offline|inactive)$")


class HospitalStatusUpdate(BaseModel):
    status: str = Field(pattern="^(online|offline|inactive)$")


class HospitalResponse(BaseModel):
    id: UUID
    hospital_code: str
    hospital_name: str
    location: str
    hospital_type: str
    contact_email: str | None = None
    group_code: str | None = None
    status: str
    is_simulated: bool
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)
