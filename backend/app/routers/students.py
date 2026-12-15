import uuid
import logging
from io import BytesIO
from PIL import Image, UnidentifiedImageError
from typing import List
from datetime import date
from decimal import Decimal, ROUND_DOWN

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

from app.models.student import Student
from app.models.course import Course
from app.models.subject import Subject
from app.models.teacher import Teacher
from app.models.fee import Fee
from app.models.fee_payment import FeePayment
from app.models.fee_installment import FeeInstallment
from app.models.student_document import StudentDocument
from app.models.attendance import Attendance
from app.models.user import User

from app.schemas.student import (
    StudentCreate,
    StudentUpdate,
    StudentResponse
)

from app.utils.dependencies import require_roles

from app.utils.activity_logger import log_activity
from app.utils.storage import (
    STUDENTS_BUCKET, DOCUMENTS_BUCKET, upload_file, get_signed_url, delete_file
)


router = APIRouter(
    prefix="/students",
    tags=["Student Management"]
)


# ==========================================
# PROFILE IMAGE STORAGE
# ==========================================



ALLOWED_IMAGE_TYPES = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp"
}

MAX_IMAGE_SIZE = 5 * 1024 * 1024
MAX_IMAGE_PIXELS = 16_000_000
logger = logging.getLogger(__name__)


def validate_image(data, content_type):
    expected = {"image/jpeg": "JPEG", "image/png": "PNG", "image/webp": "WEBP"}[content_type]
    try:
        with Image.open(BytesIO(data)) as image:
            if image.format != expected or image.width * image.height > MAX_IMAGE_PIXELS:
                raise ValueError("Invalid image format or dimensions")
            image.verify()
        with Image.open(BytesIO(data)) as image:
            image.load()
    except (UnidentifiedImageError, OSError, ValueError, SyntaxError, Image.DecompressionBombError) as exc:
        raise HTTPException(status_code=400, detail="Invalid or oversized image") from exc


# Keep existing database paths; store only the filename in the bucket.
def student_image_key(path):
    prefix = "/uploads/students/"
    if not path or not path.startswith(prefix):
        return None
    key = path[len(prefix):]
    if not key or key in {".", ".."} or "/" in key or "\\" in key:
        return None
    return key


def student_image_url(path):
    key = student_image_key(path)
    if not key:
        return None
    try:
        return get_signed_url(STUDENTS_BUCKET, key)
    except Exception:
        logger.warning("Unable to sign student profile image")
        return None


def cleanup_cloud_image(key):
    if key:
        try:
            delete_file(STUDENTS_BUCKET, key)
        except Exception:
            logger.warning("Unable to remove cloud student image")


# ==========================================
# FIXED INSTALLMENT DUE DATE
# ==========================================

def get_first_installment_due_date():

    today = date.today()

    january_date = date(today.year, 1, 10)
    july_date = date(today.year, 7, 10)

    if today <= january_date:
        return january_date

    if today <= july_date:
        return july_date

    return date(today.year + 1, 1, 10)


def get_installment_due_date(first_due_date, semester_number):

    """
    Semester 1: First upcoming January 10 or July 10.
    Semester 2: Six months later.
    Semester 3: Another six months later.
    """

    month_index = (
        first_due_date.year * 12
        + first_due_date.month - 1
        + (semester_number - 1) * 6
    )

    year = month_index // 12
    month = month_index % 12 + 1

    return date(year, month, 10)


# ==========================================
# STUDENT RESPONSE HELPER
# ==========================================

def student_response(student):

    return {
        "id": student.id,
        "uuid": student.uuid,
        "name": student.name,
        "father_name": student.father_name,
        "mother_name": student.mother_name,
        "age": student.age,
        "email": student.email,
        "phone": student.phone,
        "address": student.address,
        "course_id": student.course_id,
        "subject_ids": [
            subject.id for subject in student.subjects
        ],
        "admission_amount": student.admission_amount,
        "profile_image": student_image_url(student.profile_image)
    }


# ==========================================
# CREATE STUDENT - ADMIN ONLY
# ==========================================

