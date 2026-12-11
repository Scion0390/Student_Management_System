from pathlib import Path
from uuid import uuid4
from typing import Optional

from fastapi import (
    APIRouter,
    Depends,
    File,
    Form,
    HTTPException,
    Query,
    UploadFile,
    status,
)
from fastapi.responses import FileResponse
from sqlalchemy import or_
from sqlalchemy.orm import Session, joinedload

from app.database.connection import get_db
from app.models.student import Student
from app.models.student_document import StudentDocument
from app.models.user import User
from app.utils.dependencies import require_roles
from app.utils.activity_logger import log_activity


router = APIRouter(
    prefix="/student-documents",
    tags=["Student Documents"],
)

APP_DIR = Path(__file__).resolve().parents[1]
UPLOAD_DIR = APP_DIR / "uploads" / "student_documents"
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

MAX_FILE_SIZE = 10 * 1024 * 1024  # 10 MB

ALLOWED_EXTENSIONS = {
    ".pdf",
    ".jpg",
    ".jpeg",
    ".png",
    ".webp",
    ".docx",
}

DOCUMENT_TITLES = [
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
    "Other Certificate",
]

DOCUMENT_TYPES = [
    "Identity Proof",
    "Address Proof",
    "Academic Document",
    "Personal Document",
    "Certificate",
    "Photograph",
]


# ==========================================
# VALIDATE DOCUMENT CHOICES
# ==========================================

def validate_document_choices(
    document_title: str,
    document_type: str
):

    if document_title not in DOCUMENT_TITLES:
        raise HTTPException(
            status_code=422,
            detail="Select a valid document title."
        )

    if document_type not in DOCUMENT_TYPES:
        raise HTTPException(
            status_code=422,
            detail="Select a valid document type."
        )


# ==========================================
# CLEAN ORIGINAL FILENAME
# ==========================================

def clean_original_filename(filename: Optional[str]) -> str:

    if not filename:
        raise HTTPException(
            status_code=400,
            detail="Please select a file."
        )

    return Path(filename.replace("\\", "/")).name


# ==========================================
# SAVE UPLOADED FILE
# ==========================================

async def save_uploaded_file(file: UploadFile):

    original_filename = clean_original_filename(file.filename)
    extension = Path(original_filename).suffix.lower()

    if extension not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail="Allowed files: PDF, JPG, JPEG, PNG, WEBP and DOCX."
        )

    file_data = await file.read()

    if not file_data:
        raise HTTPException(
            status_code=400,
            detail="The selected file is empty."
        )

    if len(file_data) > MAX_FILE_SIZE:
        raise HTTPException(
            status_code=400,
            detail="File size must not exceed 10 MB."
        )

    stored_filename = f"{uuid4()}{extension}"

    destination = UPLOAD_DIR / stored_filename

    destination.write_bytes(file_data)

    return {
        "original_filename": original_filename,
        "file_path": f"/uploads/student_documents/{stored_filename}",
        "file_size": len(file_data),
        "absolute_path": destination,
    }


# ==========================================
# GET SAFE FILE PATH
# ==========================================

def get_safe_file_path(file_path: str) -> Path:

    filename = Path(
        file_path.replace("\\", "/")
    ).name

    if not filename:
        raise HTTPException(
            status_code=404,
            detail="Document file was not found."
        )

    upload_root = UPLOAD_DIR.resolve()
    safe_path = (upload_root / filename).resolve()

    # Ensure the resolved path stays inside UPLOAD_DIR.
    if not safe_path.is_relative_to(upload_root):
        raise HTTPException(
            status_code=400,
            detail="Invalid document file path."
        )

    return safe_path


# ==========================================
# FORMAT DOCUMENT RESPONSE
# ==========================================

def format_document(document: StudentDocument):

    student = document.student

    course = (
        getattr(student, "course", None)
        if student
        else None
    )

    return {
        "id": document.id,
        "uuid": document.uuid,
        "student_id": document.student_id,
        "student_name": student.name if student else None,
        "course_id": student.course_id if student else None,
        "course_name": course.name if course else None,
        "uploaded_by": document.uploaded_by,
        "document_title": document.document_title,
        "document_type": document.document_type,
        "description": document.description,
        "original_filename": document.original_filename,
        "file_path": document.file_path,
        "file_size": document.file_size,
        "upload_date": document.upload_date,
    }


# ==========================================
# GET DOCUMENT OPTIONS
# ==========================================

@router.get("/options")
def get_document_options(
    current_user: User = Depends(require_roles("admin")),
):

    return {
        "document_titles": DOCUMENT_TITLES,
        "document_types": DOCUMENT_TYPES,
        "allowed_extensions": sorted(ALLOWED_EXTENSIONS),
        "max_file_size_mb": 10,
    }


