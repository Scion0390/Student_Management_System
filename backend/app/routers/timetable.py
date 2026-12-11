
from datetime import datetime, timedelta
from io import BytesIO

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import StreamingResponse

from sqlalchemy.orm import Session, joinedload, selectinload
from sqlalchemy.exc import IntegrityError

from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import mm
from reportlab.platypus import (
    SimpleDocTemplate,
    Paragraph,
    Spacer,
    Table,
    TableStyle
)

from app.database.connection import get_db

from app.models.timetable import Timetable
from app.models.course import Course
from app.models.subject import Subject
from app.models.teacher import Teacher
from app.models.user import User

from app.schemas.timetable import TimetableCreate, TimetableUpdate
from app.utils.dependencies import require_roles

# Automatic notification service
from app.utils.notification_service import notify_teacher


router = APIRouter(
    prefix="/timetable",
    tags=["Timetable Management"]
)


# ==========================================
# CONSTANTS
# ==========================================

ALLOWED_START_TIMES = {
    datetime.strptime("09:00", "%H:%M").time(),
    datetime.strptime("10:00", "%H:%M").time(),
    datetime.strptime("11:00", "%H:%M").time(),
    datetime.strptime("13:00", "%H:%M").time(),
    datetime.strptime("14:00", "%H:%M").time(),
}

ALLOWED_DAYS = [
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday"
]

ALLOWED_ROOMS = ["101", "102", "103"]

ALLOWED_LECTURES = [1, 2, 3, 4, 5]


# ==========================================
# NOTIFICATION HELPER
# ==========================================

def send_timetable_notification(
    db: Session,
    teacher_id: int,
    title: str,
    message: str
):
    """
    Add a timetable notification for a teacher.

    The caller commits the notification together with
    the corresponding timetable operation.
    """

    return notify_teacher(
        db=db,
        teacher_id=teacher_id,
        title=title,
        message=message,
        notification_type="Timetable"
    )


def get_timetable_description(
    course_name,
    subject_name,
    day_of_week,
    start_time,
    room
):
    """Create a readable timetable description."""

    formatted_time = (
        start_time.strftime("%I:%M %p")
        if hasattr(start_time, "strftime")
        else str(start_time)
    )

    return (
        f"{subject_name} for {course_name} "
        f"on {day_of_week} at {formatted_time}, "
        f"Room {room}."
    )


# ==========================================
# RESPONSE FORMATTER
# ==========================================

def format_timetable(entry: Timetable):

    teacher_name = None
    teacher_email = None
    employee_id = None

    if entry.teacher and entry.teacher.user:
        teacher_name = entry.teacher.user.name
        teacher_email = entry.teacher.user.email
        employee_id = entry.teacher.employee_id

    return {
        "id": entry.id,

        "lecture_number": entry.lecture_number,

        "day_of_week": entry.day_of_week,
        "start_time": entry.start_time,
        "end_time": entry.end_time,

        "course_id": entry.course_id,
        "course_name": entry.course.name if entry.course else None,

        "subject_id": entry.subject_id,
        "subject_name": entry.subject.name if entry.subject else None,

        "teacher_id": entry.teacher_id,
        "teacher_name": teacher_name,
        "teacher_email": teacher_email,
        "employee_id": employee_id,

        "building": entry.building,
        "room": entry.room,

        "is_active": entry.is_active,

        "created_at": entry.created_at
    }


# ==========================================
# LOAD TIMETABLE RELATIONSHIPS
# ==========================================

def load_timetable_query(db: Session):

    return db.query(Timetable).options(
        joinedload(Timetable.course),
        joinedload(Timetable.subject),
        joinedload(Timetable.teacher).joinedload(Teacher.user)
    )


# ==========================================
# VALIDATE RELATED RECORDS
# ==========================================

