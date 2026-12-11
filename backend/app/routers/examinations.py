
from datetime import datetime
from io import BytesIO

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import StreamingResponse

from sqlalchemy.orm import Session, joinedload
from sqlalchemy.exc import IntegrityError

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import (
    SimpleDocTemplate,
    Paragraph,
    Spacer,
    Table,
    TableStyle,
)

from app.database.connection import get_db

from app.models.examination import Examination
from app.models.course import Course
from app.models.subject import Subject
from app.models.teacher import Teacher
from app.models.user import User

from app.schemas.examination import (
    ExaminationCreate,
    ExaminationUpdate,
)

from app.utils.dependencies import require_roles


router = APIRouter(
    prefix="/examinations",
    tags=["Examination Management"]
)


# ==========================================
# CONSTANTS
# ==========================================

ALLOWED_ROOMS = ["101", "102", "103"]


# ==========================================
# NORMALIZE TIME
# ==========================================

def normalize_time(value):
    """
    Remove timezone information before comparing database times.
    """

    return value.replace(tzinfo=None)


# ==========================================
# CHECK DUPLICATE EXAMINATION
# ==========================================

def check_duplicate_examination(
    db: Session,
    data,
    exclude_id: int = None
):

    query = db.query(Examination).filter(
        Examination.exam_name == data.exam_name,
        Examination.semester == data.semester,
        Examination.course_id == data.course_id,
        Examination.subject_id == data.subject_id
    )

    if exclude_id is not None:
        query = query.filter(
            Examination.id != exclude_id
        )

    existing_exam = query.first()

    if existing_exam:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                "This examination already exists for "
                "the selected course, semester and subject."
            )
        )


# ==========================================
# VALIDATE COURSE AND SUBJECT
# ==========================================

def validate_examination_data(db: Session, data):

    course = db.query(Course).filter(
        Course.id == data.course_id,
        Course.is_active == True
    ).first()

    if not course:
        raise HTTPException(
            status_code=404,
            detail="Selected course not found or inactive."
        )

    if data.semester > course.total_semesters:
        raise HTTPException(
            status_code=400,
            detail="Selected semester is not available for this course."
        )

    subject = db.query(Subject).filter(
        Subject.id == data.subject_id,
        Subject.is_active == True,
        Subject.courses.any(
            Course.id == data.course_id
        )
    ).first()

    if not subject:
        raise HTTPException(
            status_code=400,
            detail=(
                "Selected subject is not active or "
                "is not assigned to this course."
            )
        )

    if data.room_number not in ALLOWED_ROOMS:
        raise HTTPException(
            status_code=400,
            detail="Invalid room number. Choose 101, 102 or 103."
        )

    return course, subject


# ==========================================
# CHECK EXAMINATION OVERLAPPING
# ==========================================

def check_examination_overlap(
    db: Session,
    data,
    exclude_id: int = None
):
    """
    Prevent overlapping examinations when:

    1. The same physical room is booked in the same building.
    2. The same course has another examination.

    Room numbers can be reused in different buildings.

    There is NO teacher scheduling conflict validation.

    Exams on different dates are allowed.
    Back-to-back examinations are allowed.
    """

    query = db.query(Examination).filter(
        Examination.exam_date == data.exam_date
    )

    if exclude_id is not None:
        query = query.filter(
            Examination.id != exclude_id
        )

    existing_examinations = query.all()

    new_start = normalize_time(data.start_time)
    new_end = normalize_time(data.end_time)

    for existing in existing_examinations:

        existing_start = normalize_time(existing.start_time)
        existing_end = normalize_time(existing.end_time)

        # CHECK TIME OVERLAP

        overlaps = (
            new_start < existing_end
            and new_end > existing_start
        )

        if not overlaps:
            continue

        # ==================================
        # CHECK SAME BUILDING + SAME ROOM
        # ==================================
        #
        # In this application, course.name is
        # used as the building name.
        #
        # Therefore, course_id identifies
        # the building for this comparison.
        #
        # Same room number in another course/
        # building will not create a conflict.

        same_building = (
            existing.course_id == data.course_id
        )

        same_room = (
            existing.room_number == data.room_number
        )

        if same_building and same_room:

            raise HTTPException(
                status_code=400,
                detail=(
                    f"Room {data.room_number} is already booked "
                    f"from {existing_start.strftime('%I:%M %p')} "
                    f"to {existing_end.strftime('%I:%M %p')} "
                    f"in this building on this date."
                )
            )

        # ==================================
        # CHECK SAME COURSE
        # ==================================
        #
        # Prevent students of the same course
        # from having overlapping examinations.
        #
        # This check is independent of room.

        if existing.course_id == data.course_id:

            raise HTTPException(
                status_code=400,
                detail=(
                    "Another examination for this course "
                    "is already scheduled during this time."
                )
            )

        # ==================================
        # TEACHER CONFLICT CHECK REMOVED
        # ==================================
        #
        # Teachers can now be assigned to
        # multiple examinations at the same time.
        #
        # No teacher overlap validation here.