# ==========================================
# UPLOAD STUDENT DOCUMENT
# ==========================================

@router.post("/", status_code=status.HTTP_201_CREATED)
async def upload_student_document(
    student_id: int = Form(...),
    document_title: str = Form(...),
    document_type: str = Form(...),
    description: Optional[str] = Form(None),
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin")),
):

    validate_document_choices(
        document_title,
        document_type
    )

    student = (
        db.query(Student)
        .filter(
            Student.id == student_id,
            Student.is_active.is_(True)
        )
        .first()
    )

    if not student:
        raise HTTPException(
            status_code=404,
            detail="Active student not found."
        )

    saved_file = await save_uploaded_file(file)

    document = StudentDocument(
        student_id=student_id,
        uploaded_by=current_user.id,
        document_title=document_title,
        document_type=document_type,
        description=description.strip() if description else None,
        original_filename=saved_file["original_filename"],
        file_path=saved_file["file_path"],
        file_size=saved_file["file_size"],
    )

    try:
        db.add(document)
        db.flush()

        log_activity(
            db=db,
            action="CREATE",
            description=(
                f"Uploaded {document_title} "
                f"for student {student.name}."
            ),
            user_id=current_user.id,
            entity_type="student_document",
            entity_id=document.id,
        )

        db.commit()
        db.refresh(document)

        return format_document(document)

    except Exception:
        db.rollback()

        saved_file["absolute_path"].unlink(
            missing_ok=True
        )

        raise


# ==========================================
# LIST STUDENT DOCUMENTS
# ==========================================

@router.get("/")
def list_student_documents(
    search: Optional[str] = Query(None),
    student_id: Optional[int] = Query(None, gt=0),
    course_id: Optional[int] = Query(None, gt=0),
    document_title: Optional[str] = Query(None),
    document_type: Optional[str] = Query(None),
    sort_by: str = Query(
        "newest",
        pattern="^(newest|oldest|title_asc|title_desc|student_asc|student_desc)$",
    ),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin")),
):

    query = (
        db.query(StudentDocument)
        .join(
            Student,
            StudentDocument.student_id == Student.id
        )
        .options(
            joinedload(
                StudentDocument.student
            ).joinedload(Student.course)
        )
        .filter(
            Student.is_active.is_(True)
        )
    )

    if student_id:
        query = query.filter(
            StudentDocument.student_id == student_id
        )

    if course_id:
        query = query.filter(
            Student.course_id == course_id
        )

    if document_title:
        query = query.filter(
            StudentDocument.document_title == document_title
        )

    if document_type:
        query = query.filter(
            StudentDocument.document_type == document_type
        )

    if search and search.strip():

        value = f"%{search.strip()}%"

        query = query.filter(
            or_(
                Student.name.ilike(value),
                StudentDocument.document_title.ilike(value),
                StudentDocument.document_type.ilike(value),
                StudentDocument.original_filename.ilike(value),
                StudentDocument.description.ilike(value),
            )
        )

    sort_columns = {
        "newest": StudentDocument.upload_date.desc(),
        "oldest": StudentDocument.upload_date.asc(),
        "title_asc": StudentDocument.document_title.asc(),
        "title_desc": StudentDocument.document_title.desc(),
        "student_asc": Student.name.asc(),
        "student_desc": Student.name.desc(),
    }

    documents = query.order_by(
        sort_columns[sort_by],
        StudentDocument.id.desc(),
    ).all()

    return [
        format_document(document)
        for document in documents
    ]


# ==========================================
# GET SINGLE STUDENT DOCUMENT
# ==========================================

@router.get("/{document_id}")
def get_student_document(
    document_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin")),
):

    document = (
        db.query(StudentDocument)
        .options(
            joinedload(
                StudentDocument.student
            ).joinedload(Student.course)
        )
        .filter(
            StudentDocument.id == document_id
        )
        .first()
    )

    if not document:
        raise HTTPException(
            status_code=404,
            detail="Document not found."
        )

    return format_document(document)


# ==========================================
# VIEW STUDENT DOCUMENT
# ==========================================

