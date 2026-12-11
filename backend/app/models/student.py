import uuid

from sqlalchemy import (
    Column,
    Integer,
    String,
    DateTime,
    ForeignKey,
    Table,
    Numeric,
    Boolean
)

from sqlalchemy.orm import relationship
from sqlalchemy.sql import func

from app.database.connection import Base


# ==========================================
# STUDENT-SUBJECT ASSOCIATION TABLE
# ==========================================

student_subjects = Table(
    "student_subjects",
    Base.metadata,

    Column(
        "student_id",
        Integer,
        ForeignKey("students.id", ondelete="CASCADE"),
        primary_key=True
    ),

    Column(
        "subject_id",
        Integer,
        ForeignKey("subjects.id", ondelete="RESTRICT"),
        primary_key=True
    )
)


# ==========================================
# STUDENT MODEL
# ==========================================

class Student(Base):

    __tablename__ = "students"

    # ======================================
    # PRIMARY KEY
    # ======================================

    id = Column(
        Integer,
        primary_key=True,
        index=True
    )

    # ======================================
    # UNIQUE UUID
    # ======================================

    uuid = Column(
        String(36),
        unique=True,
        index=True,
        default=lambda: str(uuid.uuid4()),
        nullable=False
    )

    # ======================================
    # PERSONAL INFORMATION
    # ======================================

    name = Column(
        String(100),
        nullable=False
    )

    father_name = Column(
        String(100),
        nullable=False
    )

    mother_name = Column(
        String(100),
        nullable=False
    )

    age = Column(
        Integer,
        nullable=False
    )

    email = Column(
        String(150),
        nullable=False
    )

    phone = Column(
        String(20),
        nullable=False
    )

    address = Column(
        String(255),
        nullable=False
    )

    # ======================================
    # COURSE RELATIONSHIP
    # ======================================

    course_id = Column(
        Integer,
        ForeignKey("courses.id", ondelete="RESTRICT"),
        nullable=False,
        index=True
    )

    course = relationship(
        "Course",
        back_populates="students"
    )

    # ======================================
    # MULTIPLE SELECTED SUBJECTS
    # ======================================

    subjects = relationship(
        "Subject",
        secondary=student_subjects,
        back_populates="students"
    )

    # ======================================
    # ADMISSION AMOUNT
    # ======================================

    admission_amount = Column(
        Numeric(10, 2),
        nullable=False,
        default=0.00
    )

    # ======================================
    # PROFILE IMAGE
    # ======================================

    profile_image = Column(
        String(255),
        nullable=True
    )

    # ======================================
    # SOFT DELETE STATUS
    # ======================================

    is_active = Column(
        Boolean,
        default=True,
        nullable=False
    )

    # ======================================
    # CREATED DATE
    # ======================================

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False
    )

    # ======================================
    # ATTENDANCE RELATIONSHIP
    # ======================================

    attendance_records = relationship(
        "Attendance",
        back_populates="student",
        passive_deletes=True
    )

    # ======================================
    # FEE RELATIONSHIP
    # ======================================

    fees = relationship(
        "Fee",
        back_populates="student",
        passive_deletes=True
    )

    # ======================================
    # DOCUMENT RELATIONSHIP
    # ======================================

    documents = relationship(
        "StudentDocument",
        back_populates="student",
        passive_deletes=True
    )