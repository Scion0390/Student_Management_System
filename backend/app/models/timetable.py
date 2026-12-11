from sqlalchemy import (
    Column,
    Integer,
    String,
    Time,
    Boolean,
    DateTime,
    ForeignKey,
    CheckConstraint
)

from sqlalchemy.orm import relationship
from sqlalchemy.sql import func

from app.database.connection import Base


class Timetable(Base):

    __tablename__ = "timetable"

    # ==========================================
    # TABLE CONSTRAINTS
    # ==========================================

    __table_args__ = (

        CheckConstraint(
            "day_of_week IN ('Monday', 'Tuesday', 'Wednesday', "
            "'Thursday', 'Friday', 'Saturday', 'Sunday')",
            name="check_timetable_day"
        ),

        CheckConstraint(
            "end_time > start_time",
            name="check_timetable_time"
        ),

        CheckConstraint(
            "lecture_number BETWEEN 1 AND 5",
            name="check_timetable_lecture_number"
        ),
    )

    # ==========================================
    # PRIMARY KEY
    # ==========================================

    id = Column(
        Integer,
        primary_key=True,
        index=True
    )

    # ==========================================
    # LECTURE NUMBER
    # ==========================================

    lecture_number = Column(
        Integer,
        nullable=False
    )

    # ==========================================
    # DAY AND TIME
    # ==========================================

    day_of_week = Column(
        String(15),
        nullable=False
    )

    start_time = Column(
        Time,
        nullable=False
    )

    end_time = Column(
        Time,
        nullable=False
    )

    # ==========================================
    # COURSE
    # ==========================================

    course_id = Column(
        Integer,
        ForeignKey("courses.id", ondelete="CASCADE"),
        nullable=False,
        index=True
    )

    # ==========================================
    # SUBJECT
    # ==========================================

    subject_id = Column(
        Integer,
        ForeignKey("subjects.id", ondelete="CASCADE"),
        nullable=False,
        index=True
    )

    # ==========================================
    # TEACHER
    # ==========================================

    teacher_id = Column(
        Integer,
        ForeignKey("teachers.id", ondelete="CASCADE"),
        nullable=False,
        index=True
    )

    # ==========================================
    # BUILDING AND ROOM
    # ==========================================

    building = Column(
        String(100),
        nullable=False
    )

    room = Column(
        String(50),
        nullable=False
    )

    # ==========================================
    # STATUS
    # ==========================================

    is_active = Column(
        Boolean,
        default=True,
        nullable=False
    )

    # ==========================================
    # CREATED AT
    # ==========================================

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False
    )

    # ==========================================
    # RELATIONSHIPS
    # ==========================================

    course = relationship(
        "Course"
    )

    subject = relationship(
        "Subject"
    )

    teacher = relationship(
        "Teacher"
    )