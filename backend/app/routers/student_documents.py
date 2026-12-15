import logging
from pathlib import Path
from urllib.parse import quote
from starlette.concurrency import run_in_threadpool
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
from fastapi.responses import Response
from sqlalchemy.exc import IntegrityError
from sqlalchemy import or_
from sqlalchemy.orm import Session, joinedload

from app.database.connection import get_db
from app.models.student import Student
from app.models.student_document import StudentDocument
from app.models.user import User
from app.utils.dependencies import require_roles
from app.utils.activity_logger import log_activity
from app.utils.storage import DOCUMENTS_BUCKET, upload_file, download_file, delete_file


router = APIRouter(
    prefix="/student-documents",
    tags=["Student Documents"],
)

logger = logging.getLogger(__name__)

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

MEDIA_TYPES = {
    ".pdf": "application/pdf", ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg", ".png": "image/png",
    ".webp": "image/webp",
    ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
}


def get_document_key(file_path: str) -> str:
    prefix = "/uploads/student_documents/"
    if not isinstance(file_path, str) or not file_path.startswith(prefix):
        raise HTTPException(400, "Invalid document file path.")
    key = file_path[len(prefix):]
    if not key or key in {".", ".."} or "/" in key or chr(92) in key:
        raise HTTPException(400, "Invalid document file path.")
    return key


def cleanup_document(key: str) -> bool:
    try:
        delete_file(DOCUMENTS_BUCKET, key)
        return True
    except Exception:
        logger.warning("Document storage cleanup failed")
        return False


async def save_uploaded_file(file: UploadFile):
    try:
        original_filename = clean_original_filename(file.filename)
        extension = Path(original_filename).suffix.lower()
        if extension not in ALLOWED_EXTENSIONS:
            raise HTTPException(400, "Allowed files: PDF, JPG, JPEG, PNG, WEBP and DOCX.")
        file_data = await file.read(MAX_FILE_SIZE + 1)
        if not file_data:
            raise HTTPException(400, "The selected file is empty.")
        if len(file_data) > MAX_FILE_SIZE:
            raise HTTPException(400, "File size must not exceed 10 MB.")
        key = f"{uuid4()}{extension}"
        try:
            await run_in_threadpool(upload_file, DOCUMENTS_BUCKET, key, file_data, MEDIA_TYPES[extension])
        except Exception:
            logger.warning("Document upload failed")
            raise HTTPException(502, "Unable to upload document to storage.")
        return {
            "original_filename": original_filename,
            "file_path": f"/uploads/student_documents/{key}",
            "file_size": len(file_data),
            "key": key,
        }
    finally:
        await file.close()


def read_document(key: str) -> bytes:
    try:
        return download_file(DOCUMENTS_BUCKET, key)
    except Exception:
        logger.warning("Document storage read failed")
        raise HTTPException(502, "Document unavailable in storage.")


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

    commit_started = False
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

        commit_started = True
        db.commit()
        db.refresh(document)

        return format_document(document)

    except Exception:
        db.rollback()

        if not commit_started:
            cleanup_document(saved_file["key"])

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

    key = get_document_key(document.file_path)
    extension = Path(key).suffix.lower()
    media_type = MEDIA_TYPES.get(extension)
    if not media_type or extension == ".docx":
        raise HTTPException(415, "This file cannot be previewed. Please download it.")
    return Response(
        content=read_document(key), media_type=media_type,
        headers={"Content-Disposition": "inline", "Cache-Control": "private, no-store",
                 "X-Content-Type-Options": "nosniff"},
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

    key = get_document_key(document.file_path)
    filename = quote(document.original_filename, safe="")
    return Response(
        content=read_document(key), media_type="application/octet-stream",
        headers={"Content-Disposition": f"attachment; filename*=UTF-8''{filename}",
                 "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"},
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
    ).with_for_update().first()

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

    old_key = get_document_key(document.file_path)
    saved_file = await save_uploaded_file(file)
    commit_started = False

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

        commit_started = True
        db.commit()
        db.refresh(document)

        if old_key != saved_file["key"]:
            cleanup_document(old_key)

        return format_document(document)

    except Exception:
        db.rollback()

        if not commit_started:
            cleanup_document(saved_file["key"])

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
    ).with_for_update().first()

    if not document:
        raise HTTPException(
            status_code=404,
            detail="Document not found."
        )

    old_key = get_document_key(document.file_path)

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
    if not cleanup_document(old_key):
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