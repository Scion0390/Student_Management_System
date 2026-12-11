from decimal import Decimal
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field


# ==========================================
# CREATE COURSE
# ==========================================

class CourseCreate(BaseModel):

    name: str = Field(min_length=2, max_length=150)
    code: str = Field(min_length=2, max_length=50)
    description: Optional[str] = None
    duration: Optional[str] = None

    total_fees: Decimal = Field(
        ge=0,
        max_digits=10,
        decimal_places=2
    )

    total_semesters: int = Field(ge=1, le=20)
    total_seats: int = Field(ge=1)
    semester_duration: int = Field(default=6, ge=6, le=6)


# ==========================================
# UPDATE COURSE
# ==========================================

class CourseUpdate(BaseModel):

    name: Optional[str] = Field(default=None, min_length=2, max_length=150)
    code: Optional[str] = Field(default=None, min_length=2, max_length=50)
    description: Optional[str] = None
    duration: Optional[str] = None

    total_fees: Optional[Decimal] = Field(
        default=None,
        ge=0,
        max_digits=10,
        decimal_places=2
    )

    total_semesters: Optional[int] = Field(default=None, ge=1, le=20)
    total_seats: Optional[int] = Field(default=None, ge=1)
    semester_duration: Optional[int] = Field(default=None, ge=6, le=6)
    is_active: Optional[bool] = None


# ==========================================
# COURSE RESPONSE
# ==========================================

class CourseResponse(BaseModel):

    id: int
    name: str
    code: str
    description: Optional[str] = None
    duration: Optional[str] = None
    total_fees: Decimal
    total_semesters: int
    total_seats: int

    enrolled_students: int = 0
    available_seats: int = 0

    semester_duration: int
    is_active: bool

    model_config = ConfigDict(from_attributes=True)