from pydantic import BaseModel, ConfigDict
from typing import Optional, Literal
from datetime import date, datetime


# Data returned by the backend
class TeacherAttendanceResponse(BaseModel):
    id: int
    teacher_id: int
    attendance_date: date
    status: Literal["Present", "Late", "Absent", "Leave"]
    login_time: Optional[datetime] = None
    remarks: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)


# Data received when updating teacher attendance
class TeacherAttendanceUpdate(BaseModel):
    status: Optional[
        Literal["Present", "Late", "Absent", "Leave"]
    ] = None

    remarks: Optional[str] = None