def validate_timetable_records(
    db: Session,
    course_id: int,
    subject_id: int,
    teacher_id: int
):

    course = db.query(Course).filter(
        Course.id == course_id,
        Course.is_active == True
    ).first()

    if not course:
        raise HTTPException(
            status_code=404,
            detail="Active course not found"
        )

    subject = db.query(Subject).options(
        selectinload(Subject.courses)
    ).filter(
        Subject.id == subject_id,
        Subject.is_active == True
    ).first()

    if not subject:
        raise HTTPException(
            status_code=404,
            detail="Active subject not found"
        )

    assigned_course_ids = {
        assigned_course.id
        for assigned_course in subject.courses
    }

    if course.id not in assigned_course_ids:
        raise HTTPException(
            status_code=400,
            detail="Selected subject does not belong to this course"
        )

    teacher = db.query(Teacher).options(
        joinedload(Teacher.user)
    ).filter(
        Teacher.id == teacher_id,
        Teacher.is_active == True
    ).first()

    if not teacher:
        raise HTTPException(
            status_code=404,
            detail="Active teacher not found"
        )

    if not teacher.user or not teacher.user.is_active:
        raise HTTPException(
            status_code=400,
            detail="Teacher account is inactive"
        )

    assigned_subject_ids = {
        item.id for item in teacher.subjects
    }

    if subject.id not in assigned_subject_ids:
        raise HTTPException(
            status_code=400,
            detail="This teacher is not assigned to the selected subject"
        )

    return course, subject, teacher


# ==========================================
# VALIDATE LECTURE NUMBER
# ==========================================

def validate_lecture_number(lecture_number: int):

    if lecture_number not in ALLOWED_LECTURES:
        raise HTTPException(
            status_code=400,
            detail=f"Lecture number must be one of {ALLOWED_LECTURES}"
        )


# ==========================================
# VALIDATE DAY, TIME AND ROOM
# ==========================================

def validate_schedule(
    day_of_week: str,
    start_time,
    room: str
):

    if day_of_week not in ALLOWED_DAYS:
        raise HTTPException(
            status_code=400,
            detail="Timetable is allowed only Monday to Friday"
        )

    if start_time not in ALLOWED_START_TIMES:
        raise HTTPException(
            status_code=400,
            detail="Invalid time slot. Allowed slots are 9 AM, 10 AM, 11 AM, 1 PM and 2 PM"
        )

    if room not in ALLOWED_ROOMS:
        raise HTTPException(
            status_code=400,
            detail="Room must be 101, 102 or 103"
        )

    return (
        datetime.combine(datetime.today().date(), start_time)
        + timedelta(hours=1)
    ).time()


# ==========================================
# CHECK SCHEDULE CONFLICTS
# ==========================================

def check_schedule_conflicts(
    db: Session,
    day_of_week: str,
    start_time,
    end_time,
    course_id: int,
    teacher_id: int,
    building: str,
    room: str,
    exclude_id: int = None
):

    query = db.query(Timetable).filter(
        Timetable.day_of_week == day_of_week,
        Timetable.is_active == True,
        Timetable.start_time < end_time,
        Timetable.end_time > start_time
    )

    if exclude_id is not None:
        query = query.filter(
            Timetable.id != exclude_id
        )

    conflicts = query.all()

    for existing in conflicts:

        if existing.teacher_id == teacher_id:
            raise HTTPException(
                status_code=409,
                detail="Teacher already has a class during this time slot"
            )

        if (
            existing.building == building
            and existing.room == room
        ):
            raise HTTPException(
                status_code=409,
                detail="This room is already booked during this time slot"
            )

        if existing.course_id == course_id:
            raise HTTPException(
                status_code=409,
                detail="This course already has a class during this time slot"
            )


# ==========================================
# CREATE TIMETABLE
# ==========================================

