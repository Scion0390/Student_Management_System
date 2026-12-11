from typing import List, Optional

from pydantic import (
    BaseModel,
    ConfigDict,
    EmailStr,
    Field
)


# ==========================================
# CREATE TEACHER
# ==========================================

class TeacherCreate(BaseModel):

    name: str = Field(
        min_length=2,
        max_length=100
    )

    age: int = Field(
        ge=22,
        le=66
    )

    email: EmailStr

    password: str = Field(
        min_length=8
    )

    employee_id: str = Field(
        min_length=2,
        max_length=50
    )

    phone: str = Field(
        min_length=10,
        max_length=20
    )

    qualification: str = Field(
        min_length=2,
        max_length=150
    )

    subject_ids: List[int] = Field(
        min_length=1
    )


# ==========================================
# UPDATE TEACHER
# ==========================================

class TeacherUpdate(BaseModel):

    employee_id: Optional[str] = Field(
        default=None,
        min_length=2,
        max_length=50
    )

    age: Optional[int] = Field(
        default=None,
        ge=22,
        le=66
    )

    phone: Optional[str] = Field(
        default=None,
        min_length=10,
        max_length=20
    )

    qualification: Optional[str] = Field(
        default=None,
        min_length=2,
        max_length=150
    )

    # Activate or deactivate teacher
    is_active: Optional[bool] = None

    # Update assigned subjects
    subject_ids: Optional[List[int]] = None


# ==========================================
# TEACHER RESPONSE
# ==========================================

class TeacherResponse(BaseModel):

    id: int

    user_id: str

    name: str

    age: int

    email: EmailStr

    employee_id: str

    phone: str

    qualification: str

    is_active: bool

    subject_ids: List[int] = Field(
        default_factory=list
    )

    # Teacher profile picture
    profile_image: Optional[str] = None

    model_config = ConfigDict(
        from_attributes=True
    )