from datetime import date, time
from typing import Optional, Literal

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    model_validator
)


ExamName = Literal["MST-1", "MST-2", "Final"]


class ExaminationCreate(BaseModel):

    exam_name: ExamName

    semester: int = Field(ge=1, le=6)

    course_id: int = Field(gt=0)

    subject_id: int = Field(gt=0)

    exam_date: date

    start_time: time

    end_time: time

    total_marks: int = Field(ge=1, le=100)

    passing_marks: int = Field(ge=25, le=100)

    room_number: str = Field(
        pattern=r"^(101|102|103)$"
    )

    @model_validator(mode="after")
    def validate_exam(self):

        # Passing marks
        if self.passing_marks > self.total_marks:
            raise ValueError(
                "Passing marks cannot exceed total marks."
            )

        # Time validation
        if self.end_time <= self.start_time:
            raise ValueError(
                "End time must be later than start time."
            )

        # Past date validation
        if self.exam_date < date.today():
            raise ValueError(
                "Past examination dates are not allowed."
            )

        # Final examination month validation
        if self.exam_name == "Final":

            month = self.exam_date.month

            if self.semester in [2, 4, 6] and month not in [5, 6]:
                raise ValueError(
                    "Even semester final exams must be in May or June."
                )

            if self.semester in [1, 3, 5] and month not in [12, 1]:
                raise ValueError(
                    "Odd semester final exams must be in December or January."
                )

        return self


class ExaminationUpdate(BaseModel):

    exam_name: Optional[ExamName] = None

    semester: Optional[int] = Field(
        default=None,
        ge=1,
        le=6
    )

    course_id: Optional[int] = Field(
        default=None,
        gt=0
    )

    subject_id: Optional[int] = Field(
        default=None,
        gt=0
    )

    exam_date: Optional[date] = None

    start_time: Optional[time] = None

    end_time: Optional[time] = None

    total_marks: Optional[int] = Field(
        default=None,
        ge=1,
        le=100
    )

    passing_marks: Optional[int] = Field(
        default=None,
        ge=25,
        le=100
    )

    room_number: Optional[str] = Field(
        default=None,
        pattern=r"^(101|102|103)$"
    )


class ExaminationResponse(BaseModel):

    id: int
    exam_name: str
    semester: int

    course_id: int
    course_name: Optional[str] = None

    subject_id: int
    subject_name: Optional[str] = None

    exam_date: date
    start_time: time
    end_time: time

    total_marks: int
    passing_marks: int

    room_number: str
    building_name: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)