@router.post(
    "/",
    status_code=status.HTTP_201_CREATED
)
def create_timetable(
    data: TimetableCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin"))
):

    validate_lecture_number(data.lecture_number)

    course, subject, teacher = validate_timetable_records(
        db,
        data.course_id,
        data.subject_id,
        data.teacher_id
    )

    end_time = validate_schedule(
        data.day_of_week,
        data.start_time,
        data.room
    )

    building_name = course.name

    check_schedule_conflicts(
        db=db,
        day_of_week=data.day_of_week,
        start_time=data.start_time,
        end_time=end_time,
        course_id=course.id,
        teacher_id=teacher.id,
        building=building_name,
        room=data.room
    )

    timetable = Timetable(
        lecture_number=data.lecture_number,
        day_of_week=data.day_of_week,
        start_time=data.start_time,
        end_time=end_time,
        course_id=course.id,
        subject_id=subject.id,
        teacher_id=teacher.id,
        building=building_name,
        room=data.room
    )

    try:

        db.add(timetable)

        # Automatic notification for the assigned teacher
        timetable_description = get_timetable_description(
            course.name,
            subject.name,
            data.day_of_week,
            data.start_time,
            data.room
        )

        send_timetable_notification(
            db=db,
            teacher_id=teacher.id,
            title="New Timetable Assignment",
            message=(
                "A new lecture has been added to your timetable: "
                f"{timetable_description}"
            )
        )

        # Save timetable and notification together
        db.commit()
        db.refresh(timetable)

    except IntegrityError:
        db.rollback()

        raise HTTPException(
            status_code=400,
            detail="Unable to create timetable entry. Please check the submitted information."
        )

    except Exception:
        db.rollback()
        raise

    saved_entry = load_timetable_query(db).filter(
        Timetable.id == timetable.id
    ).first()

    return {
        "message": "Timetable created successfully",
        "timetable": format_timetable(saved_entry)
    }


# ==========================================
# GET ALL TIMETABLE ENTRIES - ADMIN
# ==========================================

@router.get("/")
def get_all_timetable(
    course_id: int = None,
    day_of_week: str = None,
    sort_by: str = "time",
    sort_order: str = "asc",
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin"))
):

    query = load_timetable_query(db)

    if course_id is not None:
        query = query.filter(
            Timetable.course_id == course_id
        )

    if day_of_week:

        if day_of_week not in ALLOWED_DAYS:
            raise HTTPException(
                status_code=400,
                detail="Invalid day filter"
            )

        query = query.filter(
            Timetable.day_of_week == day_of_week
        )

    sort_columns = {
        "time": Timetable.start_time,
        "day": Timetable.day_of_week,
        "course": Timetable.course_id,
        "teacher": Timetable.teacher_id,
        "lecture": Timetable.lecture_number
    }

    if sort_by not in sort_columns:
        raise HTTPException(
            status_code=400,
            detail="Invalid sort option"
        )

    if sort_order not in ["asc", "desc"]:
        raise HTTPException(
            status_code=400,
            detail="Sort order must be asc or desc"
        )

    sort_column = sort_columns[sort_by]

    if sort_order == "desc":
        query = query.order_by(sort_column.desc())
    else:
        query = query.order_by(sort_column.asc())

    if sort_by != "time":
        query = query.order_by(Timetable.start_time.asc())

    entries = query.all()

    return [
        format_timetable(entry)
        for entry in entries
    ]


# ==========================================
# TEACHER'S OWN TIMETABLE
# ==========================================

@router.get("/teacher/my")
def get_my_timetable(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("teacher"))
):

    teacher = db.query(Teacher).filter(
        Teacher.user_id == current_user.id,
        Teacher.is_active == True
    ).first()

    if not teacher:
        raise HTTPException(
            status_code=404,
            detail="Teacher profile not found"
        )

    entries = load_timetable_query(db).filter(
        Timetable.teacher_id == teacher.id,
        Timetable.is_active == True
    ).order_by(
        Timetable.day_of_week,
        Timetable.start_time
    ).all()

    return [
        format_timetable(entry)
        for entry in entries
    ]


# ==========================================
# GET SINGLE TIMETABLE ENTRY - ADMIN
# ==========================================

@router.get("/{timetable_id}")
def get_timetable(
    timetable_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin"))
):

    entry = load_timetable_query(db).filter(
        Timetable.id == timetable_id
    ).first()

    if not entry:
        raise HTTPException(
            status_code=404,
            detail="Timetable entry not found"
        )

    return format_timetable(entry)


# ==========================================
# UPDATE TIMETABLE
# ==========================================