@router.get("/{document_id}/view")
def view_student_document(
    document_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin")),
):

    document = db.query(StudentDocument).filter(
        StudentDocument.id == document_id
    ).first()

    if not document:
        raise HTTPException(
            status_code=404,
            detail="Document not found."
        )

    file_path = get_safe_file_path(
        document.file_path
    )

    if not file_path.is_file():
        raise HTTPException(
            status_code=404,
            detail="Document file is missing."
        )

    media_types = {
        ".pdf": "application/pdf",
        ".jpg": "image/jpeg",
        ".jpeg": "image/jpeg",
        ".png": "image/png",
        ".webp": "image/webp",
    }

    media_type = media_types.get(
        file_path.suffix.lower()
    )

    if not media_type:
        raise HTTPException(
            status_code=415,
            detail="This file cannot be previewed. Please download it."
        )

    return FileResponse(
        path=str(file_path),
        media_type=media_type,
        headers={
            "Content-Disposition": "inline"
        },
    )


# ==========================================
# DOWNLOAD STUDENT DOCUMENT
# ==========================================

@router.get("/{document_id}/download")
def download_student_document(
    document_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin")),
):

    document = db.query(StudentDocument).filter(
        StudentDocument.id == document_id
    ).first()

    if not document:
        raise HTTPException(
            status_code=404,
            detail="Document not found."
        )

    file_path = get_safe_file_path(
        document.file_path
    )

    if not file_path.is_file():
        raise HTTPException(
            status_code=404,
            detail="Document file is missing."
        )

    return FileResponse(
        path=str(file_path),
        filename=document.original_filename,
        media_type="application/octet-stream",
    )


# ==========================================
# UPDATE STUDENT DOCUMENT
# ==========================================

@router.put("/{document_id}")
async def update_student_document(
    document_id: int,
    student_id: int = Form(...),
    document_title: str = Form(...),
    document_type: str = Form(...),
    description: Optional[str] = Form(None),
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin")),
):

    document = db.query(StudentDocument).filter(
        StudentDocument.id == document_id
    ).first()

    if not document:
        raise HTTPException(
            status_code=404,
            detail="Document not found."
        )

    validate_document_choices(
        document_title,
        document_type
    )

    student = (
        db.query(Student)
        .filter(
            Student.id == student_id,
            Student.is_active.is_(True)
        )
        .first()
    )

    if not student:
        raise HTTPException(
            status_code=404,
            detail="Active student not found."
        )

    saved_file = await save_uploaded_file(file)

    old_file_path = get_safe_file_path(
        document.file_path
    )

    try:
        document.student_id = student_id
        document.document_title = document_title
        document.document_type = document_type
        document.description = (
            description.strip()
            if description
            else None
        )
        document.original_filename = saved_file["original_filename"]
        document.file_path = saved_file["file_path"]
        document.file_size = saved_file["file_size"]

        log_activity(
            db=db,
            action="UPDATE",
            description=(
                f"Updated {document_title} "
                f"for student {student.name}."
            ),
            user_id=current_user.id,
            entity_type="student_document",
            entity_id=document.id,
        )

        db.commit()
        db.refresh(document)

        if old_file_path != saved_file["absolute_path"]:
            old_file_path.unlink(missing_ok=True)

        return format_document(document)

    except Exception:
        db.rollback()

        saved_file["absolute_path"].unlink(
            missing_ok=True
        )

        raise


# ==========================================
# PERMANENTLY DELETE STUDENT DOCUMENT
# ==========================================

@router.delete("/{document_id}")
def delete_student_document(
    document_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin")),
):

    document = db.query(StudentDocument).filter(
        StudentDocument.id == document_id
    ).first()

    if not document:
        raise HTTPException(
            status_code=404,
            detail="Document not found."
        )

    old_file_path = get_safe_file_path(
        document.file_path
    )

    document_title = document.document_title

    student_name = (
        document.student.name
        if document.student
        else "Unknown"
    )

    try:
        # Add the activity log in the same transaction.
        log_activity(
            db=db,
            action="DELETE",
            description=(
                f"Deleted {document_title} "
                f"for student {student_name}."
            ),
            user_id=current_user.id,
            entity_type="student_document",
            entity_id=document_id,
        )

        # Permanently delete the database record.
        db.delete(document)

        db.commit()

    except IntegrityError:
        db.rollback()

        raise HTTPException(
            status_code=400,
            detail=(
                "Unable to delete this document because "
                "it has linked database records."
            )
        )

    except Exception:
        db.rollback()

        raise HTTPException(
            status_code=500,
            detail="Unable to permanently delete student document."
        )

    # Delete the physical file only after the database commit succeeds.
    try:
        old_file_path.unlink(missing_ok=True)

    except OSError:
        # The database record is already deleted.
        # Return a warning so the remaining file can be cleaned up.
        return {
            "message": (
                "Document record permanently deleted, "
                "but the physical file could not be removed."
            ),
            "deleted_document": document_title,
            "file_cleanup_required": True
        }

    return {
        "message": "Student document permanently deleted successfully.",
        "deleted_document": document_title,
        "file_cleanup_required": False
    }