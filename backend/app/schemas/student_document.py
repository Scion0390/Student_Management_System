from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field


# ==========================================
# PREDEFINED DOCUMENT TITLES
# ==========================================

DocumentTitle = Literal[
    "Aadhaar Card",
    "Passport",
    "Voter ID Card",
    "Driving Licence",
    "Birth Certificate",
    "10th Marksheet",
    "12th Marksheet",
    "Graduation Marksheet",
    "Transfer Certificate",
    "Character Certificate",
    "Migration Certificate",
    "Domicile Certificate",
    "Caste Certificate",
    "Income Certificate",
    "Passport Size Photograph",
    "Other Certificate"
]


# ==========================================
# PREDEFINED DOCUMENT TYPES
# ==========================================

DocumentType = Literal[
    "Identity Proof",
    "Address Proof",
    "Academic Document",
    "Personal Document",
    "Certificate",
    "Photograph"
]


# ==========================================
# DOCUMENT CREATE
# ==========================================

class StudentDocumentCreate(BaseModel):

    student_id: int = Field(gt=0)

    document_title: DocumentTitle

    document_type: DocumentType

    description: Optional[str] = None


# ==========================================
# DOCUMENT UPDATE
# ==========================================

class StudentDocumentUpdate(BaseModel):

    student_id: int = Field(gt=0)

    document_title: DocumentTitle

    document_type: DocumentType

    description: Optional[str] = None


# ==========================================
# DOCUMENT RESPONSE
# ==========================================

class StudentDocumentResponse(BaseModel):

    id: int

    uuid: str

    student_id: int

    uploaded_by: Optional[str] = None

    document_title: str

    document_type: str

    description: Optional[str] = None

    original_filename: str

    file_path: str

    file_size: Optional[int] = None

    upload_date: datetime

    model_config = ConfigDict(from_attributes=True)
