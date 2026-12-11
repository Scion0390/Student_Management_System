from sqlalchemy import (
    Column,
    Integer,
    String,
    Text,
    Boolean,
    DateTime,
    Numeric,
    CheckConstraint
)
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func

from app.database.connection import Base


class Course(Base):

    __tablename__ = "courses"

    __table_args__ = (
        CheckConstraint(
            "total_fees >= 0",
            name="check_course_total_fees"
        ),
        CheckConstraint(
            "total_semesters > 0",
            name="check_course_total_semesters"
        ),
        CheckConstraint(
            "semester_duration = 6",
            name="check_semester_duration"
        ),
        CheckConstraint(
            "total_seats > 0",
            name="check_course_total_seats"
        ),
    )

    id = Column(
        Integer,
        primary_key=True,
        index=True
    )

    name = Column(
        String(150),
        unique=True,
        nullable=False
    )

    code = Column(
        String(50),
        unique=True,
        nullable=False
    )

    description = Column(
        Text,
        nullable=True
    )

    duration = Column(
        String(50),
        nullable=True
    )

    total_fees = Column(
        Numeric(10, 2),
        nullable=False,
        default=0
    )

    total_semesters = Column(
        Integer,
        nullable=False,
        default=1
    )

    total_seats = Column(
        Integer,
        nullable=False,
        default=1
    )

    semester_duration = Column(
        Integer,
        nullable=False,
        default=6
    )

    is_active = Column(
        Boolean,
        default=True,
        nullable=False
    )

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False
    )

    # Students enrolled in this course
    students = relationship(
        "Student",
        back_populates="course"
    )

    # Multiple subjects belonging to this course
    subjects = relationship(
        "Subject",
        secondary="subject_courses",
        back_populates="courses"
    )