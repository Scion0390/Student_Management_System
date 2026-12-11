
import uuid
from pathlib import Path
from typing import List

from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    status,
    UploadFile,
    File
)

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


router = APIRouter(
    prefix="/teachers",
    tags=["Teacher Management"]
)


# ==========================================
# TEACHER PROFILE IMAGE CONFIGURATION
# ==========================================

BASE_DIR = Path(__file__).resolve().parents[1]

UPLOAD_DIR = BASE_DIR / "uploads" / "teachers"

UPLOAD_DIR.mkdir(
    parents=True,
    exist_ok=True
)

ALLOWED_IMAGE_TYPES = [
    "image/jpeg",
    "image/png",
    "image/webp"
]

MAX_IMAGE_SIZE = 5 * 1024 * 1024  # 5 MB


# ==========================================
# TEACHER RESPONSE HELPER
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
            subject.id for subject in teacher.subjects
        ],

        "profile_image": teacher.profile_image
    }


# ==========================================
# VALIDATE SUBJECTS
# ==========================================

def validate_subjects(db, subject_ids):

    subject_ids = list(dict.fromkeys(subject_ids))

    if len(subject_ids) == 0:
        raise HTTPException(
            status_code=400,
            detail="Please assign at least one subject"
        )

    subjects = db.query(Subject).filter(
        Subject.id.in_(subject_ids),
        Subject.is_active == True
    ).all()

    if len(subjects) != len(subject_ids):
        raise HTTPException(
            status_code=400,
            detail="One or more selected subjects are invalid or inactive"
        )

    return subjects


# ==========================================
# GET AVAILABLE SUBJECTS
# ADMIN ONLY
# ==========================================

@router.get("/subjects/available")
def get_available_subjects(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin"))
):

    subjects = db.query(Subject).filter(
        Subject.is_active == True
    ).order_by(
        Subject.name.asc()
    ).all()

    return [
        {
            "id": subject.id,
            "name": subject.name,
            "code": subject.code,

            "course_ids": [
                course.id for course in subject.courses
            ],

            "course_names": [
                course.name for course in subject.courses
            ]
        }
        for subject in subjects
    ]


# ==========================================
# CREATE TEACHER
# ADMIN ONLY
# ==========================================

@router.post(
    "/",
    response_model=TeacherResponse,
    status_code=status.HTTP_201_CREATED
)
def create_teacher(
    teacher_data: TeacherCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin"))
):

    try:

        # CHECK DUPLICATE EMAIL

        existing_user = db.query(User).filter(
            User.email == str(teacher_data.email).strip().lower()
        ).first()

        if existing_user:
            raise HTTPException(
                status_code=400,
                detail="This email is already registered"
            )

        # CHECK DUPLICATE EMPLOYEE ID

        existing_teacher = db.query(Teacher).filter(
            Teacher.employee_id == teacher_data.employee_id.strip()
        ).first()

        if existing_teacher:
            raise HTTPException(
                status_code=400,
                detail="Employee ID already exists"
            )

        # VALIDATE SUBJECTS

        subject_ids = list(dict.fromkeys(teacher_data.subject_ids))

        if len(subject_ids) != len(teacher_data.subject_ids):
            raise HTTPException(
                status_code=400,
                detail="Duplicate subjects are not allowed"
            )

        subjects = validate_subjects(
            db,
            subject_ids
        )

        # CREATE USER ACCOUNT

        new_user = User(
            name=teacher_data.name.strip(),
            age=teacher_data.age,
            email=str(teacher_data.email).strip().lower(),
            hashed_password=get_password_hash(
                teacher_data.password
            ),
            role="teacher",
            is_active=True
        )

        db.add(new_user)
        db.flush()

        # CREATE TEACHER RECORD

        new_teacher = Teacher(
            user_id=new_user.id,
            employee_id=teacher_data.employee_id.strip(),
            phone=teacher_data.phone.strip(),
            qualification=teacher_data.qualification.strip(),
            subjects=subjects,
            is_active=True
        )

        db.add(new_teacher)
        db.flush()

        # ACTIVITY LOG

        log_activity(
            db=db,
            action="Teacher Added",
            description=f"{new_user.name} was added successfully.",
            user_id=current_user.id,
            entity_type="Teacher",
            entity_id=new_teacher.id
        )

        db.commit()
        db.refresh(new_teacher)

        return teacher_response(new_teacher)

    except HTTPException:
        db.rollback()
        raise

    except IntegrityError:
        db.rollback()

        raise HTTPException(
            status_code=400,
            detail="Unable to add teacher. Please check the details."
        )

    except Exception:
        db.rollback()
        raise


