from decimal import Decimal
from typing import Optional

from pydantic import (
    BaseModel,
    ConfigDict,
    Field
)


# ==========================================
# CREATE RESULT
# ==========================================

class ExamResultCreate(BaseModel):

    exam_id: int = Field(gt=0)

    student_id: int = Field(gt=0)

    marks_obtained: Decimal = Field(
        ge=0,
        max_digits=6,
        decimal_places=2
    )

    remarks: Optional[str] = Field(
        default=None,
        max_length=255
    )


# ==========================================
# UPDATE RESULT
# ==========================================

class ExamResultUpdate(BaseModel):

    marks_obtained: Optional[Decimal] = Field(
        default=None,
        ge=0,
        max_digits=6,
        decimal_places=2
    )

    remarks: Optional[str] = Field(
        default=None,
        max_length=255
    )


# ==========================================
# RESULT RESPONSE
# ==========================================

class ExamResultResponse(BaseModel):

    id: int

    exam_id: int
    student_id: int

    marks_obtained: Decimal

    percentage: Decimal

    grade: str

    status: str

    remarks: Optional[str] = None

    is_published: bool

    model_config = ConfigDict(from_attributes=True)