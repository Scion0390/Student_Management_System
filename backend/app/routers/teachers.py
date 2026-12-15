
import logging
import uuid
from io import BytesIO
from typing import List

from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    status,
    UploadFile,
    File
)

from PIL import Image, ImageOps, UnidentifiedImageError

from sqlalchemy.orm import Session, selectinload
from sqlalchemy.exc import IntegrityError

from app.database.connection import get_db

from app.models.teacher import Teacher
from app.models.subject import Subject
from app.models.user import User
from app.models.timetable import Timetable
from app.models.teacher_attendance import TeacherAttendance
from app.models.attendance import Attendance

from app.schemas.teacher import (
    TeacherCreate,
    TeacherUpdate,
    TeacherResponse
)

from app.utils.dependencies import require_roles
from app.utils.security import get_password_hash
from app.utils.activity_logger import log_activity

from app.utils.storage import (
    TEACHERS_BUCKET,
    upload_file,
    get_signed_url,
    delete_file
)


router = APIRouter(
    prefix="/teachers",
    tags=["Teacher Management"]
)

logger = logging.getLogger(__name__)


# ==========================================
# IMAGE CONFIGURATION
# ==========================================

MAX_IMAGE_SIZE = 5 * 1024 * 1024

MAX_IMAGE_PIXELS = 16_000_000

ALLOWED_IMAGE_TYPES = {
    "image/jpeg": ("JPEG", ".jpg"),
    "image/png": ("PNG", ".png"),
    "image/webp": ("WEBP", ".webp")
}


# ==========================================
# SUPABASE IMAGE KEY
# ==========================================

def get_teacher_image_key(stored_path):

    if not isinstance(stored_path, str):
        return None

    prefix = "/uploads/teachers/"

    if not stored_path.startswith(prefix):
        return None

    filename = stored_path[len(prefix):]

    if (
        not filename
        or filename in (".", "..")
        or "/" in filename
        or "\\" in filename
    ):
        return None

    return filename


# ==========================================
# GENERATE SIGNED IMAGE URL
# ==========================================

def get_teacher_image_url(stored_path):

    filename = get_teacher_image_key(stored_path)

    if not filename:
        return None

    try:

        return get_signed_url(
            bucket=TEACHERS_BUCKET,
            file_path=filename,
            expires_in=900
        )

    except Exception:

        logger.warning(
            "Unable to generate teacher profile image URL"
        )

        return None


# ==========================================
# TEACHER RESPONSE
# ==========================================

def teacher_response(teacher):

    return {
        "id": teacher.id,

        "user_id": teacher.user_id,

        "name": teacher.user.name,

        "age": teacher.user.age,

        "email": teacher.user.email,

        "employee_id": teacher.employee_id,

        "phone": teacher.phone,

        "qualification": teacher.qualification,

        "is_active": teacher.is_active,

        "subject_ids": [
            subject.id
            for subject in teacher.subjects
        ],

        "profile_image": get_teacher_image_url(
            teacher.profile_image
        )
    }


# ==========================================
# CLEAN TEXT
# ==========================================

def clean_text(value, field, minimum=2):

    if value is None or len(value.strip()) < minimum:

        raise HTTPException(
            status_code=400,
            detail=f"Invalid {field}"
        )

    return value.strip()


# ==========================================
# VALIDATE SUBJECTS
# ==========================================

def validate_subjects(db, subject_ids):

    if not subject_ids:

        raise HTTPException(
            status_code=400,
            detail="Please assign at least one subject"
        )

    if len(set(subject_ids)) != len(subject_ids):

        raise HTTPException(
            status_code=400,
            detail="Duplicate subjects are not allowed"
        )

    subjects = (
        db.query(Subject)
        .filter(
            Subject.id.in_(subject_ids),
            Subject.is_active.is_(True)
        )
        .all()
    )

    if len(subjects) != len(subject_ids):

        raise HTTPException(
            status_code=400,
            detail=(
                "One or more selected subjects "
                "are invalid or inactive"
            )
        )

    return subjects


# ==========================================
# FIND TEACHER
# ==========================================

