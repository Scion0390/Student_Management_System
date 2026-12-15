from sqlalchemy import (
    Column,
    Integer,
    Numeric,
    String,
    Date,
    DateTime,
    ForeignKey,
    CheckConstraint,
    UniqueConstraint
)
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func

from app.database.connection import Base


class FeePayment(Base):

    __tablename__ = "fee_payments"

    __table_args__ = (
        CheckConstraint(
            "amount > 0",
            name="check_payment_amount"
        ),
        CheckConstraint(
            "payment_mode IN ('Cash', 'UPI', 'Bank Transfer', 'Card', 'Cheque')",
            name="check_payment_mode"
        ),
        UniqueConstraint(
            "idempotency_key",
            name="unique_payment_idempotency_key"
        ),
    )

    id = Column(
        Integer,
        primary_key=True,
        index=True
    )

    fee_id = Column(
        Integer,
        ForeignKey("fees.id", ondelete="RESTRICT"),
        nullable=False,
        index=True
    )

    installment_id = Column(
        Integer,
        ForeignKey("fee_installments.id", ondelete="RESTRICT"),
        nullable=True,
        index=True
    )

    amount = Column(
        Numeric(10, 2),
        nullable=False
    )

    payment_mode = Column(
        String(30),
        nullable=False
    )

    transaction_reference = Column(
        String(150),
        nullable=True
    )

    # Prevent duplicate payment requests
    idempotency_key = Column(
        String(36),
        nullable=True
    )

    payment_date = Column(
        Date,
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

    fee = relationship(
        "Fee",
        back_populates="payments"
    )

    installment = relationship(
        "FeeInstallment",
        back_populates="payments"
    )