@router.post(
    "/",
    response_model=StudentResponse,
    status_code=status.HTTP_201_CREATED
)
def create_student(
    student_data: StudentCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin"))
):

    try:

        # ==================================
        # COURSE VALIDATION
        # ==================================

        course = db.query(Course).filter(
            Course.id == student_data.course_id
        ).with_for_update().first()

        if not course:
            raise HTTPException(
                status_code=404,
                detail="Course not found"
            )

        if not course.is_active:
            raise HTTPException(
                status_code=400,
                detail="This course is currently inactive"
            )

        # ==================================
        # CHECK AVAILABLE SEATS
        # ==================================

        enrolled_students = db.query(Student).filter(
            Student.course_id == course.id,
            Student.is_active == True
        ).count()

        if enrolled_students >= course.total_seats:
            raise HTTPException(
                status_code=400,
                detail="Course seats are full"
            )

        # ==================================
        # VALIDATE SUBJECTS
        # ==================================

        subject_ids = list(
            dict.fromkeys(student_data.subject_ids)
        )

        if len(subject_ids) != len(student_data.subject_ids):
            raise HTTPException(
                status_code=400,
                detail="Duplicate subjects are not allowed"
            )

        if subject_ids:

            subjects = db.query(Subject).filter(
                Subject.id.in_(subject_ids),
                Subject.courses.any(
                    Course.id == course.id
                ),
                Subject.is_active.is_(True)
            ).all()

            if len(subjects) != len(subject_ids):
                raise HTTPException(
                    status_code=400,
                    detail=(
                        "One or more selected subjects are invalid "
                        "or inactive for this course"
                    )
                )

        else:
            subjects = []

        # ==================================
        # VALIDATE COURSE FEES
        # ==================================

        admission_amount = Decimal(
            str(student_data.admission_amount)
        )

        total_fees = Decimal(
            str(course.total_fees)
        )

        if admission_amount > total_fees:
            raise HTTPException(
                status_code=400,
                detail=(
                    "Admission amount cannot exceed "
                    "total course fees"
                )
            )

        # ==================================
        # VALIDATE PAYMENT PLAN
        # ==================================

        payment_plan = student_data.payment_plan

        if payment_plan == "Full Payment":

            if admission_amount != total_fees:
                raise HTTPException(
                    status_code=400,
                    detail=(
                        "For Full Payment, admission amount "
                        "must equal total course fees."
                    )
                )

        elif payment_plan == "Installments":

            if admission_amount >= total_fees:
                raise HTTPException(
                    status_code=400,
                    detail=(
                        "For installment payments, admission "
                        "amount must be less than total course fees."
                    )
                )

        # ==================================
        # VALIDATE SEMESTERS
        # ==================================

        total_semesters = course.total_semesters

        if total_semesters <= 0:
            raise HTTPException(
                status_code=400,
                detail="Course must have at least one semester"
            )

        # ==================================
        # CREATE STUDENT
        # ==================================

        new_student = Student(
            name=student_data.name.strip(),
            father_name=student_data.father_name.strip(),
            mother_name=student_data.mother_name.strip(),
            age=student_data.age,
            email=str(student_data.email).strip().lower(),
            phone=student_data.phone.strip(),
            address=student_data.address.strip(),
            course_id=course.id,
            subjects=subjects,
            admission_amount=admission_amount,
            is_active=True,
            profile_image=None
        )

        db.add(new_student)
        db.flush()

        # ==================================
        # CREATE FEE RECORD
        # ==================================

        paid_amount = admission_amount

        if paid_amount == total_fees:
            fee_status = "Paid"

        elif paid_amount > 0:
            fee_status = "Partial"

        else:
            fee_status = "Pending"

        new_fee = Fee(
            student_id=new_student.id,
            total_amount=total_fees,
            paid_amount=paid_amount,
            payment_date=(
                date.today()
                if paid_amount > 0
                else None
            ),
            status=fee_status,
            description=f"Course fees for {course.name}"
        )

        db.add(new_fee)
        db.flush()

        # ==================================
        # CREATE SEMESTER INSTALLMENTS
        # ==================================

        base_installment = (
            total_fees / Decimal(total_semesters)
        ).quantize(
            Decimal("0.01"),
            rounding=ROUND_DOWN
        )

        remaining_allocation = total_fees

        installments = []

        first_due_date = None

        if payment_plan == "Installments":
            first_due_date = get_first_installment_due_date()

        for semester in range(1, total_semesters + 1):

            if semester == total_semesters:

                installment_amount = remaining_allocation

            else:

                installment_amount = base_installment
                remaining_allocation -= installment_amount

            installment_due_date = None

            if first_due_date:

                installment_due_date = get_installment_due_date(
                    first_due_date,
                    semester
                )

            installments.append(
                FeeInstallment(
                    fee_id=new_fee.id,
                    semester_number=semester,
                    amount=installment_amount,
                    paid_amount=Decimal("0.00"),
                    due_date=installment_due_date,
                    status="Pending"
                )
            )

        db.add_all(installments)
        db.flush()

        # ==================================
        # RECORD ADMISSION PAYMENT
        # ==================================

        if admission_amount > 0:

            transaction_reference = (
                student_data.transaction_reference.strip()
                if student_data.transaction_reference
                else None
            )

            payment = FeePayment(
                fee_id=new_fee.id,
                amount=admission_amount,
                payment_mode=student_data.payment_mode,
                transaction_reference=transaction_reference,
                payment_date=date.today(),
                remarks="Admission amount received"
            )

            db.add(payment)

            remaining_payment = admission_amount

            for installment in installments:

                if remaining_payment <= 0:
                    break

                installment_remaining = (
                    installment.amount
                    - installment.paid_amount
                )

                allocated_amount = min(
                    remaining_payment,
                    installment_remaining
                )

                installment.paid_amount += allocated_amount

                remaining_payment -= allocated_amount

                if installment.paid_amount == installment.amount:

                    installment.status = "Paid"

                elif installment.paid_amount > 0:

                    installment.status = "Partial"

        # ==================================
        # UPDATE INSTALLMENT STATUSES
        # ==================================

        for installment in installments:

            if installment.paid_amount >= installment.amount:

                installment.status = "Paid"

            elif installment.paid_amount > 0:

                installment.status = "Partial"

            else:

                installment.status = "Pending"

        # ==================================
        # ACTIVITY LOG
        # ==================================

        log_activity(
            db=db,
            action="Student Added",
            description=(
                f"{new_student.name} was registered successfully. "
                f"Payment plan: {payment_plan}."
            ),
            user_id=current_user.id,
            entity_type="Student",
            entity_id=new_student.id
        )

        # ==================================
        # COMMIT
        # ==================================

        db.commit()

        db.refresh(new_student)

        return student_response(new_student)

    except HTTPException:

        db.rollback()
        raise

    except IntegrityError:

        db.rollback()

        raise HTTPException(
            status_code=400,
            detail=(
                "Unable to add student. "
                "Please check student details."
            )
        )

    except Exception:

        db.rollback()
        raise


