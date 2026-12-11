from sqlalchemy import (
    Column,
    Integer,
    DateTime,
    ForeignKey,
    CheckConstraint
)
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func

from app.database.connection import Base


class CourseSeat(Base):
    __tablename__ = "course_seats"

    __table_args__ = (
        CheckConstraint(
            "total_seats >= 0",
            name="check_total_seats_non_negative"
        ),
    )

    id = Column(Integer, primary_key=True, index=True)

    course_id = Column(
        Integer,
        ForeignKey("courses.id", ondelete="CASCADE"),
        unique=True,
        nullable=False
    )

    total_seats = Column(
        Integer,
        nullable=False,
        default=0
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

    # Relationship with course
    course = relationship("Course")

    @property
    def enrolled_seats(self):
        return len(self.course.students)

    @property
    def available_seats(self):
        return max(
            0,
            self.total_seats - self.enrolled_seats
        )