# ==========================================
# GET ALL TEACHERS
# ADMIN ONLY
# RETURNS ACTIVE + INACTIVE TEACHERS
# ==========================================

@router.get(
    "/",
    response_model=List[TeacherResponse]
)
def get_teachers(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin"))
):

    teachers = db.query(Teacher).join(
        User,
        Teacher.user_id == User.id
    ).order_by(
        Teacher.id.desc()
    ).all()

    return [
        teacher_response(teacher)
        for teacher in teachers
    ]


# ==========================================
# GET LOGGED-IN TEACHER ASSIGNMENTS
# TEACHER ONLY
# DOES NOT REQUIRE A TIMETABLE
# ==========================================

@router.get("/me/assignments")
def get_my_assignments(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("teacher"))
):

    teacher = db.query(Teacher).options(
        selectinload(
            Teacher.subjects
        ).selectinload(
            Subject.courses
        )
    ).filter(
        Teacher.user_id == current_user.id,
        Teacher.is_active == True
    ).first()

    if not teacher:
        raise HTTPException(
            status_code=404,
            detail="Teacher profile not found or inactive"
        )

    # GET ACTIVE ASSIGNED SUBJECTS

    assigned_subjects = sorted(
        [
            subject
            for subject in teacher.subjects
            if subject.is_active
        ],
        key=lambda subject: subject.name.lower()
    )

    # GET UNIQUE ACTIVE COURSES

    course_map = {}

    for subject in assigned_subjects:

        for course in subject.courses:

            if course.is_active:
                course_map[course.id] = course

    assigned_courses = sorted(
        course_map.values(),
        key=lambda course: course.name.lower()
    )

    # FORMAT SUBJECT RESPONSE

    subjects_response = []

    for subject in assigned_subjects:

        active_subject_courses = sorted(
            [
                course
                for course in subject.courses
                if course.is_active
            ],
            key=lambda course: course.name.lower()
        )

        subjects_response.append({

            "id": subject.id,
            "name": subject.name,
            "code": subject.code,

            "courses": [
                {
                    "id": course.id,
                    "name": course.name,
                    "code": course.code
                }
                for course in active_subject_courses
            ]

        })

    # FORMAT COURSE RESPONSE

    courses_response = [
        {
            "id": course.id,
            "name": course.name,
            "code": course.code
        }
        for course in assigned_courses
    ]

    return {

        "teacher_id": teacher.id,

        # Latest Admin-uploaded teacher profile picture
        "profile_image": teacher.profile_image,

        "total_subjects": len(subjects_response),
        "total_courses": len(courses_response),

        "subjects": subjects_response,
        "courses": courses_response

    }


# ==========================================
# UPLOAD TEACHER PROFILE IMAGE
# ADMIN ONLY
# ==========================================

