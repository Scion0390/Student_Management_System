
from decimal import Decimal, ROUND_HALF_UP

from fastapi import APIRouter, Depends, HTTPException, status

from sqlalchemy.orm import Session, joinedload
from sqlalchemy.exc import IntegrityError

from app.database.connection import get_db

from app.models.exam_result import ExamResult
from app.models.examination import Examination
from app.models.student import Student
from app.models.course import Course
from app.models.teacher import Teacher
from app.models.timetable import Timetable
from app.models.user import User

from app.schemas.exam_result import (
    ExamResultCreate,
    ExamResultUpdate
)

from app.utils.dependencies import require_roles


router = APIRouter(
    prefix="/results",
    tags=["Result Management"]
)


# ==========================================
# CALCULATE RESULT
# ==========================================

def calculate_result(marks_obtained, total_marks):

    marks = Decimal(str(marks_obtained))
    total = Decimal(str(total_marks))

    if marks < 0:
        raise HTTPException(
            status_code=400,
            detail="Marks cannot be negative."
        )

    if total <= 0:
        raise HTTPException(
            status_code=400,
            detail="Total marks must be greater than zero."
        )

    if marks > total:
        raise HTTPException(
            status_code=400,
            detail=f"Marks cannot exceed total marks ({total})."
        )

    percentage = (
        (marks / total) * Decimal("100")
    ).quantize(
        Decimal("0.01"),
        rounding=ROUND_HALF_UP
    )

    # GRADE CALCULATION

    if percentage >= 96:
        grade = "A+"

    elif percentage >= 91:
        grade = "A"

    elif percentage >= 81:
        grade = "B+"

    elif percentage >= 71:
        grade = "B"

    elif percentage >= 61:
        grade = "C"

    elif percentage >= 41:
        grade = "D"

    elif percentage >= 30:
        grade = "E"

    else:
        grade = "F"

    # PASS / FAIL CALCULATION

    result_status = (
        "Pass" if percentage >= 30 else "Fail"
    )

    return percentage, grade, result_status


# ==========================================
# VALIDATE EXAMINATION AND STUDENT
# ==========================================

def validate_result_data(
    db: Session,
    exam_id: int,
    student_id: int,
    marks_obtained
):

    examination = db.query(Examination).filter(
        Examination.id == exam_id
    ).first()

    if not examination:
        raise HTTPException(
            status_code=404,
            detail="Examination not found."
        )

    student = db.query(Student).filter(
        Student.id == student_id
    ).first()

    if not student:
        raise HTTPException(
            status_code=404,
            detail="Student not found."
        )

    # STUDENT COURSE VALIDATION

    if student.course_id != examination.course_id:
        raise HTTPException(
            status_code=400,
            detail="This student does not belong to the examination course."
        )

    percentage, grade, result_status = calculate_result(
        marks_obtained,
        examination.total_marks
    )

    return (
        examination,
        student,
        percentage,
        grade,
        result_status
    )


# ==========================================
# LOAD RESULT WITH RELATIONSHIPS
# ==========================================

def get_result_with_details(db: Session, result_id: int):

    return (
        db.query(ExamResult)
        .options(
            joinedload(ExamResult.examination).joinedload(
                Examination.course
            ),
            joinedload(ExamResult.examination).joinedload(
                Examination.subject
            ),
            joinedload(ExamResult.student)
        )
        .filter(
            ExamResult.id == result_id
        )
        .first()
    )


# ==========================================
# FORMAT RESULT RESPONSE
# ==========================================

def format_result(result):

    return {
        "id": result.id,

        "exam_id": result.exam_id,
        "exam_name": result.examination.exam_name,

        "exam_date": result.examination.exam_date,
        "semester": result.examination.semester,

        "student_id": result.student_id,
        "student_name": result.student.name,

        "course_id": result.examination.course_id,
        "course_name": result.examination.course.name,

        "subject_id": result.examination.subject_id,
        "subject_name": result.examination.subject.name,

        "total_marks": result.examination.total_marks,
        "marks_obtained": float(result.marks_obtained),

        "percentage": float(result.percentage),
        "grade": result.grade,
        "status": result.status,

        "remarks": result.remarks,
        "is_published": result.is_published,

        "created_at": result.created_at,
        "updated_at": result.updated_at
    }


