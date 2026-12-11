from sqlalchemy import (
    Column,
    Integer,
    String,
    Text,
    Boolean,
    DateTime,
    ForeignKey,
    Table
)
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func

from app.database.connection import Base


# ==========================================
# SUBJECT-COURSE ASSOCIATION TABLE
# ==========================================

subject_courses = Table(
    "subject_courses",
    Base.metadata,

    Column(
        "subject_id",
        Integer,
        ForeignKey("subjects.id", ondelete="CASCADE"),
        primary_key=True
    ),

    Column(
        "course_id",
        Integer,
        ForeignKey("courses.id", ondelete="CASCADE"),
        primary_key=True
    )
)


# ==========================================
# SUBJECT MODEL
# ==========================================

class Subject(Base):

    __tablename__ = "subjects"

    id = Column(
        Integer,
        primary_key=True,
        index=True
    )

    name = Column(
        String(150),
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

    # Multiple courses
    courses = relationship(
        "Course",
        secondary=subject_courses,
        back_populates="subjects"
    )

    # Teachers assigned to this subject
    teachers = relationship(
        "Teacher",
        secondary="teacher_subjects",
        back_populates="subjects"
    )

    # Students who selected this subject
    students = relationship(
        "Student",
        secondary="student_subjects",
        back_populates="subjects"
    )

    # IDs returned by the API
    @property
    def course_ids(self):
        return [course.id for course in self.courses]

    # Backward compatibility for older code that reads course_id
    @property
    def course_id(self):
        return self.courses[0].id if self.courses else None