from datetime import date, datetime, time
from io import BytesIO
from typing import Optional
from urllib.parse import quote
from zoneinfo import ZoneInfo

from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    Query
)
from fastapi.responses import StreamingResponse

from sqlalchemy import func
from sqlalchemy.orm import Session, joinedload

from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.platypus import (
    SimpleDocTemplate,
    Paragraph,
    Spacer,
    Table,
    TableStyle
)

from app.database.connection import get_db
from app.models.teacher import Teacher
from app.models.teacher_attendance import TeacherAttendance
from app.utils.dependencies import require_roles


router = APIRouter(
    prefix="/attendance-reports",
    tags=["Teacher Attendance Reports"]
)


# ==========================================
# ATTENDANCE SUMMARY
# ==========================================

@router.get("/summary")
def get_attendance_summary(
    db: Session = Depends(get_db),
    current_user=Depends(require_roles("admin"))
):

    timezone = ZoneInfo("Asia/Kolkata")

    now = datetime.now(timezone)
    today = now.date()

    # Get all teachers
    teachers = (
        db.query(Teacher)
        .options(joinedload(Teacher.user))
        .order_by(Teacher.id.desc())
        .all()
    )

    # Get all-time attendance counts
    attendance_counts = (
        db.query(
            TeacherAttendance.teacher_id,
            TeacherAttendance.status,
            func.count(TeacherAttendance.id)
        )
        .group_by(
            TeacherAttendance.teacher_id,
            TeacherAttendance.status
        )
        .all()
    )

    counts = {}

    for teacher_id, status_value, total in attendance_counts:

        if teacher_id not in counts:
            counts[teacher_id] = {
                "present": 0,
                "absent": 0,
                "late": 0
            }

        status_name = status_value.lower()

        if status_name in counts[teacher_id]:
            counts[teacher_id][status_name] = total

    # Get today's attendance records
    today_records = (
        db.query(TeacherAttendance)
        .filter(
            TeacherAttendance.attendance_date == today
        )
        .all()
    )

    today_status = {
        record.teacher_id: record
        for record in today_records
    }

    result = []

    for teacher in teachers:

        teacher_counts = counts.get(
            teacher.id,
            {
                "present": 0,
                "absent": 0,
                "late": 0
            }
        )

        record = today_status.get(teacher.id)

        # Determine today's status
        if record:

            status_value = record.status.capitalize()

        elif now.time().replace(tzinfo=None) < time(15, 0):

            status_value = "Pending"

        else:

            status_value = "Absent"

        result.append({
            "id": teacher.id,
            "name": teacher.user.name,
            "employee_id": teacher.employee_id,
            "email": teacher.user.email,
            "is_active": teacher.is_active,

            "present": teacher_counts["present"],
            "absent": teacher_counts["absent"],
            "late": teacher_counts["late"],

            "today_status": status_value,

            "today_login_time": (
                record.login_time.strftime("%I:%M %p")
                if record and record.login_time
                else None
            )
        })

    return {
        "date": today.isoformat(),
        "total_teachers": len(result),
        "teachers": result
    }


# ==========================================
# PDF GENERATION
# ==========================================

