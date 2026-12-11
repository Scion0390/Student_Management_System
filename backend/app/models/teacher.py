from sqlalchemy import (
    Column,
    Integer,
    String,
    Boolean,
    DateTime,
    ForeignKey,
    Table
)

from sqlalchemy.orm import relationship
from sqlalchemy.sql import func

from app.database.connection import Base


# ==========================================
# TEACHER-SUBJECT ASSOCIATION TABLE
# ==========================================

teacher_subjects = Table(
    "teacher_subjects",
    Base.metadata,

    Column(
        "teacher_id",
        Integer,
        ForeignKey("teachers.id", ondelete="CASCADE"),
        primary_key=True
    ),

    Column(
        "subject_id",
        Integer,
        ForeignKey("subjects.id", ondelete="CASCADE"),
        primary_key=True
    )
)


# ==========================================
# TEACHER MODEL
# ==========================================

class Teacher(Base):

    __tablename__ = "teachers"

    id = Column(
        Integer,
        primary_key=True,
        index=True
    )

    user_id = Column(
        String(36),
        ForeignKey("users.id", ondelete="CASCADE"),
        unique=True,
        nullable=False
    )

    employee_id = Column(
        String(50),
        unique=True,
        nullable=False
    )

    phone = Column(
        String(20),
        nullable=False
    )

    qualification = Column(
        String(150),
        nullable=False
    )

    # Teacher profile picture
    profile_image = Column(
        String(255),
        nullable=True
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

    # ==========================================
    # RELATIONSHIPS
    # ==========================================

    user = relationship(
        "User"
    )

    subjects = relationship(
        "Subject",
        secondary=teacher_subjects,
        back_populates="teachers"
    )

    attendance_records = relationship(
        "TeacherAttendance",
        back_populates="teacher"
    )