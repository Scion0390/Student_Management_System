from sqlalchemy import (
    Column,
    Integer,
    String,
    Numeric,
    Date,
    DateTime,
    ForeignKey,
    CheckConstraint
)
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func

from app.database.connection import Base


class Fee(Base):

    __tablename__ = "fees"

    __table_args__ = (
        CheckConstraint(
            "total_amount >= 0",
            name="check_total_fee_non_negative"
        ),
        CheckConstraint(
            "paid_amount >= 0 AND paid_amount <= total_amount",
            name="check_paid_fee_amount"
        ),
        CheckConstraint(
            "status IN ('Pending', 'Partial', 'Paid', 'Overdue')",
            name="check_fee_status"
        ),
    )

    id = Column(Integer, primary_key=True, index=True)

    student_id = Column(
        Integer,
        ForeignKey("students.id", ondelete="RESTRICT"),
        nullable=False,
        index=True
    )

    total_amount = Column(Numeric(10, 2), nullable=False)
    paid_amount = Column(Numeric(10, 2), nullable=False, default=0)
    due_date = Column(Date, nullable=True)
    payment_date = Column(Date, nullable=True)
    status = Column(String(20), nullable=False, default="Pending")
    description = Column(String(255), nullable=True)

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

    student = relationship("Student")

    installments = relationship(
        "FeeInstallment",
        back_populates="fee",
        cascade="all, delete-orphan"
    )

    payments = relationship(
        "FeePayment",
        back_populates="fee"
    )

    @property
    def remaining_amount(self):
        return self.total_amount - self.paid_amount