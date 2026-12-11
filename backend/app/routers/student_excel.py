from io import BytesIO
from datetime import date, datetime
from decimal import Decimal
from pathlib import Path

from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    UploadFile,
    File,
    Query
)
from fastapi.responses import StreamingResponse

from sqlalchemy.orm import Session, joinedload
from pydantic import ValidationError
from openpyxl import Workbook, load_workbook
from openpyxl.styles import Font, PatternFill, Alignment

from app.database.connection import get_db
from app.models.student import Student
from app.models.course import Course
from app.models.user import User

from app.schemas.student import StudentCreate

from app.utils.dependencies import require_roles

# Reuse existing student creation logic.
from app.routers.students import create_student


router = APIRouter(
    prefix="/students-excel",
    tags=["Student Excel Import / Export"]
)

MAX_FILE_SIZE = 10 * 1024 * 1024


# ==========================================
# EXCEL STYLING
# ==========================================

def style_header(sheet):

    for cell in sheet[1]:

        cell.font = Font(
            bold=True,
            color="FFFFFF"
        )

        cell.fill = PatternFill(
            start_color="2563EB",
            end_color="2563EB",
            fill_type="solid"
        )

        cell.alignment = Alignment(
            horizontal="center"
        )

    sheet.freeze_panes = "A2"
    sheet.auto_filter.ref = sheet.dimensions


# ==========================================
# EXPORT STUDENTS TO EXCEL
# ==========================================

@router.get("/export")
def export_students_excel(
    period: str = Query(
        ...,
        pattern="^(monthly|semester|yearly|custom)$"
    ),

    course_id: int | None = Query(default=None),

    year: int | None = Query(default=None),

    month: int | None = Query(default=None, ge=1, le=12),

    semester: int | None = Query(default=None, ge=1, le=2),

    start_date: date | None = Query(default=None),

    end_date: date | None = Query(default=None),

    db: Session = Depends(get_db),

    current_user: User = Depends(require_roles("admin"))
):

    today = date.today()

    # Determine export date range.

    if period == "monthly":

        if year is None or month is None:
            raise HTTPException(
                status_code=400,
                detail="Year and month are required"
            )

        start = date(year, month, 1)

        if month == 12:
            end = date(year + 1, 1, 1)
        else:
            end = date(year, month + 1, 1)

        end = date.fromordinal(end.toordinal() - 1)

    elif period == "semester":

        if year is None or semester is None:
            raise HTTPException(
                status_code=400,
                detail="Year and semester are required"
            )

        if semester == 1:
            start = date(year, 1, 1)
            end = date(year, 6, 30)
        else:
            start = date(year, 7, 1)
            end = date(year, 12, 31)

    elif period == "yearly":

        if year is None:
            raise HTTPException(
                status_code=400,
                detail="Year is required"
            )

        start = date(year, 1, 1)
        end = date(year, 12, 31)

    else:

        if not start_date or not end_date:
            raise HTTPException(
                status_code=400,
                detail="Start date and end date are required"
            )

        if start_date > end_date:
            raise HTTPException(
                status_code=400,
                detail="Start date cannot be after end date"
            )

        start = start_date
        end = end_date

    # Query active students.

    query = db.query(Student).options(
        joinedload(Student.course),
        joinedload(Student.subjects)
    ).filter(
        Student.is_active == True,
        Student.created_at >= datetime.combine(
            start,
            datetime.min.time()
        ),
        Student.created_at < datetime.combine(
            date.fromordinal(end.toordinal() + 1),
            datetime.min.time()
        )
    )

    if course_id is not None:

        query = query.filter(
            Student.course_id == course_id
        )

    students = query.order_by(
        Student.created_at.asc()
    ).all()

    # Create workbook.

    workbook = Workbook()
    sheet = workbook.active
    sheet.title = "Students"

    headers = [
        "Student ID",
        "UUID",
        "Name",
        "Father Name",
        "Mother Name",
        "Age",
        "Email",
        "Phone",
        "Address",
        "Course",
        "Course Code",
        "Subjects",
        "Admission Amount",
        "Admission Date",
        "Status"
    ]

    sheet.append(headers)

    for student in students:

        subject_names = ", ".join(
            subject.name for subject in student.subjects
        )

        sheet.append([
            student.id,
            student.uuid,
            student.name,
            student.father_name,
            student.mother_name,
            student.age,
            student.email,
            student.phone,
            student.address,
            student.course.name if student.course else "",
            student.course.code if student.course else "",
            subject_names,
            float(student.admission_amount),
            student.created_at.strftime("%Y-%m-%d")
            if student.created_at else "",
            "Active" if student.is_active else "Inactive"
        ])

    style_header(sheet)

    # Set column widths.

    widths = {
        "A": 12,
        "B": 38,
        "C": 22,
        "D": 22,
        "E": 22,
        "F": 10,
        "G": 30,
        "H": 18,
        "I": 35,
        "J": 25,
        "K": 18,
        "L": 35,
        "M": 20,
        "N": 18,
        "O": 15
    }

    for column, width in widths.items():
        sheet.column_dimensions[column].width = width

    output = BytesIO()
    workbook.save(output)
    output.seek(0)

    filename = f"students_{period}_{start}_{end}.xlsx"

    return StreamingResponse(
        output,
        media_type=(
            "application/vnd.openxmlformats-officedocument."
            "spreadsheetml.sheet"
        ),
        headers={
            "Content-Disposition": (
                f'attachment; filename="{filename}"'
            )
        }
    )


