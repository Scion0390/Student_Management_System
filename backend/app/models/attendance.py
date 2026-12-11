from sqlalchemy import (
    Column,
    Integer,
    String,
    Date,
    DateTime,
    ForeignKey,
    UniqueConstraint,
    CheckConstraint
)

from sqlalchemy.orm import relationship
from sqlalchemy.sql import func

from app.database.connection import Base


class Attendance(Base):

    __tablename__ = "attendance"

    # ==========================================
    # TABLE CONSTRAINTS
    # ==========================================

    __table_args__ = (

        # One attendance record per student,
        # timetable lecture and attendance date.
        UniqueConstraint(
            "student_id",
            "timetable_id",
            "attendance_date",
            name="unique_student_timetable_attendance"
        ),

        # Allowed attendance statuses.
        CheckConstraint(
            "status IN ('Present', 'Absent', 'Late', 'Leave')",
            name="check_attendance_status"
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
    # STUDENT
    # ==========================================

    student_id = Column(
        Integer,
        ForeignKey("students.id", ondelete="CASCADE"),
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
        ForeignKey("teachers.id", ondelete="RESTRICT"),
        nullable=False,
        index=True
    )

    # ==========================================
    # TIMETABLE LECTURE
    # ==========================================

    timetable_id = Column(
        Integer,
        ForeignKey("timetable.id", ondelete="RESTRICT"),
        nullable=False,
        index=True
    )

    # ==========================================
    # ATTENDANCE DATE
    # ==========================================

    attendance_date = Column(
        Date,
        nullable=False,
        index=True
    )

    # ==========================================
    # ATTENDANCE STATUS
    # ==========================================

    status = Column(
        String(20),
        nullable=False
    )

    # ==========================================
    # REMARKS
    # ==========================================

    remarks = Column(
        String(255),
        nullable=True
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

    student = relationship(
        "Student"
    )

    subject = relationship(
        "Subject"
    )

    teacher = relationship(
        "Teacher"
    )

    timetable = relationship(
        "Timetable"
    )