# ==========================================
# CREATE RESULT
# ADMIN ONLY
# ==========================================

@router.post(
    "/",
    status_code=status.HTTP_201_CREATED
)
def create_result(
    result_data: ExamResultCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin"))
):

    (
        examination,
        student,
        percentage,
        grade,
        result_status
    ) = validate_result_data(
        db,
        result_data.exam_id,
        result_data.student_id,
        result_data.marks_obtained
    )

    # CHECK DUPLICATE RESULT

    existing_result = db.query(ExamResult).filter(
        ExamResult.exam_id == result_data.exam_id,
        ExamResult.student_id == result_data.student_id
    ).first()

    if existing_result:
        raise HTTPException(
            status_code=400,
            detail="A result already exists for this student and examination."
        )

    result = ExamResult(
        exam_id=result_data.exam_id,
        student_id=result_data.student_id,
        marks_obtained=result_data.marks_obtained,
        percentage=percentage,
        grade=grade,
        status=result_status,
        remarks=result_data.remarks,
        is_published=False
    )

    try:

        db.add(result)
        db.commit()
        db.refresh(result)

    except IntegrityError:

        db.rollback()

        raise HTTPException(
            status_code=400,
            detail="A result already exists or violates a database constraint."
        )

    result = get_result_with_details(
        db,
        result.id
    )

    return {
        "message": "Result created successfully.",
        "result": format_result(result)
    }


# ==========================================
# GET ALL RESULTS
# ADMIN ONLY
# ==========================================

@router.get("/")
def get_all_results(
    exam_id: int = None,
    course_id: int = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin"))
):

    query = (
        db.query(ExamResult)
        .join(ExamResult.examination)
        .options(
            joinedload(ExamResult.examination).joinedload(
                Examination.course
            ),
            joinedload(ExamResult.examination).joinedload(
                Examination.subject
            ),
            joinedload(ExamResult.student)
        )
    )

    # FILTER BY EXAMINATION

    if exam_id is not None:
        query = query.filter(
            ExamResult.exam_id == exam_id
        )

    # FILTER BY COURSE

    if course_id is not None:
        query = query.filter(
            Examination.course_id == course_id
        )

    results = query.order_by(
        ExamResult.created_at.desc()
    ).all()

    return [
        format_result(result)
        for result in results
    ]


# ==========================================
# TEACHER: GET MY PUBLISHED RESULTS
# TEACHER ONLY
# VIEW ONLY
#
# ACCESS CONDITIONS:
# 1. TEACHER MUST BE ACTIVE.
# 2. SUBJECT MUST BE ASSIGNED TO TEACHER.
# 3. COURSE MUST MATCH ACTIVE TIMETABLE.
# 4. SUBJECT MUST MATCH ACTIVE TIMETABLE.
# 5. RESULT MUST BE PUBLISHED.
# ==========================================

@router.get("/teacher/my")
def get_teacher_results(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("teacher"))
):

    # GET LOGGED-IN TEACHER

    teacher = db.query(Teacher).filter(
        Teacher.user_id == current_user.id,
        Teacher.is_active.is_(True)
    ).first()

    if not teacher:

        raise HTTPException(
            status_code=404,
            detail="Teacher profile not found or inactive."
        )

    # GET ASSIGNED SUBJECT IDS

    subject_ids = [
        subject.id
        for subject in teacher.subjects
    ]

    if not subject_ids:
        return []

    # FETCH RESULTS ONLY FOR THE EXACT
    # COURSE-SUBJECT PAIRS IN TEACHER TIMETABLE

    results = (
        db.query(ExamResult)
        .join(ExamResult.examination)
        .join(
            Timetable,
            (
                Timetable.course_id == Examination.course_id
            ) & (
                Timetable.subject_id == Examination.subject_id
            )
        )
        .options(
            joinedload(ExamResult.examination).joinedload(
                Examination.course
            ),
            joinedload(ExamResult.examination).joinedload(
                Examination.subject
            ),
            joinedload(ExamResult.student)
        )
        .filter(

            # ONLY LOGGED-IN TEACHER

            Timetable.teacher_id == teacher.id,

            # ONLY ACTIVE TIMETABLE

            Timetable.is_active.is_(True),

            # ONLY ASSIGNED SUBJECTS

            Examination.subject_id.in_(subject_ids),

            # ONLY PUBLISHED RESULTS

            ExamResult.is_published.is_(True)

        )
        .distinct()
        .order_by(
            ExamResult.created_at.desc()
        )
        .all()
    )

    return [
        format_result(result)
        for result in results
    ]