# ==========================================
# IMPORT STUDENTS FROM EXCEL
# ==========================================

@router.post("/import")
def import_students_excel(
    course_id: int = Query(..., gt=0),

    file: UploadFile = File(...),

    db: Session = Depends(get_db),

    current_user: User = Depends(require_roles("admin"))
):

    try:

        # Validate file extension.

        extension = Path(file.filename or "").suffix.lower()

        if extension not in [".xlsx"]:
            raise HTTPException(
                status_code=400,
                detail="Only .xlsx Excel files are allowed"
            )

        # Read uploaded file.

        file_data = file.file.read(MAX_FILE_SIZE + 1)

        if not file_data:
            raise HTTPException(
                status_code=400,
                detail="Please select an Excel file"
            )

        if len(file_data) > MAX_FILE_SIZE:
            raise HTTPException(
                status_code=400,
                detail="Excel file must not exceed 10 MB"
            )

        # Validate selected course.

        course = db.query(Course).filter(
            Course.id == course_id
        ).with_for_update().first()

        if not course:
            raise HTTPException(
                status_code=404,
                detail="Course not found"
            )

        if not course.is_active:
            raise HTTPException(
                status_code=400,
                detail="Selected course is inactive"
            )

        # Open workbook.

        try:

            workbook = load_workbook(
                BytesIO(file_data),
                read_only=True,
                data_only=True
            )

        except Exception:

            raise HTTPException(
                status_code=400,
                detail="Invalid or damaged Excel file"
            )

        sheet = workbook.active

        rows = sheet.iter_rows(
            values_only=True
        )

        headers = next(rows, None)

        if not headers:
            raise HTTPException(
                status_code=400,
                detail="Excel file is empty"
            )

        # Normalize column names.

        headers = [
            str(value).strip().lower()
            if value is not None else ""
            for value in headers
        ]

        required_columns = [
            "name",
            "father_name",
            "mother_name",
            "age",
            "email",
            "phone",
            "address",
            "admission_amount",
            "payment_mode"
        ]

        missing_columns = [
            column
            for column in required_columns
            if column not in headers
        ]

        if missing_columns:

            raise HTTPException(
                status_code=400,
                detail=(
                    "Missing Excel columns: "
                    + ", ".join(missing_columns)
                )
            )

        column_indexes = {
            name: headers.index(name)
            for name in headers
        }

        imported = 0
        failed = []

        # Process rows individually.
        # Existing create_student() handles fees, installments,
        # payments, seat validation and activity logging.

        for row_number, row in enumerate(rows, start=2):

            if not row or all(
                value is None or str(value).strip() == ""
                for value in row
            ):
                continue

            try:

                def get_value(column):

                    index = column_indexes[column]

                    if index >= len(row):
                        return None

                    return row[index]

                subject_value = get_value("subject_ids") if (
                    "subject_ids" in column_indexes
                ) else None

                if subject_value is None or str(subject_value).strip() == "":
                    subject_ids = []

                elif isinstance(subject_value, (int, float)):
                    subject_ids = [int(subject_value)]

                else:
                    subject_ids = [
                        int(value.strip())
                        for value in str(subject_value).split(",")
                        if value.strip()
                    ]

                student_data = StudentCreate(
                    name=str(get_value("name") or "").strip(),
                    father_name=str(
                        get_value("father_name") or ""
                    ).strip(),
                    mother_name=str(
                        get_value("mother_name") or ""
                    ).strip(),
                    age=int(get_value("age")),
                    email=str(get_value("email")).strip().lower(),
                    phone=str(get_value("phone") or "").strip(),
                    address=str(get_value("address") or "").strip(),
                    course_id=course_id,
                    subject_ids=subject_ids,
                    admission_amount=Decimal(
                        str(get_value("admission_amount"))
                    ),
                    payment_mode=str(
                        get_value("payment_mode") or ""
                    ).strip()
                )

                # Calls your existing student creation function.
                create_student(
                    student_data=student_data,
                    db=db,
                    current_user=current_user
                )

                imported += 1

            except ValidationError as exc:

                db.rollback()

                messages = [
                    error["msg"]
                    for error in exc.errors()
                ]

                failed.append({
                    "row": row_number,
                    "error": "; ".join(messages)
                })

            except HTTPException as exc:

                db.rollback()

                failed.append({
                    "row": row_number,
                    "error": str(exc.detail)
                })

            except Exception:

                db.rollback()

                failed.append({
                    "row": row_number,
                    "error": "Unable to import this student"
                })

        workbook.close()

        return {
            "message": "Excel import completed",
            "total_imported": imported,
            "total_failed": len(failed),
            "failed_rows": failed
        }

    except HTTPException:
        db.rollback()
        raise

    finally:
        file.file.close()