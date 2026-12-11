from pydantic import BaseModel, ConfigDict, Field
from typing import Optional


class SubjectCreate(BaseModel):

    name: str = Field(min_length=2, max_length=150)

    code: str = Field(min_length=2, max_length=50)

    description: Optional[str] = None

    course_ids: list[int] = Field(min_length=1)


class SubjectUpdate(BaseModel):

    name: Optional[str] = Field(
        default=None,
        min_length=2,
        max_length=150
    )

    code: Optional[str] = Field(
        default=None,
        min_length=2,
        max_length=50
    )

    description: Optional[str] = None

    course_ids: Optional[list[int]] = Field(
        default=None,
        min_length=1
    )

    is_active: Optional[bool] = None


class SubjectResponse(BaseModel):

    id: int

    name: str

    code: str

    description: Optional[str] = None

    course_ids: list[int]

    is_active: bool

    model_config = ConfigDict(from_attributes=True)