def generate_attendance_pdf(
    teachers,
    attendance_by_teacher,
    start_date: date,
    end_date: date
):

    buffer = BytesIO()

    document = SimpleDocTemplate(
        buffer,
        pagesize=landscape(A4),
        rightMargin=30,
        leftMargin=30,
        topMargin=30,
        bottomMargin=30
    )

    styles = getSampleStyleSheet()

    title_style = ParagraphStyle(
        "ReportTitle",
        parent=styles["Title"],
        alignment=TA_CENTER,
        fontSize=18,
        spaceAfter=10
    )

    subtitle_style = ParagraphStyle(
        "ReportSubtitle",
        parent=styles["Normal"],
        alignment=TA_CENTER,
        fontSize=10,
        spaceAfter=15
    )

    heading_style = ParagraphStyle(
        "TeacherHeading",
        parent=styles["Heading2"],
        fontSize=12,
        spaceBefore=12,
        spaceAfter=8
    )

    elements = []

    # Report heading
    elements.append(
        Paragraph(
            "TEACHER ATTENDANCE REPORT",
            title_style
        )
    )

    elements.append(
        Paragraph(
            f"Period: {start_date.strftime('%d-%m-%Y')} "
            f"to {end_date.strftime('%d-%m-%Y')}",
            subtitle_style
        )
    )

    grand_present = 0
    grand_late = 0
    grand_absent = 0

    # ==========================================
    # TEACHER-WISE REPORT
    # ==========================================

    for teacher in teachers:

        user = teacher.user

        records = attendance_by_teacher.get(
            teacher.id,
            []
        )

        present = sum(
            1 for record in records
            if record.status.lower() == "present"
        )

        late = sum(
            1 for record in records
            if record.status.lower() == "late"
        )

        absent = sum(
            1 for record in records
            if record.status.lower() == "absent"
        )

        grand_present += present
        grand_late += late
        grand_absent += absent

        # Teacher information
        elements.append(
            Paragraph(
                f"Teacher: {user.name} | "
                f"Employee ID: {teacher.employee_id} | "
                f"Email: {user.email}",
                heading_style
            )
        )

        # Summary
        summary_data = [
            ["Present", "Late", "Absent", "Total Records"],
            [
                str(present),
                str(late),
                str(absent),
                str(len(records))
            ]
        ]

        summary_table = Table(
            summary_data,
            colWidths=[120, 120, 120, 140]
        )

        summary_table.setStyle(
            TableStyle([
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#263B5A")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("ALIGN", (0, 0), (-1, -1), "CENTER"),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.grey),
                ("PADDING", (0, 0), (-1, -1), 7),
                ("BACKGROUND", (0, 1), (-1, 1), colors.whitesmoke),
            ])
        )

        elements.append(summary_table)
        elements.append(Spacer(1, 10))

        # Attendance details
        table_data = [
            [
                "Date",
                "Login Time",
                "Status",
                "Remarks"
            ]
        ]

        for record in records:

            table_data.append([
                record.attendance_date.strftime("%d-%m-%Y"),

                record.login_time.strftime("%I:%M:%S %p")
                if record.login_time else "-",

                record.status,

                record.remarks or "-"
            ])

        if len(table_data) == 1:

            table_data.append([
                "No attendance records",
                "-",
                "-",
                "-"
            ])

        attendance_table = Table(
            table_data,
            colWidths=[110, 130, 100, 260],
            repeatRows=1
        )

        attendance_table.setStyle(
            TableStyle([
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#263B5A")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.grey),
                ("ALIGN", (0, 0), (-1, -1), "CENTER"),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("PADDING", (0, 0), (-1, -1), 6),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [
                    colors.white,
                    colors.whitesmoke
                ]),
            ])
        )

        elements.append(attendance_table)
        elements.append(Spacer(1, 20))

    # ==========================================
    # OVERALL SUMMARY
    # ==========================================

    elements.append(
        Paragraph(
            "OVERALL ATTENDANCE SUMMARY",
            heading_style
        )
    )

    overall_data = [
        ["Present", "Late", "Absent", "Total Attendance Records"],
        [
            str(grand_present),
            str(grand_late),
            str(grand_absent),
            str(grand_present + grand_late + grand_absent)
        ]
    ]

    overall_table = Table(
        overall_data,
        colWidths=[140, 140, 140, 180]
    )

    overall_table.setStyle(
        TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#263B5A")),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            ("GRID", (0, 0), (-1, -1), 0.5, colors.grey),
            ("ALIGN", (0, 0), (-1, -1), "CENTER"),
            ("PADDING", (0, 0), (-1, -1), 8),
        ])
    )

    elements.append(overall_table)

    document.build(elements)

    buffer.seek(0)

    return buffer


# ==========================================
# DOWNLOAD ATTENDANCE PDF
# ==========================================

@router.get("/pdf")
def download_attendance_report(

    start_date: date = Query(...),

    end_date: date = Query(...),

    teacher_id: Optional[int] = Query(default=None, gt=0),

    db: Session = Depends(get_db),

    current_user=Depends(require_roles("admin"))

):

    # Validate dates
    if start_date > end_date:

        raise HTTPException(
            status_code=400,
            detail="Start date cannot be after end date"
        )

    # Get teachers
    query = db.query(Teacher).options(
        joinedload(Teacher.user)
    )

    if teacher_id is not None:

        query = query.filter(
            Teacher.id == teacher_id
        )

    teachers = query.order_by(
        Teacher.id
    ).all()

    if teacher_id is not None and not teachers:

        raise HTTPException(
            status_code=404,
            detail="Teacher not found"
        )

    # Get attendance records within selected date range
    teacher_ids = [
        teacher.id
        for teacher in teachers
    ]

    attendance_records = (
        db.query(TeacherAttendance)
        .filter(
            TeacherAttendance.teacher_id.in_(teacher_ids),
            TeacherAttendance.attendance_date >= start_date,
            TeacherAttendance.attendance_date <= end_date
        )
        .order_by(
            TeacherAttendance.attendance_date
        )
        .all()
    ) if teacher_ids else []

    # Group records by teacher
    attendance_by_teacher = {}

    for record in attendance_records:

        attendance_by_teacher.setdefault(
            record.teacher_id,
            []
        ).append(record)

    # Generate PDF
    pdf_buffer = generate_attendance_pdf(
        teachers,
        attendance_by_teacher,
        start_date,
        end_date
    )

    # Filename
    filename = "teacher_attendance_report.pdf"

    return StreamingResponse(
        pdf_buffer,
        media_type="application/pdf",
        headers={
            "Content-Disposition": (
                f"attachment; filename={filename}; "
                f"filename*=UTF-8''{quote(filename)}"
            )
        }
    )