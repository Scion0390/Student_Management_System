import uuid

from sqlalchemy import (
    Column,
    Integer,
    String,
    Text,
    DateTime,
    ForeignKey,
)
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func

from app.database.connection import Base


class StudentDocument(Base):

    __tablename__ = "student_documents"

    # =====================================
    # PRIMARY KEY
    # =====================================

    id = Column(
        Integer,
        primary_key=True,
        index=True
    )

    # =====================================
    # UNIQUE DOCUMENT UUID
    # =====================================

    uuid = Column(
        String(36),
        unique=True,
        index=True,
        default=lambda: str(uuid.uuid4()),
        nullable=False
    )

    # =====================================
    # STUDENT REFERENCE
    # =====================================

    student_id = Column(
        Integer,
        ForeignKey(
            "students.id",
            ondelete="CASCADE"
        ),
        nullable=False,
        index=True
    )

    # =====================================
    # UPLOADER REFERENCE
    # =====================================

    uploaded_by = Column(
        String(36),
        ForeignKey(
            "users.id",
            ondelete="SET NULL"
        ),
        nullable=True,
        index=True
    )

    # =====================================
    # DOCUMENT INFORMATION
    # =====================================

    document_title = Column(
        String(100),
        nullable=False
    )

    document_type = Column(
        String(100),
        nullable=False,
        index=True
    )

    description = Column(
        Text,
        nullable=True
    )

    # =====================================
    # FILE INFORMATION
    # =====================================

    original_filename = Column(
        String(255),
        nullable=False
    )

    file_path = Column(
        String(500),
        nullable=False
    )

    file_size = Column(
        Integer,
        nullable=True
    )

    # =====================================
    # UPLOAD TIMESTAMP
    # =====================================

    upload_date = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
        index=True
    )

    # =====================================
    # RELATIONSHIPS
    # =====================================

    student = relationship(
        "Student"
    )

    uploader = relationship(
        "User"
    )