def find_teacher(db, teacher_id, lock=False):

    query = db.query(Teacher).filter(
        Teacher.id == teacher_id
    )

    if lock:

        query = query.with_for_update()

    teacher = query.first()

    if not teacher:

        raise HTTPException(
            status_code=404,
            detail="Teacher not found"
        )

    return teacher


# ==========================================
# DELETE IMAGE FROM SUPABASE
# ==========================================

def cleanup_image(stored_path):

    filename = get_teacher_image_key(stored_path)

    if not filename:
        return

    try:

        delete_file(
            bucket=TEACHERS_BUCKET,
            file_path=filename
        )

    except Exception:

        logger.warning(
            "Unable to clean up teacher profile image"
        )


# ==========================================
# GET AVAILABLE SUBJECTS
# ==========================================

@router.get("/subjects/available")
def get_available_subjects(
    db: Session = Depends(get_db),

    current_user: User = Depends(
        require_roles("admin")
    )
):

    subjects = (
        db.query(Subject)
        .options(
            selectinload(Subject.courses)
        )
        .filter(
            Subject.is_active.is_(True)
        )
        .order_by(
            Subject.name.asc()
        )
        .all()
    )

    return [
        {
            "id": subject.id,

            "name": subject.name,

            "code": subject.code,

            "course_ids": [
                course.id
                for course in subject.courses
            ],

            "course_names": [
                course.name
                for course in subject.courses
            ]
        }

        for subject in subjects
    ]


# ==========================================
# CREATE TEACHER
# ==========================================

@router.post(
    "/",
    response_model=TeacherResponse,
    status_code=status.HTTP_201_CREATED
)
def create_teacher(
    teacher_data: TeacherCreate,

    db: Session = Depends(get_db),

    current_user: User = Depends(
        require_roles("admin")
    )
):

    try:

        email = str(
            teacher_data.email
        ).strip().lower()

        employee_id = clean_text(
            teacher_data.employee_id,
            "employee ID"
        )

        existing_user = (
            db.query(User)
            .filter(User.email == email)
            .first()
        )

        if existing_user:

            raise HTTPException(
                status_code=400,
                detail="This email is already registered"
            )

        existing_teacher = (
            db.query(Teacher)
            .filter(
                Teacher.employee_id == employee_id
            )
            .first()
        )

        if existing_teacher:

            raise HTTPException(
                status_code=400,
                detail="Employee ID already exists"
            )

        subjects = validate_subjects(
            db,
            teacher_data.subject_ids
        )

        # ==================================
        # CREATE USER ACCOUNT
        # ==================================

        user = User(

            name=clean_text(
                teacher_data.name,
                "name"
            ),

            age=teacher_data.age,

            email=email,

            hashed_password=get_password_hash(
                teacher_data.password
            ),

            role="teacher",

            is_active=True
        )

        db.add(user)

        db.flush()

        # ==================================
        # CREATE TEACHER RECORD
        # ==================================

        teacher = Teacher(

            user_id=user.id,

            employee_id=employee_id,

            phone=clean_text(
                teacher_data.phone,
                "phone",
                10
            ),

            qualification=clean_text(
                teacher_data.qualification,
                "qualification"
            ),

            subjects=subjects,

            is_active=True
        )

        db.add(teacher)

        db.flush()

        log_activity(
            db=db,

            action="Teacher Added",

            description=(
                f"{user.name} was added successfully."
            ),

            user_id=current_user.id,

            entity_type="Teacher",

            entity_id=teacher.id
        )

        result = teacher_response(teacher)

        db.commit()

        return result

    except IntegrityError:

        db.rollback()

        raise HTTPException(
            status_code=400,
            detail=(
                "Unable to add teacher. "
                "Please check the details."
            )
        )

    except Exception:

        db.rollback()

        raise


# ==========================================
# GET ALL TEACHERS
# ==========================================

@router.get(
    "/",
    response_model=List[TeacherResponse]
)
def get_teachers(
    db: Session = Depends(get_db),

    current_user: User = Depends(
        require_roles("admin")
    )
):

    teachers = (
        db.query(Teacher)
        .options(
            selectinload(Teacher.user),
            selectinload(Teacher.subjects)
        )
        .join(
            User,
            Teacher.user_id == User.id
        )
        .order_by(
            Teacher.id.desc()
        )
        .all()
    )

    return [
        teacher_response(teacher)
        for teacher in teachers
    ]


