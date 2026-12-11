from sqlalchemy import (
    Column,
    Integer,
    Numeric,
    Date,
    DateTime,
    String,
    ForeignKey,
    CheckConstraint,
    UniqueConstraint
)
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func

from app.database.connection import Base


class FeeInstallment(Base):

    __tablename__ = "fee_installments"

    __table_args__ = (
        CheckConstraint(
            "amount >= 0",
            name="check_installment_amount"
        ),
        CheckConstraint(
            "paid_amount >= 0 AND paid_amount <= amount",
            name="check_installment_paid_amount"
        ),
        CheckConstraint(
            "status IN ('Pending', 'Partial', 'Paid', 'Overdue')",
            name="check_installment_status"
        ),
        UniqueConstraint(
            "fee_id",
            "semester_number",
            name="unique_fee_semester"
        ),
    )

    id = Column(Integer, primary_key=True, index=True)

    fee_id = Column(
        Integer,
        ForeignKey("fees.id", ondelete="CASCADE"),
        nullable=False,
        index=True
    )

    semester_number = Column(Integer, nullable=False)
    amount = Column(Numeric(10, 2), nullable=False)
    paid_amount = Column(Numeric(10, 2), nullable=False, default=0)
    due_date = Column(Date, nullable=True)
    status = Column(String(20), nullable=False, default="Pending")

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

    fee = relationship(
        "Fee",
        back_populates="installments"
    )

    payments = relationship(
        "FeePayment",
        back_populates="installment"
    )

    @property
    def remaining_amount(self):
        return self.amount - self.paid_amount