# ==========================================
# CREATE EXAMINATION
# ADMIN ONLY
# ==========================================

@router.post("/", status_code=status.HTTP_201_CREATED)
def create_examination(
    exam_data: ExaminationCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin"))
):

    course, subject = validate_examination_data(
        db,
        exam_data
    )

    check_duplicate_examination(
        db,
        exam_data
    )

    check_examination_overlap(
        db,
        exam_data
    )

    examination = Examination(
        exam_name=exam_data.exam_name,
        semester=exam_data.semester,
        course_id=exam_data.course_id,
        subject_id=exam_data.subject_id,
        exam_date=exam_data.exam_date,
        start_time=exam_data.start_time,
        end_time=exam_data.end_time,
        total_marks=exam_data.total_marks,
        passing_marks=exam_data.passing_marks,
        room_number=exam_data.room_number
    )

    try:

        db.add(examination)
        db.commit()
        db.refresh(examination)

    except IntegrityError:

        db.rollback()

        raise HTTPException(
            status_code=400,
            detail=(
                "This examination already exists or "
                "violates a database constraint."
            )
        )

    return {
        "message": "Examination created successfully.",
        "examination": {
            "id": examination.id,
            "exam_name": examination.exam_name,
            "semester": examination.semester,
            "course_id": examination.course_id,
            "course_name": course.name,
            "subject_id": examination.subject_id,
            "subject_name": subject.name,
            "exam_date": examination.exam_date,
            "start_time": examination.start_time,
            "end_time": examination.end_time,
            "total_marks": examination.total_marks,
            "passing_marks": examination.passing_marks,
            "room_number": examination.room_number,
            "building_name": course.name
        }
    }


# ==========================================
# GET ALL EXAMINATIONS
# ADMIN ONLY
# ==========================================

@router.get("/")
def get_examinations(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin"))
):

    examinations = (
        db.query(Examination)
        .options(
            joinedload(Examination.course),
            joinedload(Examination.subject)
        )
        .order_by(
            Examination.exam_date.asc(),
            Examination.start_time.asc()
        )
        .all()
    )

    return [
        {
            "id": exam.id,
            "exam_name": exam.exam_name,
            "semester": exam.semester,
            "course_id": exam.course_id,
            "course_name": exam.course.name,
            "subject_id": exam.subject_id,
            "subject_name": exam.subject.name,
            "exam_date": exam.exam_date,
            "start_time": exam.start_time,
            "end_time": exam.end_time,
            "total_marks": exam.total_marks,
            "passing_marks": exam.passing_marks,
            "room_number": exam.room_number,
            "building_name": exam.course.name
        }
        for exam in examinations
    ]


# ==========================================
# DOWNLOAD EXAMINATION SCHEDULE PDF
# ADMIN ONLY
# ==========================================

@router.get("/pdf")
def download_examination_pdf(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin"))
):

    examinations = (
        db.query(Examination)
        .options(
            joinedload(Examination.course),
            joinedload(Examination.subject)
        )
        .order_by(
            Examination.exam_date.asc(),
            Examination.start_time.asc()
        )
        .all()
    )

    buffer = BytesIO()

    document = SimpleDocTemplate(
        buffer,
        pagesize=landscape(A4),
        rightMargin=25,
        leftMargin=25,
        topMargin=30,
        bottomMargin=30
    )

    styles = getSampleStyleSheet()
    elements = []

    elements.append(
        Paragraph(
            "EXAMINATION SCHEDULE",
            styles["Title"]
        )
    )

    elements.append(Spacer(1, 18))

    table_data = [[
        "Exam",
        "Semester",
        "Course",
        "Subject",
        "Date",
        "Start",
        "End",
        "Room",
        "Total",
        "Passing"
    ]]

    for exam in examinations:

        table_data.append([
            exam.exam_name,
            str(exam.semester),
            exam.course.name,
            exam.subject.name,
            exam.exam_date.strftime("%d-%m-%Y"),
            exam.start_time.strftime("%I:%M %p"),
            exam.end_time.strftime("%I:%M %p"),
            exam.room_number,
            str(exam.total_marks),
            str(exam.passing_marks)
        ])

    table = Table(
        table_data,
        repeatRows=1
    )

    table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#243B53")),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("FONTSIZE", (0, 0), (-1, -1), 8),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.grey),
        ("ALIGN", (0, 0), (-1, -1), "CENTER"),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [
            colors.white,
            colors.HexColor("#F1F5F9")
        ]),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
        ("TOPPADDING", (0, 0), (-1, -1), 8),
    ]))

    elements.append(table)

    document.build(elements)

    buffer.seek(0)

    filename = (
        f"examination_schedule_{datetime.now().strftime('%Y%m%d_%H%M%S')}.pdf"
    )

    return StreamingResponse(
        buffer,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"'
        }
    )


# ==========================================
# TEACHER: GET MY EXAMINATIONS
# TEACHER ONLY
# VIEW ONLY
# ==========================================

