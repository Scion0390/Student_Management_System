from pydantic import BaseModel, ConfigDict, Field
from typing import Optional, Literal
from datetime import date
from decimal import Decimal


# Data received when creating a fee record
class FeeCreate(BaseModel):
    student_id: int

    total_amount: Decimal = Field(ge=0)

    paid_amount: Decimal = Field(
        default=Decimal("0"),
        ge=0
    )

    due_date: Optional[date] = None

    payment_date: Optional[date] = None

    description: Optional[str] = None


# Data received when updating a fee record
class FeeUpdate(BaseModel):
    total_amount: Optional[Decimal] = Field(default=None, ge=0)

    paid_amount: Optional[Decimal] = Field(default=None, ge=0)

    due_date: Optional[date] = None

    payment_date: Optional[date] = None

    description: Optional[str] = None


# Data returned by the backend
class FeeResponse(BaseModel):
    id: int
    student_id: int
    total_amount: Decimal
    paid_amount: Decimal
    remaining_amount: Decimal
    due_date: Optional[date] = None
    payment_date: Optional[date] = None
    status: Literal["Pending", "Partial", "Paid", "Overdue"]
    description: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)