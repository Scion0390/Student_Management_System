from sqlalchemy import (
    Column,
    Integer,
    String,
    Date,
    Time,
    DateTime,
    ForeignKey,
    UniqueConstraint
)
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func

from app.database.connection import Base


class TeacherAttendance(Base):

    __tablename__ = "teacher_attendance"

    id = Column(
        Integer,
        primary_key=True,
        index=True
    )

    teacher_id = Column(
        Integer,
        ForeignKey("teachers.id", ondelete="RESTRICT"),
        nullable=False,
        index=True
    )

    attendance_date = Column(
        Date,
        nullable=False,
        index=True
    )

    login_time = Column(
        Time,
        nullable=True
    )

    status = Column(
        String(20),
        nullable=False
    )

    remarks = Column(
        String(255),
        nullable=True
    )

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False
    )

    updated_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False
    )

    teacher = relationship(
        "Teacher",
        back_populates="attendance_records"
    )

    __table_args__ = (
        UniqueConstraint(
            "teacher_id",
            "attendance_date",
            name="unique_teacher_daily_attendance"
        ),
    )