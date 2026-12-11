from datetime import date
from typing import Optional, Literal

from pydantic import BaseModel, ConfigDict, Field


# ==========================================
# COMMON VALIDATION
# ==========================================

AttendanceStatus = Literal[
    "Present",
    "Absent",
    "Late",
    "Leave"
]


# ==========================================
# CREATE SINGLE ATTENDANCE
# ==========================================

class AttendanceCreate(BaseModel):

    student_id: int = Field(gt=0)

    timetable_id: int = Field(gt=0)

    attendance_date: date

    status: AttendanceStatus

    remarks: Optional[str] = Field(
        default=None,
        max_length=255
    )


# ==========================================
# BULK ATTENDANCE
# ==========================================

class BulkAttendanceRecord(BaseModel):

    student_id: int = Field(gt=0)

    status: AttendanceStatus

    remarks: Optional[str] = Field(
        default=None,
        max_length=255
    )


class BulkAttendanceCreate(BaseModel):

    timetable_id: int = Field(gt=0)

    attendance_date: date

    records: list[BulkAttendanceRecord] = Field(
        min_length=1
    )


class BulkAttendanceResponse(BaseModel):

    message: str

    total_records: int

    records: list["AttendanceResponse"]


# ==========================================
# UPDATE ATTENDANCE
# ==========================================

class AttendanceUpdate(BaseModel):

    status: Optional[AttendanceStatus] = None

    remarks: Optional[str] = Field(
        default=None,
        max_length=255
    )


# ==========================================
# ATTENDANCE RESPONSE
# ==========================================

class AttendanceResponse(BaseModel):

    id: int

    student_id: int

    subject_id: int

    teacher_id: int

    timetable_id: int

    attendance_date: date

    status: str

    remarks: Optional[str] = None

    model_config = ConfigDict(
        from_attributes=True
    )