# ==========================================
# GET ALL ACTIVE STUDENTS
# ==========================================

@router.get(
    "/",
    response_model=List[StudentResponse]
)
def get_students(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin"))
):

    students = db.query(Student).filter(
        Student.is_active == True
    ).order_by(
        Student.id.desc()
    ).all()

    return [
        student_response(student)
        for student in students
    ]


# ==========================================
# GET STUDENTS ASSIGNED TO LOGGED-IN TEACHER
# ==========================================

@router.get("/teacher/my")
def get_teacher_students(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("teacher"))
):

    # ======================================
    # 1. FIND LOGGED-IN TEACHER
    # ======================================

    teacher = db.query(Teacher).options(
        selectinload(Teacher.subjects)
    ).filter(
        Teacher.user_id == str(current_user.id),
        Teacher.is_active.is_(True)
    ).first()

    if not teacher:

        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="No active teacher profile found."
        )

    # ======================================
    # 2. GET TEACHER'S ACTIVE SUBJECTS
    # ======================================

    assigned_subjects = [
        subject
        for subject in teacher.subjects
        if subject.is_active
    ]

    assigned_subject_ids = {
        subject.id
        for subject in assigned_subjects
    }

    if not assigned_subject_ids:
        return []

    # ======================================
    # 3. GET STUDENTS HAVING TEACHER SUBJECTS
    # ======================================

    students = db.query(Student).options(
        selectinload(Student.course),
        selectinload(Student.subjects)
    ).filter(
        Student.is_active.is_(True),
        Student.subjects.any(
            Subject.id.in_(assigned_subject_ids)
        )
    ).order_by(
        Student.id.desc()
    ).all()

    # ======================================
    # 4. PREPARE RESPONSE
    # ======================================

    result = []

    for student in students:

        # Only return subjects assigned to this teacher
        student_subjects = [
            subject
            for subject in student.subjects
            if (
                subject.id in assigned_subject_ids
                and subject.is_active
            )
        ]

        result.append({

            "id": student.id,

            "uuid": student.uuid,

            "name": student.name,

            "email": student.email,

            "phone": student.phone,

            "course_id": student.course_id,

            "course_name": (
                student.course.name
                if student.course
                else "Unassigned"
            ),

            "subjects": [
                {
                    "id": subject.id,
                    "name": subject.name,
                    "code": subject.code
                }
                for subject in student_subjects
            ],

            "subject_ids": [
                subject.id
                for subject in student_subjects
            ],

            "profile_image": student_image_url(student.profile_image)

        })

    return result