# ==========================================
# GET MY ASSIGNMENTS
# ==========================================

@router.get("/me/assignments")
def get_my_assignments(
    db: Session = Depends(get_db),

    current_user: User = Depends(
        require_roles("teacher")
    )
):

    teacher = (
        db.query(Teacher)
        .options(
            selectinload(
                Teacher.subjects
            ).selectinload(
                Subject.courses
            )
        )
        .filter(
            Teacher.user_id == current_user.id,
            Teacher.is_active.is_(True)
        )
        .first()
    )

    if not teacher:

        raise HTTPException(
            status_code=404,
            detail="Teacher profile not found or inactive"
        )

    subjects = sorted(
        [
            subject
            for subject in teacher.subjects
            if subject.is_active
        ],

        key=lambda subject: subject.name.lower()
    )

    course_map = {
        course.id: course

        for subject in subjects

        for course in subject.courses

        if course.is_active
    }

    def course_response(course):

        return {
            "id": course.id,
            "name": course.name,
            "code": course.code
        }

    courses = [
        course_response(course)

        for course in sorted(
            course_map.values(),

            key=lambda course: course.name.lower()
        )
    ]

    subject_list = [
        {
            "id": subject.id,

            "name": subject.name,

            "code": subject.code,

            "courses": [
                course_response(course)

                for course in sorted(
                    [
                        course

                        for course in subject.courses

                        if course.is_active
                    ],

                    key=lambda course: course.name.lower()
                )
            ]
        }

        for subject in subjects
    ]

    return {
        "teacher_id": teacher.id,

        "profile_image": get_teacher_image_url(
            teacher.profile_image
        ),

        "total_subjects": len(subject_list),

        "total_courses": len(courses),

        "subjects": subject_list,

        "courses": courses
    }


# ==========================================
# VALIDATE AND PROCESS IMAGE
# ==========================================

def validate_image(data, content_type):

    if content_type not in ALLOWED_IMAGE_TYPES:

        raise HTTPException(
            status_code=400,
            detail="Only JPG, PNG and WEBP images are allowed"
        )

    if not data or len(data) > MAX_IMAGE_SIZE:

        raise HTTPException(
            status_code=400,
            detail="Select an image no larger than 5 MB"
        )

    expected_format, extension = (
        ALLOWED_IMAGE_TYPES[content_type]
    )

    try:

        with Image.open(BytesIO(data)) as image:

            if (
                image.format != expected_format

                or image.width * image.height
                > MAX_IMAGE_PIXELS

                or getattr(
                    image,
                    "is_animated",
                    False
                )
            ):

                raise HTTPException(
                    status_code=400,
                    detail=(
                        "Invalid image format, animation "
                        "or resolution "
                        "(maximum 16 megapixels)"
                    )
                )

            image.verify()

        with Image.open(BytesIO(data)) as image:

            image = ImageOps.exif_transpose(image)

            mode = (
                "RGBA"

                if expected_format != "JPEG"
                and (
                    "A" in image.getbands()
                    or "transparency" in image.info
                )

                else "RGB"
            )

            converted = image.convert(mode)

            clean = Image.new(
                mode,
                converted.size
            )

            clean.paste(converted)

            output = BytesIO()

            clean.save(
                output,
                format=expected_format
            )

            result = output.getvalue()

    except (
        UnidentifiedImageError,
        OSError,
        ValueError,
        SyntaxError,
        Image.DecompressionBombError
    ):

        raise HTTPException(
            status_code=400,
            detail="Invalid or damaged image"
        )

    if len(result) > MAX_IMAGE_SIZE:

        raise HTTPException(
            status_code=400,
            detail="Processed image exceeds 5 MB"
        )

    return result, extension


# ==========================================
# UPLOAD TEACHER PROFILE IMAGE
# SUPABASE STORAGE
# ==========================================

