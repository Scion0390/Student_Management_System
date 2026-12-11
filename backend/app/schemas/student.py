from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    EmailStr,
    model_validator
)

from typing import Optional, Literal
from decimal import Decimal


PaymentMode = Literal[
    "Cash",
    "UPI",
    "Bank Transfer",
    "Card",
    "Cheque"
]

PaymentPlan = Literal[
    "Full Payment",
    "Installments"
]


# ==========================================
# CREATE STUDENT
# ==========================================

class StudentCreate(BaseModel):

    name: str = Field(min_length=2, max_length=100)

    father_name: str = Field(min_length=2, max_length=100)

    mother_name: str = Field(min_length=2, max_length=100)

    age: int = Field(ge=17, le=59)

    email: EmailStr

    phone: str = Field(min_length=10, max_length=20)

    address: str = Field(min_length=2, max_length=255)

    course_id: int = Field(gt=0)

    subject_ids: list[int] = Field(default_factory=list)

    admission_amount: Decimal = Field(
        gt=0,
        max_digits=10,
        decimal_places=2
    )

    payment_mode: PaymentMode

    transaction_reference: Optional[str] = Field(
        default=None,
        max_length=150
    )

    payment_plan: PaymentPlan

    @model_validator(mode="after")
    def validate_transaction_reference(self):

        if self.transaction_reference is not None:
            self.transaction_reference = self.transaction_reference.strip()

        if self.payment_mode != "Cash":
            if not self.transaction_reference:
                raise ValueError(
                    "Transaction reference is required for non-cash payments"
                )

        return self


# ==========================================
# UPDATE STUDENT
# ==========================================

class StudentUpdate(BaseModel):

    name: Optional[str] = Field(
        default=None,
        min_length=2,
        max_length=100
    )

    father_name: Optional[str] = Field(
        default=None,
        min_length=2,
        max_length=100
    )

    mother_name: Optional[str] = Field(
        default=None,
        min_length=2,
        max_length=100
    )

    age: Optional[int] = Field(
        default=None,
        ge=17,
        le=59
    )

    email: Optional[EmailStr] = None

    phone: Optional[str] = Field(
        default=None,
        min_length=10,
        max_length=20
    )

    address: Optional[str] = Field(
        default=None,
        min_length=2,
        max_length=255
    )

    course_id: Optional[int] = Field(
        default=None,
        gt=0
    )

    subject_ids: Optional[list[int]] = None

    admission_amount: Optional[Decimal] = Field(
        default=None,
        ge=0,
        max_digits=10,
        decimal_places=2
    )


# ==========================================
# STUDENT RESPONSE
# ==========================================

class StudentResponse(BaseModel):

    id: int

    uuid: str

    name: str

    father_name: str

    mother_name: str

    age: int

    email: str

    phone: str

    address: str

    course_id: int

    subject_ids: list[int] = Field(default_factory=list)

    admission_amount: Decimal

    profile_image: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)