# ==========================================
# GET SINGLE ACTIVE STUDENT
# ==========================================

@router.get(
    "/{student_id}",
    response_model=StudentResponse
)
def get_student(
    student_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin"))
):

    student = db.query(Student).filter(
        Student.id == student_id,
        Student.is_active == True
    ).first()

    if not student:

        raise HTTPException(
            status_code=404,
            detail="Student not found"
        )

    return student_response(student)


# ==========================================
# UPLOAD / CHANGE STUDENT PROFILE IMAGE
# ADMIN ONLY
# ==========================================

@router.post("/{student_id}/profile-image")
def upload_student_profile_image(
    student_id: int,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin"))
):

    saved_key = None
    committed = False

    try:

        student = db.query(Student).filter(
            Student.id == student_id,
            Student.is_active == True
        ).with_for_update().first()

        if not student:

            raise HTTPException(
                status_code=404,
                detail="Student not found"
            )

        if file.content_type not in ALLOWED_IMAGE_TYPES:

            raise HTTPException(
                status_code=400,
                detail="Only JPG, PNG and WEBP images are allowed"
            )

        image_data = file.file.read(MAX_IMAGE_SIZE + 1)

        if not image_data:

            raise HTTPException(
                status_code=400,
                detail="Please select an image"
            )

        if len(image_data) > MAX_IMAGE_SIZE:

            raise HTTPException(
                status_code=400,
                detail="Image size must not exceed 5 MB"
            )

        validate_image(image_data, file.content_type)

        extension = ALLOWED_IMAGE_TYPES[file.content_type]

        filename = f"{uuid.uuid4()}{extension}"

        saved_key = filename
        upload_file(STUDENTS_BUCKET, saved_key, image_data, file.content_type)

        old_image = student.profile_image

        student.profile_image = f"/uploads/students/{filename}"

        log_activity(
            db=db,
            action="Student Profile Image Updated",
            description=(
                f"{student.name}'s profile picture "
                "was uploaded or changed."
            ),
            user_id=current_user.id,
            entity_type="Student",
            entity_id=student.id
        )

        db.commit()
        committed = True

        db.refresh(student)

        cleanup_cloud_image(student_image_key(old_image))

        return {
            "message": "Profile picture uploaded successfully",
            "profile_image": student_image_url(student.profile_image)
        }

    except HTTPException:

        db.rollback()

        if not committed and saved_key:
            cleanup_cloud_image(saved_key)

        raise

    except Exception:

        db.rollback()

        if not committed and saved_key:
            cleanup_cloud_image(saved_key)

        raise HTTPException(
            status_code=500,
            detail="Unable to upload profile picture"
        )

    finally:

        file.file.close()


