from sqlalchemy import (
    Column,
    Integer,
    String,
    Date,
    Time,
    DateTime,
    ForeignKey,
    CheckConstraint
)
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func

from app.database.connection import Base


class Examination(Base):

    __tablename__ = "examinations"

    __table_args__ = (

        CheckConstraint(
            "semester BETWEEN 1 AND 6",
            name="check_exam_semester"
        ),

        CheckConstraint(
            "total_marks BETWEEN 1 AND 100",
            name="check_exam_total_marks"
        ),

        CheckConstraint(
            "passing_marks BETWEEN 25 AND 100",
            name="check_exam_passing_marks"
        ),

        CheckConstraint(
            "passing_marks <= total_marks",
            name="check_exam_passing_not_above_total"
        ),

    )

    id = Column(
        Integer,
        primary_key=True,
        index=True
    )

    exam_name = Column(
        String(20),
        nullable=False
    )

    semester = Column(
        Integer,
        nullable=False
    )

    course_id = Column(
        Integer,
        ForeignKey("courses.id", ondelete="RESTRICT"),
        nullable=False,
        index=True
    )

    subject_id = Column(
        Integer,
        ForeignKey("subjects.id", ondelete="RESTRICT"),
        nullable=False,
        index=True
    )

    exam_date = Column(
        Date,
        nullable=False,
        index=True
    )

    start_time = Column(
        Time,
        nullable=False
    )

    end_time = Column(
        Time,
        nullable=False
    )

    total_marks = Column(
        Integer,
        nullable=False
    )

    passing_marks = Column(
        Integer,
        nullable=False
    )

    room_number = Column(
        String(50),
        nullable=False
    )

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False
    )

    # Relationships

    course = relationship(
        "Course"
    )

    subject = relationship(
        "Subject"
    )

    # Building name automatically comes from course name

    @property
    def building_name(self):

        return self.course.name if self.course else None