@router.get("/teacher/my-exams")
def get_teacher_examinations(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("teacher"))
):

    # FIND ACTIVE TEACHER PROFILE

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

    # FETCH EXAMINATIONS FOR ASSIGNED SUBJECTS
    # ONLY EXAMINATIONS LINKED TO THE CORRECT COURSE-SUBJECT PAIR

    examinations = (
        db.query(Examination)
        .join(Examination.subject)
        .options(
            joinedload(Examination.course),
            joinedload(Examination.subject)
        )
        .filter(
            Examination.subject_id.in_(subject_ids),
            Subject.courses.any(
                Course.id == Examination.course_id
            )
        )
        .order_by(
            Examination.exam_date.asc(),
            Examination.start_time.asc()
        )
        .all()
    )

    # RETURN EXAMINATION DETAILS

    return [
        {
            "id": exam.id,
            "exam_name": exam.exam_name,
            "semester": exam.semester,

            "course_id": exam.course_id,
            "course_name": exam.course.name,

            "subject_id": exam.subject_id,
            "subject_name": exam.subject.name,

            "exam_date": exam.exam_date,
            "start_time": exam.start_time,
            "end_time": exam.end_time,

            "total_marks": exam.total_marks,
            "passing_marks": exam.passing_marks,

            "room_number": exam.room_number,
            "building_name": exam.course.name
        }
        for exam in examinations
    ]


# ==========================================
# GET EXAMINATION BY ID
# ADMIN ONLY
# ==========================================

@router.get("/{examination_id}")
def get_examination(
    examination_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin"))
):

    exam = (
        db.query(Examination)
        .options(
            joinedload(Examination.course),
            joinedload(Examination.subject)
        )
        .filter(
            Examination.id == examination_id
        )
        .first()
    )

    if not exam:

        raise HTTPException(
            status_code=404,
            detail="Examination not found."
        )

    return {
        "id": exam.id,
        "exam_name": exam.exam_name,
        "semester": exam.semester,
        "course_id": exam.course_id,
        "course_name": exam.course.name,
        "subject_id": exam.subject_id,
        "subject_name": exam.subject.name,
        "exam_date": exam.exam_date,
        "start_time": exam.start_time,
        "end_time": exam.end_time,
        "total_marks": exam.total_marks,
        "passing_marks": exam.passing_marks,
        "room_number": exam.room_number,
        "building_name": exam.course.name
    }


# ==========================================
# UPDATE EXAMINATION
# ADMIN ONLY
# ==========================================

@router.put("/{examination_id}")
def update_examination(
    examination_id: int,
    exam_data: ExaminationUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin"))
):

    exam = db.query(Examination).filter(
        Examination.id == examination_id
    ).first()

    if not exam:

        raise HTTPException(
            status_code=404,
            detail="Examination not found."
        )

    update_data = exam_data.model_dump(
        exclude_unset=True
    )

    merged_data = {
        "exam_name": exam.exam_name,
        "semester": exam.semester,
        "course_id": exam.course_id,
        "subject_id": exam.subject_id,
        "exam_date": exam.exam_date,
        "start_time": exam.start_time,
        "end_time": exam.end_time,
        "total_marks": exam.total_marks,
        "passing_marks": exam.passing_marks,
        "room_number": exam.room_number
    }

    merged_data.update(update_data)

    try:

        validated_data = ExaminationCreate.model_validate(
            merged_data
        )

    except Exception as error:

        raise HTTPException(
            status_code=422,
            detail=str(error)
        )

    validate_examination_data(
        db,
        validated_data
    )

    check_duplicate_examination(
        db,
        validated_data,
        exclude_id=examination_id
    )

    # Uses the same corrected room and course checks.
    # Teacher scheduling conflict is not checked.

    check_examination_overlap(
        db,
        validated_data,
        exclude_id=examination_id
    )

    for field, value in update_data.items():
        setattr(exam, field, value)

    try:

        db.commit()

    except IntegrityError:

        db.rollback()

        raise HTTPException(
            status_code=400,
            detail=(
                "This examination already exists or "
                "violates a database constraint."
            )
        )

    db.refresh(exam)

    return {
        "message": "Examination updated successfully."
    }


# ==========================================
# PERMANENTLY DELETE EXAMINATION
# ADMIN ONLY
# ==========================================

@router.delete("/{examination_id}")
def delete_examination(
    examination_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin"))
):

    exam = db.query(Examination).filter(
        Examination.id == examination_id
    ).first()

    if not exam:

        raise HTTPException(
            status_code=404,
            detail="Examination not found."
        )

    deleted_exam_name = exam.exam_name

    try:

        db.delete(exam)
        db.commit()

        return {
            "message": "Examination permanently deleted successfully.",
            "deleted_examination": deleted_exam_name
        }

    except IntegrityError:

        db.rollback()

        raise HTTPException(
            status_code=400,
            detail=(
                "Unable to delete this examination because "
                "it has linked records."
            )
        )

    except Exception:

        db.rollback()

        raise HTTPException(
            status_code=500,
            detail="Unable to permanently delete examination."
        )