@router.post("/{teacher_id}/profile-image")
def upload_teacher_profile_image(
    teacher_id: int,

    file: UploadFile = File(...),

    db: Session = Depends(get_db),

    current_user: User = Depends(
        require_roles("admin")
    )
):

    stored_path = None

    old_image = None

    commit_started = False

    try:

        # ==================================
        # VALIDATE IMAGE
        # ==================================

        data, extension = validate_image(
            file.file.read(MAX_IMAGE_SIZE + 1),

            file.content_type
        )

        # ==================================
        # FIND TEACHER
        # ==================================

        teacher = find_teacher(
            db,
            teacher_id,
            lock=True
        )

        old_image = teacher.profile_image

        # ==================================
        # GENERATE UNIQUE FILE NAME
        # ==================================

        filename = f"{uuid.uuid4()}{extension}"

        stored_path = f"/uploads/teachers/{filename}"

        # ==================================
        # UPLOAD IMAGE TO SUPABASE
        # ==================================

        upload_file(
            bucket=TEACHERS_BUCKET,

            file_path=filename,

            file_data=data,

            content_type=file.content_type
        )

        # ==================================
        # UPDATE DATABASE
        # ==================================

        teacher.profile_image = stored_path

        # ==================================
        # ACTIVITY LOG
        # ==================================

        log_activity(
            db=db,

            action="Teacher Profile Image Updated",

            description=(
                f"{teacher.user.name}'s "
                "profile image was updated."
            ),

            user_id=current_user.id,

            entity_type="Teacher",

            entity_id=teacher.id
        )

        db.flush()

        commit_started = True

        db.commit()

    except HTTPException:

        db.rollback()

        if not commit_started:

            cleanup_image(stored_path)

        raise

    except Exception:

        db.rollback()

        if not commit_started:

            cleanup_image(stored_path)

        logger.warning(
            "Teacher profile image upload failed"
        )

        raise HTTPException(
            status_code=500,
            detail="Unable to upload teacher profile image"
        )

    finally:

        file.file.close()

    # ======================================
    # DELETE OLD CLOUD IMAGE
    # ======================================

    if old_image and old_image != stored_path:

        cleanup_image(old_image)

    # ======================================
    # RETURN SIGNED URL
    # ======================================

    return {
        "message": (
            "Teacher profile image uploaded successfully"
        ),

        "profile_image": get_teacher_image_url(
            stored_path
        )
    }


# ==========================================
# GET SINGLE TEACHER
# ==========================================

@router.get(
    "/{teacher_id}",
    response_model=TeacherResponse
)
def get_teacher(
    teacher_id: int,

    db: Session = Depends(get_db),

    current_user: User = Depends(
        require_roles("admin")
    )
):

    teacher = find_teacher(
        db,
        teacher_id
    )

    return teacher_response(teacher)


# ==========================================
# UPDATE TEACHER
# ==========================================

@router.put(
    "/{teacher_id}",
    response_model=TeacherResponse
)
def update_teacher(
    teacher_id: int,

    teacher_data: TeacherUpdate,

    db: Session = Depends(get_db),

    current_user: User = Depends(
        require_roles("admin")
    )
):

    try:

        teacher = find_teacher(
            db,
            teacher_id,
            lock=True
        )

        data = teacher_data.model_dump(
            exclude_unset=True
        )

        allowed = {
            "employee_id",
            "age",
            "phone",
            "qualification",
            "is_active",
            "subject_ids"
        }

        if set(data) - allowed:

            raise HTTPException(
                status_code=400,
                detail="Unsupported update fields"
            )

        for field, value in data.items():

            if value is None:

                raise HTTPException(
                    status_code=400,
                    detail=f"{field} cannot be null"
                )

        # ==================================
        # UPDATE EMPLOYEE ID
        # ==================================

        if "employee_id" in data:

            employee_id = clean_text(
                data["employee_id"],
                "employee ID"
            )

            existing_teacher = (
                db.query(Teacher)
                .filter(
                    Teacher.employee_id == employee_id,
                    Teacher.id != teacher.id
                )
                .first()
            )

            if existing_teacher:

                raise HTTPException(
                    status_code=400,
                    detail="Employee ID already exists"
                )

            teacher.employee_id = employee_id

        # ==================================
        # UPDATE PHONE
        # ==================================

        if "phone" in data:

            teacher.phone = clean_text(
                data["phone"],
                "phone",
                10
            )

        # ==================================
        # UPDATE QUALIFICATION
        # ==================================

        if "qualification" in data:

            teacher.qualification = clean_text(
                data["qualification"],
                "qualification"
            )

        # ==================================
        # UPDATE SUBJECTS
        # ==================================

        if "subject_ids" in data:

            teacher.subjects = validate_subjects(
                db,
                data["subject_ids"]
            )

        # ==================================
        # UPDATE AGE
        # ==================================

        if "age" in data:

            teacher.user.age = data["age"]

        # ==================================
        # UPDATE ACCOUNT STATUS
        # ==================================

        if "is_active" in data:

            teacher.is_active = data["is_active"]

            teacher.user.is_active = data["is_active"]

        # ==================================
        # ACTIVITY LOG
        # ==================================

        log_activity(
            db=db,

            action="Teacher Updated",

            description=(
                f"{teacher.user.name}'s record "
                "was updated successfully."
            ),

            user_id=current_user.id,

            entity_type="Teacher",

            entity_id=teacher.id
        )

        db.flush()

        result = teacher_response(teacher)

        db.commit()

        return result

    except IntegrityError:

        db.rollback()

        raise HTTPException(
            status_code=400,
            detail="Unable to update teacher details"
        )

    except Exception:

        db.rollback()

        raise