@router.post("/{teacher_id}/profile-image")
async def upload_teacher_profile_image(
    teacher_id: int,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin"))
):

    teacher = db.query(Teacher).filter(
        Teacher.id == teacher_id
    ).first()

    if not teacher:
        raise HTTPException(
            status_code=404,
            detail="Teacher not found"
        )

    if file.content_type not in ALLOWED_IMAGE_TYPES:
        raise HTTPException(
            status_code=400,
            detail="Only JPG, PNG and WEBP images are allowed"
        )

    file_path = None

    try:

        # READ IMAGE

        image_data = await file.read()

        if not image_data:
            raise HTTPException(
                status_code=400,
                detail="Please select an image"
            )

        if len(image_data) > MAX_IMAGE_SIZE:
            raise HTTPException(
                status_code=400,
                detail="Image size must be less than 5 MB"
            )

        # GENERATE UNIQUE FILENAME

        extension = {
            "image/jpeg": ".jpg",
            "image/png": ".png",
            "image/webp": ".webp"
        }[file.content_type]

        filename = f"{uuid.uuid4()}{extension}"

        file_path = UPLOAD_DIR / filename

        # GET OLD IMAGE PATH

        old_image_path = None

        if teacher.profile_image:

            old_image_path = (
                BASE_DIR / teacher.profile_image.lstrip("/")
            ).resolve()

        # SAVE NEW IMAGE

        file_path.write_bytes(image_data)

        # UPDATE TEACHER DATABASE FIELD

        teacher.profile_image = (
            f"/uploads/teachers/{filename}"
        )

        # ACTIVITY LOG

        log_activity(
            db=db,
            action="Teacher Profile Image Updated",
            description=f"{teacher.user.name}'s profile image was updated.",
            user_id=current_user.id,
            entity_type="Teacher",
            entity_id=teacher.id
        )

        db.commit()
        db.refresh(teacher)

        # DELETE OLD IMAGE AFTER SUCCESSFUL UPDATE

        if old_image_path and old_image_path.exists():

            try:
                old_image_path.relative_to(UPLOAD_DIR.resolve())
                old_image_path.unlink()

            except (ValueError, OSError):
                pass

        return {
            "message": "Teacher profile image uploaded successfully",
            "profile_image": teacher.profile_image
        }

    except HTTPException:
        db.rollback()
        raise

    except Exception:
        db.rollback()

        if file_path and file_path.exists():
            try:
                file_path.unlink()
            except OSError:
                pass

        raise HTTPException(
            status_code=500,
            detail="Unable to upload teacher profile image"
        )

    finally:
        await file.close()


# ==========================================
# GET SINGLE TEACHER
# ADMIN ONLY
# ==========================================

@router.get(
    "/{teacher_id}",
    response_model=TeacherResponse
)
def get_teacher(
    teacher_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin"))
):

    teacher = db.query(Teacher).filter(
        Teacher.id == teacher_id
    ).first()

    if not teacher:
        raise HTTPException(
            status_code=404,
            detail="Teacher not found"
        )

    return teacher_response(teacher)


# ==========================================
# UPDATE TEACHER
# ADMIN ONLY
# SUPPORTS AGE UPDATE
# ==========================================

@router.put(
    "/{teacher_id}",
    response_model=TeacherResponse
)
def update_teacher(
    teacher_id: int,
    teacher_data: TeacherUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin"))
):

    teacher = db.query(Teacher).filter(
        Teacher.id == teacher_id
    ).first()

    if not teacher:
        raise HTTPException(
            status_code=404,
            detail="Teacher not found"
        )

    update_data = teacher_data.model_dump(
        exclude_unset=True
    )

    subject_ids = update_data.pop(
        "subject_ids",
        None
    )

    try:

        # CHECK EMPLOYEE ID

        if "employee_id" in update_data:

            existing_teacher = db.query(Teacher).filter(
                Teacher.employee_id == update_data["employee_id"].strip(),
                Teacher.id != teacher.id
            ).first()

            if existing_teacher:
                raise HTTPException(
                    status_code=400,
                    detail="Employee ID already exists"
                )

            update_data["employee_id"] = (
                update_data["employee_id"].strip()
            )

        # CLEAN TEXT FIELDS

        for field in ["phone", "qualification"]:

            if field in update_data and update_data[field] is not None:
                update_data[field] = update_data[field].strip()

        # UPDATE SUBJECTS

        if subject_ids is not None:

            if len(set(subject_ids)) != len(subject_ids):
                raise HTTPException(
                    status_code=400,
                    detail="Duplicate subjects are not allowed"
                )

            subjects = validate_subjects(
                db,
                subject_ids
            )

            teacher.subjects = subjects

        # UPDATE AGE IN USER TABLE

        if "age" in update_data:
            teacher.user.age = update_data.pop("age")

        # UPDATE TEACHER AND USER STATUS

        if "is_active" in update_data:

            is_active = update_data.pop("is_active")

            teacher.is_active = is_active
            teacher.user.is_active = is_active

        # APPLY OTHER UPDATES

        for field, value in update_data.items():
            setattr(teacher, field, value)

        # ACTIVITY LOG

        log_activity(
            db=db,
            action="Teacher Updated",
            description=f"{teacher.user.name}'s record was updated successfully.",
            user_id=current_user.id,
            entity_type="Teacher",
            entity_id=teacher.id
        )

        db.commit()
        db.refresh(teacher)

        return teacher_response(teacher)

    except HTTPException:
        db.rollback()
        raise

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
# PERMANENT DELETE TEACHER
# ADMIN ONLY
# ==========================================

