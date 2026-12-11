from datetime import time
from typing import Literal, Optional

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    field_validator
)


# ==========================================
# COMMON VALIDATION
# ==========================================

Weekday = Literal[
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday"
]

RoomNumber = Literal["101", "102", "103"]

ALLOWED_START_TIMES = {
    time(9, 0),
    time(10, 0),
    time(11, 0),
    time(13, 0),
    time(14, 0),
}


# ==========================================
# CREATE TIMETABLE
# ==========================================

class TimetableCreate(BaseModel):

    lecture_number: int = Field(
        ge=1,
        le=5
    )

    day_of_week: Weekday

    start_time: time

    course_id: int = Field(gt=0)

    subject_id: int = Field(gt=0)

    teacher_id: int = Field(gt=0)

    room: RoomNumber

    @field_validator("start_time")
    @classmethod
    def validate_start_time(cls, value):

        if value not in ALLOWED_START_TIMES:
            raise ValueError(
                "Invalid time slot. Choose 9 AM, 10 AM, 11 AM, 1 PM or 2 PM."
            )

        return value


# ==========================================
# UPDATE TIMETABLE
# ==========================================

class TimetableUpdate(BaseModel):

    lecture_number: Optional[int] = Field(
        default=None,
        ge=1,
        le=5
    )

    day_of_week: Optional[Weekday] = None

    start_time: Optional[time] = None

    course_id: Optional[int] = Field(
        default=None,
        gt=0
    )

    subject_id: Optional[int] = Field(
        default=None,
        gt=0
    )

    teacher_id: Optional[int] = Field(
        default=None,
        gt=0
    )

    room: Optional[RoomNumber] = None

    is_active: Optional[bool] = None

    @field_validator("start_time")
    @classmethod
    def validate_start_time(cls, value):

        if value is not None and value not in ALLOWED_START_TIMES:
            raise ValueError(
                "Invalid time slot. Choose 9 AM, 10 AM, 11 AM, 1 PM or 2 PM."
            )

        return value


# ==========================================
# TIMETABLE RESPONSE
# ==========================================

class TimetableResponse(BaseModel):

    id: int

    lecture_number: int

    day_of_week: str

    start_time: time

    end_time: time

    course_id: int

    subject_id: int

    teacher_id: int

    building: str

    room: str

    is_active: bool

    model_config = ConfigDict(
        from_attributes=True
    )