# ==========================================
# PERMANENTLY DELETE TEACHER
# ==========================================

@router.delete("/{teacher_id}")
def delete_teacher(
    teacher_id: int,

    db: Session = Depends(get_db),

    current_user: User = Depends(
        require_roles("admin")
    )
):

    try:

        teacher = find_teacher(
            db,
            teacher_id,
            lock=True
        )

        teacher_name = teacher.user.name

        teacher_image = teacher.profile_image

        # ==================================
        # PROTECT STUDENT ATTENDANCE HISTORY
        # ==================================

        attendance_count = (
            db.query(Attendance)
            .filter(
                Attendance.teacher_id == teacher_id
            )
            .count()
        )

        if attendance_count > 0:

            raise HTTPException(
                status_code=400,

                detail=(
                    "This teacher has student attendance "
                    "records. Deletion is blocked to "
                    "preserve attendance history. "
                    "Reassign those records before "
                    "deleting the teacher."
                )
            )

        # ==================================
        # DELETE TEACHER ATTENDANCE
        # ==================================

        db.query(TeacherAttendance).filter(
            TeacherAttendance.teacher_id == teacher_id
        ).delete(
            synchronize_session=False
        )

        # ==================================
        # DELETE TIMETABLE RECORDS
        # ==================================

        db.query(Timetable).filter(
            Timetable.teacher_id == teacher_id
        ).delete(
            synchronize_session=False
        )

        # ==================================
        # REMOVE SUBJECT ASSIGNMENTS
        # ==================================

        teacher.subjects.clear()

        # ==================================
        # DEACTIVATE USER ACCOUNT
        # ==================================

        teacher.user.is_active = False

        # ==================================
        # ACTIVITY LOG
        # ==================================

        log_activity(
            db=db,

            action="Teacher Permanently Deleted",

            description=(
                f"{teacher_name}'s teacher record "
                "was permanently deleted. "
                "The associated user account was "
                "retained and deactivated."
            ),

            user_id=current_user.id,

            entity_type="Teacher",

            entity_id=teacher_id
        )

        # ==================================
        # DELETE TEACHER RECORD
        # ==================================

        db.delete(teacher)

        db.commit()

    except HTTPException:

        db.rollback()

        raise

    except IntegrityError:

        db.rollback()

        raise HTTPException(
            status_code=400,

            detail=(
                "Teacher cannot be deleted because "
                "other records are still linked "
                "to this teacher."
            )
        )

    except Exception:

        db.rollback()

        raise HTTPException(
            status_code=500,

            detail="Unable to permanently delete teacher"
        )

    # ======================================
    # DELETE IMAGE FROM SUPABASE
    # ======================================

    cleanup_image(teacher_image)

    return {
        "message": "Teacher permanently deleted successfully",

        "teacher_name": teacher_name,

        "user_account": "Preserved and deactivated"
    }
