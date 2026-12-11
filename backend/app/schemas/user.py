from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field


class UserCreate(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    age: int = Field(..., ge=1, le=120)
    email: EmailStr
    password: str
    role: Literal["admin", "teacher", "headmaster"]


class UserLogin(BaseModel):
    email: EmailStr
    password: str


class UserResponse(BaseModel):
    id: str
    name: str
    age: int
    email: EmailStr
    role: str
    is_active: bool
    profile_image: str | None = None
    created_at: datetime | None = None

    model_config = ConfigDict(from_attributes=True)


class UserProfileUpdate(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    age: int = Field(..., ge=1, le=120)
    email: EmailStr


class PasswordChange(BaseModel):
    current_password: str
    new_password: str = Field(min_length=8, max_length=128)