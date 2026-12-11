from sqlalchemy import (
    Column,
    Integer,
    String,
    Boolean,
    DateTime,
    ForeignKey,
    Numeric,
    CheckConstraint,
    UniqueConstraint
)

from sqlalchemy.orm import relationship
from sqlalchemy.sql import func

from app.database.connection import Base


class ExamResult(Base):

    __tablename__ = "exam_results"

    __table_args__ = (

        UniqueConstraint(
            "exam_id",
            "student_id",
            name="unique_student_exam_result"
        ),

        CheckConstraint(
            "marks_obtained >= 0",
            name="check_result_marks_non_negative"
        ),

        CheckConstraint(
            "percentage BETWEEN 0 AND 100",
            name="check_result_percentage"
        ),

    )

    id = Column(
        Integer,
        primary_key=True
    )

    exam_id = Column(
        Integer,
        ForeignKey("examinations.id", ondelete="CASCADE"),
        nullable=False,
        index=True
    )

    student_id = Column(
        Integer,
        ForeignKey("students.id", ondelete="CASCADE"),
        nullable=False,
        index=True
    )

    marks_obtained = Column(
        Numeric(6, 2),
        nullable=False
    )

    percentage = Column(
        Numeric(5, 2),
        nullable=False
    )

    grade = Column(
        String(5),
        nullable=False
    )

    status = Column(
        String(10),
        nullable=False
    )

    remarks = Column(
        String(255),
        nullable=True
    )

    # Results remain hidden until admin publishes them

    is_published = Column(
        Boolean,
        default=False,
        nullable=False
    )

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False
    )

    updated_at = Column(
        DateTime(timezone=True),
        onupdate=func.now(),
        nullable=True
    )

    # Relationships

    examination = relationship("Examination")

    student = relationship("Student")