# ==========================================
# GET RESULT BY ID
# ADMIN ONLY
# ==========================================

@router.get("/{result_id}")
def get_result(
    result_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin"))
):

    result = get_result_with_details(
        db,
        result_id
    )

    if not result:
        raise HTTPException(
            status_code=404,
            detail="Result not found."
        )

    return format_result(result)


# ==========================================
# UPDATE RESULT
# ADMIN ONLY
# ==========================================

@router.put("/{result_id}")
def update_result(
    result_id: int,
    result_data: ExamResultUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin"))
):

    result = db.query(ExamResult).filter(
        ExamResult.id == result_id
    ).first()

    if not result:
        raise HTTPException(
            status_code=404,
            detail="Result not found."
        )

    update_data = result_data.model_dump(
        exclude_unset=True
    )

    # RECALCULATE RESULT WHEN MARKS CHANGE

    if "marks_obtained" in update_data:

        examination = db.query(Examination).filter(
            Examination.id == result.exam_id
        ).first()

        if not examination:
            raise HTTPException(
                status_code=404,
                detail="Examination not found."
            )

        percentage, grade, result_status = calculate_result(
            update_data["marks_obtained"],
            examination.total_marks
        )

        result.marks_obtained = update_data["marks_obtained"]
        result.percentage = percentage
        result.grade = grade
        result.status = result_status

    # UPDATE REMARKS

    if "remarks" in update_data:
        result.remarks = update_data["remarks"]

    try:

        db.commit()
        db.refresh(result)

    except IntegrityError:

        db.rollback()

        raise HTTPException(
            status_code=400,
            detail="Unable to update result."
        )

    result = get_result_with_details(
        db,
        result_id
    )

    return {
        "message": "Result updated successfully.",
        "result": format_result(result)
    }


# ==========================================
# DELETE RESULT
# ADMIN ONLY
# ==========================================

@router.delete("/{result_id}")
def delete_result(
    result_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin"))
):

    result = db.query(ExamResult).filter(
        ExamResult.id == result_id
    ).first()

    if not result:
        raise HTTPException(
            status_code=404,
            detail="Result not found."
        )

    try:

        db.delete(result)
        db.commit()

    except Exception:

        db.rollback()

        raise HTTPException(
            status_code=500,
            detail="Unable to delete result."
        )

    return {
        "message": "Result deleted successfully."
    }


# ==========================================
# PUBLISH / UNPUBLISH RESULTS BY COURSE
# ADMIN ONLY
# ==========================================

@router.put("/visibility/course/{course_id}")
def update_course_result_visibility(
    course_id: int,
    is_published: bool,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin"))
):

    course = db.query(Course).filter(
        Course.id == course_id
    ).first()

    if not course:
        raise HTTPException(
            status_code=404,
            detail="Course not found."
        )

    results = (
        db.query(ExamResult)
        .join(ExamResult.examination)
        .filter(
            Examination.course_id == course_id
        )
        .all()
    )

    if not results:
        raise HTTPException(
            status_code=404,
            detail="No results found for this course."
        )

    try:

        for result in results:
            result.is_published = is_published

        db.commit()

    except Exception:

        db.rollback()

        raise HTTPException(
            status_code=500,
            detail="Unable to update result visibility."
        )

    action = (
        "published"
        if is_published
        else "unpublished"
    )

    return {
        "message": (
            f"All results for {course.name} "
            f"have been {action} successfully."
        ),
        "course_id": course_id,
        "course_name": course.name,
        "total_results": len(results),
        "is_published": is_published
    }