# ==========================================
# UPDATE STUDENT - ADMIN ONLY
# ==========================================

@router.put(
    "/{student_id}",
    response_model=StudentResponse
)
def update_student(
    student_id: int,
    student_data: StudentUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin"))
):

    student = db.query(Student).filter(
        Student.id == student_id,
        Student.is_active == True
    ).first()

    if not student:

        raise HTTPException(
            status_code=404,
            detail="Student not found"
        )

    update_data = student_data.model_dump(
        exclude_unset=True
    )

    # ==================================
    # ADMISSION AMOUNT VALIDATION
    # ==================================

    if "admission_amount" in update_data:

        new_admission_amount = update_data.pop(
            "admission_amount"
        )

        if (
            new_admission_amount is not None
            and Decimal(str(new_admission_amount))
            != Decimal(str(student.admission_amount))
        ):

            raise HTTPException(
                status_code=400,
                detail=(
                    "Admission amount cannot be edited here. "
                    "Use the fee payment section."
                )
            )

    # Image references may only be changed by the dedicated upload endpoint.
    update_data.pop("profile_image", None)

    subject_ids = update_data.pop(
        "subject_ids",
        None
    )

    # ==================================
    # CLEAN TEXT FIELDS
    # ==================================

    for field in [
        "name",
        "father_name",
        "mother_name",
        "phone",
        "address"
    ]:

        if field in update_data and update_data[field] is not None:

            update_data[field] = update_data[field].strip()

    if "email" in update_data and update_data["email"] is not None:

        update_data["email"] = str(
            update_data["email"]
        ).strip().lower()

    new_course_id = update_data.get(
        "course_id",
        student.course_id
    )

    try:

        # ==================================
        # COURSE VALIDATION
        # ==================================

        if new_course_id != student.course_id:

            new_course = db.query(Course).filter(
                Course.id == new_course_id
            ).with_for_update().first()

            if not new_course:

                raise HTTPException(
                    status_code=404,
                    detail="Course not found"
                )

            if not new_course.is_active:

                raise HTTPException(
                    status_code=400,
                    detail="This course is currently inactive"
                )

            enrolled_students = db.query(Student).filter(
                Student.course_id == new_course.id,
                Student.is_active == True
            ).count()

            if enrolled_students >= new_course.total_seats:

                raise HTTPException(
                    status_code=400,
                    detail="Course seats are full"
                )

            update_data["course_id"] = new_course_id

        # ==================================
        # SUBJECT VALIDATION
        # ==================================

        if subject_ids is not None:

            if len(set(subject_ids)) != len(subject_ids):

                raise HTTPException(
                    status_code=400,
                    detail="Duplicate subjects are not allowed"
                )

            if subject_ids:

                subjects = db.query(Subject).filter(
                    Subject.id.in_(subject_ids),
                    Subject.courses.any(
                        Course.id == new_course_id
                    ),
                    Subject.is_active.is_(True)
                ).all()

                if len(subjects) != len(subject_ids):

                    raise HTTPException(
                        status_code=400,
                        detail=(
                            "One or more selected subjects are invalid "
                            "or inactive for this course"
                        )
                    )

            else:

                subjects = []

            student.subjects = subjects

        elif new_course_id != student.course_id:

            student.subjects = []

        # ==================================
        # APPLY UPDATES
        # ==================================

        for field, value in update_data.items():

            setattr(student, field, value)

        log_activity(
            db=db,
            action="Student Updated",
            description=(
                f"{student.name}'s record was updated successfully."
            ),
            user_id=current_user.id,
            entity_type="Student",
            entity_id=student.id
        )

        db.commit()

        db.refresh(student)

        return student_response(student)

    except HTTPException:

        db.rollback()
        raise

    except IntegrityError:

        db.rollback()

        raise HTTPException(
            status_code=400,
            detail="Unable to update student details"
        )

    except Exception:

        db.rollback()
        raise