@router.put("/{timetable_id}")
def update_timetable(
    timetable_id: int,
    data: TimetableUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin"))
):

    entry = db.query(Timetable).filter(
        Timetable.id == timetable_id
    ).first()

    if not entry:
        raise HTTPException(
            status_code=404,
            detail="Timetable entry not found"
        )

    # Save previous assignment details before updating
    old_teacher_id = entry.teacher_id

    old_course_name = (
        entry.course.name if entry.course else "Unknown course"
    )

    old_subject_name = (
        entry.subject.name if entry.subject else "Unknown subject"
    )

    old_day = entry.day_of_week
    old_start_time = entry.start_time
    old_room = entry.room

    update_data = data.model_dump(
        exclude_unset=True
    )

    lecture_number = update_data.get(
        "lecture_number",
        entry.lecture_number
    )

    day_of_week = update_data.get(
        "day_of_week",
        entry.day_of_week
    )

    start_time = update_data.get(
        "start_time",
        entry.start_time
    )

    course_id = update_data.get(
        "course_id",
        entry.course_id
    )

    subject_id = update_data.get(
        "subject_id",
        entry.subject_id
    )

    teacher_id = update_data.get(
        "teacher_id",
        entry.teacher_id
    )

    room = update_data.get(
        "room",
        entry.room
    )

    validate_lecture_number(lecture_number)

    course, subject, teacher = validate_timetable_records(
        db,
        course_id,
        subject_id,
        teacher_id
    )

    end_time = validate_schedule(
        day_of_week,
        start_time,
        room
    )

    building_name = course.name

    check_schedule_conflicts(
        db=db,
        day_of_week=day_of_week,
        start_time=start_time,
        end_time=end_time,
        course_id=course.id,
        teacher_id=teacher.id,
        building=building_name,
        room=room,
        exclude_id=entry.id
    )

    entry.lecture_number = lecture_number
    entry.day_of_week = day_of_week
    entry.start_time = start_time
    entry.end_time = end_time
    entry.course_id = course.id
    entry.subject_id = subject.id
    entry.teacher_id = teacher.id
    entry.building = building_name
    entry.room = room

    try:

        # Notify the previous teacher if assignment changed
        if old_teacher_id != teacher.id:

            old_description = get_timetable_description(
                old_course_name,
                old_subject_name,
                old_day,
                old_start_time,
                old_room
            )

            send_timetable_notification(
                db=db,
                teacher_id=old_teacher_id,
                title="Timetable Assignment Reassigned",
                message=(
                    "Your previous timetable assignment has been "
                    f"reassigned to another teacher: {old_description}"
                )
            )

        # Notify the newly assigned teacher or current teacher
        updated_description = get_timetable_description(
            course.name,
            subject.name,
            day_of_week,
            start_time,
            room
        )

        send_timetable_notification(
            db=db,
            teacher_id=teacher.id,
            title="Timetable Updated",
            message=(
                "Your timetable has been updated: "
                f"{updated_description}"
            )
        )

        # Save timetable update and notifications together
        db.commit()
        db.refresh(entry)

    except IntegrityError:
        db.rollback()

        raise HTTPException(
            status_code=400,
            detail="Unable to update timetable entry."
        )

    except Exception:
        db.rollback()
        raise

    updated_entry = load_timetable_query(db).filter(
        Timetable.id == entry.id
    ).first()

    return {
        "message": "Timetable updated successfully",
        "timetable": format_timetable(updated_entry)
    }


# ==========================================
# PERMANENTLY DELETE TIMETABLE ENTRY
# ==========================================

