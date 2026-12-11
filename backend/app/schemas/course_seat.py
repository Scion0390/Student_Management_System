from pydantic import BaseModel, ConfigDict, Field
from typing import Optional


# Data received when adding course seats
class CourseSeatCreate(BaseModel):
    course_id: int
    total_seats: int = Field(ge=0)


# Data received when updating course seats
class CourseSeatUpdate(BaseModel):
    total_seats: Optional[int] = Field(default=None, ge=0)


# Data returned by the backend
class CourseSeatResponse(BaseModel):
    id: int
    course_id: int
    total_seats: int
    enrolled_seats: int
    available_seats: int

    model_config = ConfigDict(from_attributes=True)