@router.delete("/{teacher_id}")
def delete_teacher(
    teacher_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin"))
):

    teacher = db.query(Teacher).filter(
        Teacher.id == teacher_id
    ).first()

    if not teacher:
        raise HTTPException(
            status_code=404,
            detail="Teacher not found"
        )

    teacher_name = teacher.user.name
    teacher_image = teacher.profile_image

    try:

        # 1. CHECK STUDENT ATTENDANCE HISTORY

        attendance_count = db.query(Attendance).filter(
            Attendance.teacher_id == teacher_id
        ).count()

        if attendance_count > 0:
            raise HTTPException(
                status_code=400,
                detail=(
                    "This teacher has student attendance records. "
                    "Deletion is blocked to preserve attendance history. "
                    "Reassign those records before deleting the teacher."
                )
            )

        # 2. DELETE TEACHER ATTENDANCE

        db.query(TeacherAttendance).filter(
            TeacherAttendance.teacher_id == teacher_id
        ).delete(
            synchronize_session=False
        )

        # 3. DELETE TIMETABLE RECORDS

        db.query(Timetable).filter(
            Timetable.teacher_id == teacher_id
        ).delete(
            synchronize_session=False
        )

        # 4. REMOVE SUBJECT ASSOCIATIONS

        teacher.subjects.clear()

        # 5. PRESERVE USER ACCOUNT BUT DISABLE LOGIN

        teacher.user.is_active = False

        # 6. ACTIVITY LOG

        log_activity(
            db=db,
            action="Teacher Permanently Deleted",
            description=(
                f"{teacher_name}'s teacher record was permanently deleted. "
                "The associated user account was retained and deactivated."
            ),
            user_id=current_user.id,
            entity_type="Teacher",
            entity_id=teacher_id
        )

        # 7. PERMANENTLY DELETE TEACHER

        db.delete(teacher)

        db.commit()

        # 8. DELETE PROFILE IMAGE AFTER SUCCESSFUL DATABASE COMMIT

        if teacher_image:

            image_path = (
                BASE_DIR / teacher_image.lstrip("/")
            ).resolve()

            upload_root = UPLOAD_DIR.resolve()

            try:
                image_path.relative_to(upload_root)

                if image_path.is_file():
                    image_path.unlink()

            except (ValueError, OSError):
                pass

        return {
            "message": "Teacher permanently deleted successfully",
            "teacher_name": teacher_name,
            "user_account": "Preserved and deactivated"
        }

    except HTTPException:
        db.rollback()
        raise

    except IntegrityError:
        db.rollback()

        raise HTTPException(
            status_code=400,
            detail=(
                "Teacher cannot be deleted because other records "
                "are still linked to this teacher."
            )
        )

    except Exception:
        db.rollback()

        raise HTTPException(
            status_code=500,
            detail="Unable to permanently delete teacher"
        )