@router.delete("/{timetable_id}")
def delete_timetable(
    timetable_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin"))
):

    entry = db.query(Timetable).filter(
        Timetable.id == timetable_id
    ).first()

    if not entry:
        raise HTTPException(
            status_code=404,
            detail="Timetable entry not found"
        )

    entry_details = (
        f"Lecture {entry.lecture_number}, "
        f"{entry.day_of_week}, "
        f"{entry.start_time.strftime('%I:%M %p')}, "
        f"Room {entry.room}"
    )

    course_name = (
        entry.course.name if entry.course else "Unknown course"
    )

    subject_name = (
        entry.subject.name if entry.subject else "Unknown subject"
    )

    # Prepare description separately.
    # This avoids the Python 3.11 f-string syntax error.
    timetable_description = get_timetable_description(
        course_name,
        subject_name,
        entry.day_of_week,
        entry.start_time,
        entry.room
    )

    try:

        # Notify the assigned teacher before deleting the entry
        send_timetable_notification(
            db=db,
            teacher_id=entry.teacher_id,
            title="Timetable Lecture Cancelled",
            message=(
                "Your timetable assignment has been cancelled: "
                f"{timetable_description}"
            )
        )

        db.delete(entry)
        db.commit()

        return {
            "message": "Timetable entry permanently deleted successfully",
            "deleted_entry": entry_details
        }

    except IntegrityError:
        db.rollback()

        raise HTTPException(
            status_code=400,
            detail="Unable to delete timetable entry because it has linked attendance records."
        )

    except Exception:
        db.rollback()

        raise HTTPException(
            status_code=500,
            detail="Unable to permanently delete timetable entry."
        )


# ==========================================
# EXPORT COURSE TIMETABLE AS PDF
# ==========================================

@router.get("/reports/course/{course_id}/pdf")
def export_course_timetable_pdf(
    course_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin"))
):

    course = db.query(Course).filter(
        Course.id == course_id
    ).first()

    if not course:
        raise HTTPException(
            status_code=404,
            detail="Course not found"
        )

    entries = load_timetable_query(db).filter(
        Timetable.course_id == course_id
    ).all()

    if not entries:
        raise HTTPException(
            status_code=404,
            detail="No timetable entries found for this course"
        )

    day_order = {
        day: index
        for index, day in enumerate(ALLOWED_DAYS)
    }

    entries.sort(
        key=lambda item: (
            day_order.get(item.day_of_week, 99),
            item.start_time
        )
    )

    buffer = BytesIO()

    document = SimpleDocTemplate(
        buffer,
        pagesize=landscape(A4),
        rightMargin=15 * mm,
        leftMargin=15 * mm,
        topMargin=15 * mm,
        bottomMargin=15 * mm
    )

    styles = getSampleStyleSheet()

    title_style = ParagraphStyle(
        "TimetableTitle",
        parent=styles["Title"],
        alignment=TA_CENTER,
        fontSize=18,
        spaceAfter=8
    )

    subtitle_style = ParagraphStyle(
        "TimetableSubtitle",
        parent=styles["Normal"],
        alignment=TA_CENTER,
        fontSize=10,
        spaceAfter=15
    )

    story = [
        Paragraph("COURSE TIMETABLE", title_style),
        Paragraph(
            f"Course: {course.name} ({course.code})",
            subtitle_style
        ),
        Spacer(1, 5 * mm)
    ]

    table_data = [[
        "Lecture",
        "Day",
        "Time",
        "Subject",
        "Teacher",
        "Building",
        "Room"
    ]]

    for entry in entries:

        teacher_name = (
            entry.teacher.user.name
            if entry.teacher and entry.teacher.user
            else "N/A"
        )

        subject_name = (
            entry.subject.name
            if entry.subject
            else "N/A"
        )

        time_text = (
            f"{entry.start_time.strftime('%I:%M %p')} - "
            f"{entry.end_time.strftime('%I:%M %p')}"
        )

        table_data.append([
            str(entry.lecture_number),
            entry.day_of_week,
            time_text,
            subject_name,
            teacher_name,
            entry.building,
            entry.room
        ])

    timetable_table = Table(
        table_data,
        repeatRows=1,
        colWidths=[
            20 * mm,
            25 * mm,
            38 * mm,
            50 * mm,
            50 * mm,
            40 * mm,
            20 * mm
        ]
    )

    timetable_table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#243B53")),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("FONTSIZE", (0, 0), (-1, -1), 9),
        ("ALIGN", (0, 0), (-1, -1), "CENTER"),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#CBD5E1")),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [
            colors.white,
            colors.HexColor("#F1F5F9")
        ]),
        ("TOPPADDING", (0, 0), (-1, -1), 9),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 9)
    ]))

    story.append(timetable_table)

    document.build(story)

    buffer.seek(0)

    filename = f"timetable_course_{course_id}.pdf"

    return StreamingResponse(
        buffer,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"'
        }
    )