# ==========================================
# PERMANENTLY DELETE STUDENT - ADMIN ONLY
# ==========================================

@router.delete("/{student_id}")
def delete_student(
    student_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin"))
):

    student = db.query(Student).filter(
        Student.id == student_id,
        Student.is_active == True
    ).with_for_update().first()

    if not student:

        raise HTTPException(
            status_code=404,
            detail="Student not found"
        )

    student_name = student.name
    student_image = student.profile_image

    document_paths = []

    try:

        # ==================================
        # 1. GET STUDENT DOCUMENTS
        # ==================================

        documents = db.query(StudentDocument).filter(
            StudentDocument.student_id == student.id
        ).with_for_update().all()

        document_paths = [
            document.file_path
            for document in documents
            if document.file_path
        ]

        # ==================================
        # 2. GET STUDENT FEE RECORDS
        # ==================================

        fees = db.query(Fee).filter(
            Fee.student_id == student.id
        ).all()

        fee_ids = [
            fee.id for fee in fees
        ]

        # ==================================
        # 3. DELETE PAYMENTS
        # ==================================

        if fee_ids:

            db.query(FeePayment).filter(
                FeePayment.fee_id.in_(fee_ids)
            ).delete(
                synchronize_session=False
            )

        # ==================================
        # 4. DELETE INSTALLMENTS
        # ==================================

        if fee_ids:

            db.query(FeeInstallment).filter(
                FeeInstallment.fee_id.in_(fee_ids)
            ).delete(
                synchronize_session=False
            )

        # ==================================
        # 5. DELETE FEES
        # ==================================

        if fee_ids:

            db.query(Fee).filter(
                Fee.id.in_(fee_ids)
            ).delete(
                synchronize_session=False
            )

        # ==================================
        # 6. DELETE STUDENT ATTENDANCE
        # ==================================

        db.query(Attendance).filter(
            Attendance.student_id == student.id
        ).delete(
            synchronize_session=False
        )

        # ==================================
        # 7. REMOVE SUBJECT ASSOCIATIONS
        # ==================================

        student.subjects.clear()

        # ==================================
        # 8. DELETE STUDENT DOCUMENT RECORDS
        # ==================================

        db.query(StudentDocument).filter(
            StudentDocument.student_id == student.id
        ).delete(
            synchronize_session=False
        )

        # ==================================
        # 9. ACTIVITY LOG
        # ==================================

        log_activity(
            db=db,
            action="Student Permanently Deleted",
            description=(
                f"{student_name}'s record and associated "
                "fee, payment, attendance and document records "
                "were permanently deleted."
            ),
            user_id=current_user.id,
            entity_type="Student",
            entity_id=student.id
        )

        # ==================================
        # 10. DELETE STUDENT
        # ==================================

        db.delete(student)

        db.commit()

    except HTTPException:

        db.rollback()
        raise

    except Exception as error:

        db.rollback()

        print(
            "Student permanent deletion error:",
            error
        )

        raise HTTPException(
            status_code=500,
            detail="Unable to permanently delete student"
        )

    # Database deletion succeeded. Never roll it back or report it as failed
    # because a separate storage cleanup operation fails.
    cleanup_required = False
    references = [(STUDENTS_BUCKET, student_image, "/uploads/students/")]
    references.extend(
        (DOCUMENTS_BUCKET, path, "/uploads/student_documents/")
        for path in set(document_paths)
    )

    for bucket, path, prefix in references:
        if not path:
            continue
        key = path[len(prefix):] if isinstance(path, str) and path.startswith(prefix) else ""
        if not key or key in {".", ".."} or "/" in key or "\\" in key:
            cleanup_required = True
            logger.warning("Invalid stored file reference during student cleanup")
            continue
        try:
            delete_file(bucket, key)
        except Exception:
            cleanup_required = True
            logger.warning("Cloud file cleanup failed after student deletion")

    return {
        "message": (
            "Student records permanently deleted, but cloud file cleanup requires attention."
            if cleanup_required else
            f"Student '{student_name}' and all associated records were permanently deleted."
        ),
        "file_cleanup_required": cleanup_required,
    }
