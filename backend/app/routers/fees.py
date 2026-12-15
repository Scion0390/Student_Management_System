from datetime import date, datetime, timezone, timedelta
from uuid import UUID
from decimal import Decimal
from io import BytesIO
from typing import Literal

from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment

from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    Query,
    Response,
)
from pydantic import BaseModel, Field, model_validator
from sqlalchemy.orm import Session, joinedload
from sqlalchemy.exc import IntegrityError
from fastapi.routing import APIRoute
from app.utils.activity_logger import log_activity

from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import mm
from reportlab.platypus import (
    SimpleDocTemplate,
    Paragraph,
    Spacer,
    Table,
    TableStyle,
)

from app.database.connection import get_db
from app.models.fee import Fee
from app.models.fee_installment import FeeInstallment
from app.models.fee_payment import FeePayment
from app.models.student import Student
from app.utils.dependencies import require_roles


class PrivateFeeRoute(APIRoute):
    def get_route_handler(self):
        original = super().get_route_handler()

        async def handler(request):
            try:
                response = await original(request)
            except HTTPException as exc:
                exc.headers = {**(exc.headers or {}), "Cache-Control": "no-store"}
                raise
            response.headers["Cache-Control"] = "no-store"
            return response

        return handler


def india_today():
    return datetime.now(timezone(timedelta(hours=5, minutes=30))).date()


router = APIRouter(
    route_class=PrivateFeeRoute,
    prefix="/fees",
    tags=["Fee Management"]
)


# ==========================================
# PAYMENT REQUEST SCHEMA
# ==========================================

class InstallmentPaymentCreate(BaseModel):

    amount: Decimal = Field(gt=0, max_digits=10, decimal_places=2)

    idempotency_key: UUID

    payment_mode: Literal[
        "Cash",
        "UPI",
        "Bank Transfer",
        "Card",
        "Cheque"
    ]

    transaction_reference: str | None = Field(
        default=None,
        max_length=150
    )

    payment_date: date = Field(default_factory=india_today)

    remarks: str | None = Field(
        default=None,
        max_length=255
    )

    @model_validator(mode="after")
    def validate_transaction_reference(self):

        if self.payment_date > india_today():
            raise ValueError("Payment date cannot be in the future.")

        reference = self.transaction_reference

        if reference is not None:
            reference = reference.strip()

        if self.payment_mode != "Cash" and not reference:

            raise ValueError(
                "Transaction reference is required for "
                "non-cash payments."
            )

        self.transaction_reference = reference or None

        return self


# ==========================================
# HELPER FUNCTIONS
# ==========================================

def money(value):

    if value is None:
        return 0.0

    return float(value)


def format_date(value):

    if value is None:
        return None

    return value.isoformat()


# ==========================================
# CALCULATE INSTALLMENT DUE DATE
# ==========================================

def calculate_installment_due_date(created_date, semester_number):

    if not created_date or not semester_number:
        return None

    if hasattr(created_date, "date"):
        created_date = created_date.date()

    year = created_date.year

    # First due date: January 10 or July 10
    if created_date <= date(year, 1, 10):

        first_due_date = date(year, 1, 10)

    elif created_date <= date(year, 7, 10):

        first_due_date = date(year, 7, 10)

    else:

        first_due_date = date(year + 1, 1, 10)

    # Every subsequent installment is six months later
    months_to_add = (semester_number - 1) * 6

    month_index = first_due_date.month - 1 + months_to_add

    due_year = first_due_date.year + month_index // 12
    due_month = month_index % 12 + 1

    return date(due_year, due_month, 10)


# ==========================================
# UPDATE INSTALLMENT STATUS
# ==========================================

def update_installment_status(installment):

    paid = Decimal(str(installment.paid_amount or 0))
    total = Decimal(str(installment.amount or 0))

    if paid >= total:

        installment.status = "Paid"

    elif paid > 0:

        installment.status = "Partial"

    elif installment.due_date and installment.due_date < india_today():

        installment.status = "Overdue"

    else:

        installment.status = "Pending"


# ==========================================
# UPDATE FEE STATUS
# ==========================================

def update_fee_status(fee):

    paid = Decimal(str(fee.paid_amount or 0))
    total = Decimal(str(fee.total_amount or 0))

    if paid >= total:

        fee.status = "Paid"

    elif paid > 0:

        fee.status = "Partial"

    elif fee.due_date and fee.due_date < india_today():

        fee.status = "Overdue"

    else:

        fee.status = "Pending"


# ==========================================
# FEE RESPONSE
# ==========================================

def fee_response(fee):

    student = fee.student
    course = student.course if student else None

    installments = []

    for installment in fee.installments:

        installment_due_date = installment.due_date

        # Fallback for older records with NULL due dates
        if installment_due_date is None:

            installment_due_date = calculate_installment_due_date(
                fee.created_at,
                installment.semester_number
            )

        installments.append({

            "id": installment.id,

            "semester_number": installment.semester_number,

            "amount": money(installment.amount),

            "paid_amount": money(installment.paid_amount),

            "remaining_amount": money(installment.remaining_amount),

            "due_date": format_date(installment_due_date),

            "status": installment.status,

        })

    # Sort installments by semester
    installments.sort(
        key=lambda item: item["semester_number"]
    )

    # Fee due date fallback
    fee_due_date = fee.due_date

    if fee_due_date is None and installments:

        fee_due_dates = [
            installment["due_date"]
            for installment in installments
            if installment["due_date"]
        ]

        if fee_due_dates:

            fee_due_date = date.fromisoformat(
                min(fee_due_dates)
            )

    payments = []

    for payment in fee.payments:

        payments.append({

            "id": payment.id,

            "installment_id": payment.installment_id,

            "amount": money(payment.amount),

            "payment_mode": payment.payment_mode,

            "transaction_reference": payment.transaction_reference,

            "payment_date": format_date(payment.payment_date),

            "remarks": payment.remarks,

        })

    return {

        "id": fee.id,

        "student": {

            "id": student.id,

            "uuid": student.uuid,

            "name": student.name,

            "email": student.email,

            "phone": student.phone,

        } if student else None,

        "course": {

            "id": course.id,

            "name": course.name,

        } if course else None,

        "total_amount": money(fee.total_amount),

        "paid_amount": money(fee.paid_amount),

        "remaining_amount": money(fee.remaining_amount),

        "due_date": format_date(fee_due_date),

        "payment_date": format_date(fee.payment_date),

        "status": fee.status,

        "description": fee.description,

        "created_at": format_date(fee.created_at),

        "updated_at": format_date(fee.updated_at),

        "installments": installments,

        "payments": payments,

    }


# ==========================================
# GET ALL FEES
# ==========================================

@router.get("/")
def get_all_fees(

    course_id: int | None = Query(default=None),

    sort_by: str = Query(default="newest"),

    db: Session = Depends(get_db),

    current_user=Depends(require_roles("admin"))

):

    allowed_sorting = [
        "newest",
        "oldest",
        "amount_high",
        "amount_low",
        "name_az",
        "name_za",
    ]

    if sort_by not in allowed_sorting:

        raise HTTPException(
            status_code=400,
            detail="Invalid sorting option"
        )

    query = (
        db.query(Fee)
        .join(Student, Fee.student_id == Student.id)
        .options(
            joinedload(Fee.student).joinedload(Student.course),
            joinedload(Fee.installments),
            joinedload(Fee.payments),
        )
        .filter(Student.is_active == True)
    )

    if course_id is not None:

        query = query.filter(
            Student.course_id == course_id
        )

    if sort_by == "newest":

        query = query.order_by(Fee.created_at.desc())

    elif sort_by == "oldest":

        query = query.order_by(Fee.created_at.asc())

    elif sort_by == "amount_high":

        query = query.order_by(Fee.total_amount.desc())

    elif sort_by == "amount_low":

        query = query.order_by(Fee.total_amount.asc())

    elif sort_by == "name_az":

        query = query.order_by(Student.name.asc())

    elif sort_by == "name_za":

        query = query.order_by(Student.name.desc())

    fees = query.all()

    total_students = len(fees)

    total_amount = sum(
        (fee.total_amount or Decimal("0.00"))
        for fee in fees
    )

    paid_amount = sum(
        (fee.paid_amount or Decimal("0.00"))
        for fee in fees
    )

    remaining_amount = sum(
        (fee.remaining_amount or Decimal("0.00"))
        for fee in fees
    )

    return {

        "summary": {

            "total_students": total_students,

            "total_amount": money(total_amount),

            "paid_amount": money(paid_amount),

            "remaining_amount": money(remaining_amount),

        },

        "fees": [
            fee_response(fee)
            for fee in fees
        ]

    }


# ==========================================
# PAY INSTALLMENT
# ==========================================

def payment_response(payment, installment, fee, replayed=False):
    return {

        "message": ("Payment already recorded" if replayed else "Installment payment recorded successfully"),
        "replayed": replayed,

        "payment": {

            "id": payment.id,

            "amount": money(payment.amount),

            "payment_mode": payment.payment_mode,

            "payment_date": format_date(payment.payment_date),

            "transaction_reference": payment.transaction_reference,

        },

        "installment": {

            "id": installment.id,

            "paid_amount": money(installment.paid_amount),

            "remaining_amount": money(installment.remaining_amount),

            "status": installment.status,

        },

        "fee": {

            "total_amount": money(fee.total_amount),

            "paid_amount": money(fee.paid_amount),

            "remaining_amount": money(fee.remaining_amount),

            "status": fee.status,

        }

    }


def find_replayed_payment(db, installment_id, data):
    payment = db.query(FeePayment).filter_by(
        idempotency_key=str(data.idempotency_key)
    ).first()
    if payment is None:
        return None
    if (payment.installment_id != installment_id
            or payment.amount != data.amount
            or payment.payment_mode != data.payment_mode
            or payment.transaction_reference != data.transaction_reference
            or payment.payment_date != data.payment_date
            or payment.remarks != data.remarks):
        raise HTTPException(409, "Idempotency key already used for a different payment")
    return payment_response(payment, payment.installment, payment.fee, replayed=True)


@router.post("/installments/{installment_id}/pay")
def pay_installment(
    installment_id: int,
    payment_data: InstallmentPaymentCreate,
    db: Session = Depends(get_db),
    current_user=Depends(require_roles("admin"))
):
    try:
        replay = find_replayed_payment(db, installment_id, payment_data)
        if replay is not None:
            return replay

        # Discover parent IDs without locking child rows first.
        ids = (db.query(FeeInstallment.fee_id, Fee.student_id)
               .join(Fee, Fee.id == FeeInstallment.fee_id)
               .filter(FeeInstallment.id == installment_id).first())
        if ids is None:
            raise HTTPException(404, "Installment not found")
        student = (db.query(Student).filter(Student.id == ids.student_id)
                   .with_for_update().first())
        if student is None:
            raise HTTPException(404, "Student not found")
        fee = (db.query(Fee).filter(Fee.id == ids.fee_id,
                                  Fee.student_id == student.id)
               .with_for_update().first())
        if fee is None:
            raise HTTPException(404, "Fee record not found")
        installment = (db.query(FeeInstallment)
                       .filter(FeeInstallment.id == installment_id,
                               FeeInstallment.fee_id == fee.id)
                       .with_for_update().first())
        if installment is None:
            raise HTTPException(404, "Installment not found")

        # Recheck after waiting for locks, before checking remaining balance.
        replay = find_replayed_payment(db, installment_id, payment_data)
        if replay is not None:
            return replay
        if not student.is_active:
            raise HTTPException(404, "Active student not found")
        amount = payment_data.amount
        if amount > installment.remaining_amount:
            raise HTTPException(400, f"Payment exceeds installment remaining amount of {installment.remaining_amount}")
        if amount > fee.remaining_amount:
            raise HTTPException(400, f"Payment exceeds overall fee remaining amount of {fee.remaining_amount}")

        payment = FeePayment(
            fee_id=fee.id,
            installment_id=installment.id,
            amount=amount,
            payment_mode=payment_data.payment_mode,
            transaction_reference=payment_data.transaction_reference,
            idempotency_key=str(payment_data.idempotency_key),
            payment_date=payment_data.payment_date,
            remarks=payment_data.remarks,
        )
        db.add(payment)
        installment.paid_amount += amount
        fee.paid_amount += amount
        update_installment_status(installment)
        update_fee_status(fee)
        if fee.status == "Paid":
            fee.payment_date = payment_data.payment_date
        db.flush()
        log_activity(db, action="CREATE", description="Installment payment recorded",
                     user_id=current_user.id, entity_type="fee_payment",
                     entity_id=str(payment.id))
        result = payment_response(payment, installment, fee)
        db.commit()
        return result
    except HTTPException:
        db.rollback()
        raise
    except IntegrityError as exc:
        db.rollback()
        if getattr(getattr(exc.orig, "diag", None), "constraint_name", None) == "unique_payment_idempotency_key":
            replay = find_replayed_payment(db, installment_id, payment_data)
            if replay is not None:
                return replay
        raise HTTPException(409, "Payment conflicts with existing database records") from None
    except Exception:
        db.rollback()
        raise HTTPException(500, "Unable to process installment payment") from None


# ==========================================
# FEE PAYMENT REPORT HELPERS
# ==========================================

PAYMENT_MODES = ["Cash", "UPI", "Bank Transfer", "Card", "Cheque"]


def get_payment_report_query(
    db: Session,
    start_date: date | None,
    end_date: date | None,
    course_id: int | None,
    payment_mode: str | None,
):
    query = (
        db.query(FeePayment)
        .join(Fee, FeePayment.fee_id == Fee.id)
        .join(Student, Fee.student_id == Student.id)
        .options(
            joinedload(FeePayment.fee)
            .joinedload(Fee.student)
            .joinedload(Student.course)
        )
        .filter(Student.is_active == True)
    )

    if start_date:
        query = query.filter(FeePayment.payment_date >= start_date)

    if end_date:
        query = query.filter(FeePayment.payment_date <= end_date)

    if course_id is not None:
        query = query.filter(Student.course_id == course_id)

    if payment_mode:
        query = query.filter(FeePayment.payment_mode == payment_mode)

    return query.order_by(
        FeePayment.payment_date.desc(),
        FeePayment.id.desc()
    )


def build_payment_report(db, start_date, end_date, course_id, payment_mode):
    payments = get_payment_report_query(
        db, start_date, end_date, course_id, payment_mode
    ).all()

    total_collected = sum(
        (Decimal(str(payment.amount or 0)) for payment in payments),
        Decimal("0.00")
    )

    mode_totals = {
        mode: sum(
            (
                Decimal(str(payment.amount or 0))
                for payment in payments
                if payment.payment_mode == mode
            ),
            Decimal("0.00")
        )
        for mode in PAYMENT_MODES
    }

    payment_rows = []
    for payment in payments:
        fee = payment.fee
        student = fee.student if fee else None
        course = student.course if student else None

        payment_rows.append({
            "payment_id": payment.id,
            "receipt_number": f"RCP-{payment.id:06d}",
            "payment_date": format_date(payment.payment_date),
            "student_id": student.id if student else None,
            "student_name": student.name if student else "N/A",
            "student_email": student.email if student else "N/A",
            "course_id": course.id if course else None,
            "course_name": course.name if course else "N/A",
            "amount": money(payment.amount),
            "payment_mode": payment.payment_mode,
            "transaction_reference": payment.transaction_reference,
            "payment_type": (
                "Admission"
                if payment.installment_id is None
                else "Installment"
            ),
            "installment_id": payment.installment_id,
            "remarks": payment.remarks,
        })

    return {
        "summary": {
            "total_payments": len(payments),
            "total_collected": money(total_collected),
            "by_payment_mode": {
                mode: money(amount)
                for mode, amount in mode_totals.items()
            },
        },
        "payments": payment_rows,
    }


def validate_report_dates(start_date, end_date):
    if start_date and end_date and start_date > end_date:
        raise HTTPException(
            status_code=400,
            detail="Start date cannot be later than end date."
        )


# ==========================================
# PAYMENT REPORT SUMMARY
# ==========================================

@router.get("/reports/summary")
def get_fee_payment_report_summary(
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
    course_id: int | None = Query(default=None, gt=0),
    payment_mode: Literal[
        "Cash", "UPI", "Bank Transfer", "Card", "Cheque"
    ] | None = Query(default=None),
    db: Session = Depends(get_db),
    current_user=Depends(require_roles("admin"))
):
    validate_report_dates(start_date, end_date)

    return build_payment_report(
        db, start_date, end_date, course_id, payment_mode
    )


# ==========================================
# PAYMENT REPORT PDF EXPORT
# ==========================================

@router.get("/reports/pdf")
def export_fee_payment_report_pdf(
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
    course_id: int | None = Query(default=None, gt=0),
    payment_mode: Literal[
        "Cash", "UPI", "Bank Transfer", "Card", "Cheque"
    ] | None = Query(default=None),
    db: Session = Depends(get_db),
    current_user=Depends(require_roles("admin"))
):
    validate_report_dates(start_date, end_date)
    report = build_payment_report(
        db, start_date, end_date, course_id, payment_mode
    )

    buffer = BytesIO()
    document = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        rightMargin=12 * mm,
        leftMargin=12 * mm,
        topMargin=14 * mm,
        bottomMargin=14 * mm
    )

    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "FeeReportTitle",
        parent=styles["Title"],
        alignment=TA_CENTER,
        textColor=colors.HexColor("#1e3a8a"),
        fontSize=18,
        spaceAfter=6
    )
    subtitle_style = ParagraphStyle(
        "FeeReportSubtitle",
        parent=styles["Normal"],
        alignment=TA_CENTER,
        textColor=colors.grey,
        fontSize=9,
        spaceAfter=12
    )

    period = (
        f"{start_date.isoformat() if start_date else 'All time'}"
        f" to {end_date.isoformat() if end_date else 'Today'}"
    )

    story = [
        Paragraph("FEE PAYMENT REPORT", title_style),
        Paragraph(f"Reporting period: {period}", subtitle_style),
        Spacer(1, 4 * mm),
    ]

    summary = report["summary"]
    summary_rows = [
        ["Total Payments", str(summary["total_payments"])],
        ["Total Collection", f"Rs. {summary['total_collected']:,.2f}"],
    ]
    for mode in PAYMENT_MODES:
        summary_rows.append([
            mode,
            f"Rs. {summary['by_payment_mode'][mode]:,.2f}"
        ])

    summary_table = Table(summary_rows, colWidths=[75 * mm, 75 * mm])
    summary_table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (0, -1), colors.HexColor("#eff6ff")),
        ("TEXTCOLOR", (0, 0), (0, -1), colors.HexColor("#1e3a8a")),
        ("FONTNAME", (0, 0), (0, -1), "Helvetica-Bold"),
        ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#d1d5db")),
        ("FONTSIZE", (0, 0), (-1, -1), 8),
        ("PADDING", (0, 0), (-1, -1), 6),
    ]))
    story.extend([summary_table, Spacer(1, 8 * mm)])

    table_data = [[
        "Date", "Student", "Course", "Amount", "Mode", "Reference"
    ]]
    for row in report["payments"]:
        table_data.append([
            row["payment_date"] or "—",
            (row["student_name"] or "—")[:24],
            (row["course_name"] or "—")[:20],
            f"Rs. {row['amount']:,.2f}",
            row["payment_mode"] or "—",
            (row["transaction_reference"] or "—")[:20],
        ])

    if len(table_data) == 1:
        table_data.append(["—", "No payments found", "—", "—", "—", "—"])

    payments_table = Table(
        table_data,
        repeatRows=1,
        colWidths=[22 * mm, 36 * mm, 32 * mm, 25 * mm, 22 * mm, 35 * mm]
    )
    payments_table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1e3a8a")),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("GRID", (0, 0), (-1, -1), 0.35, colors.HexColor("#d1d5db")),
        ("FONTSIZE", (0, 0), (-1, -1), 7),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [
            colors.white, colors.HexColor("#f8fafc")
        ]),
        ("PADDING", (0, 0), (-1, -1), 5),
    ]))
    story.append(payments_table)
    document.build(story)

    content = buffer.getvalue()
    buffer.close()

    return Response(
        content=content,
        media_type="application/pdf",
        headers={
            "Content-Disposition":
                'attachment; filename="fee_payment_report.pdf"'
        }
    )


# ==========================================
# PAYMENT REPORT EXCEL EXPORT
# ==========================================

@router.get("/reports/excel")
def export_fee_payment_report_excel(
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
    course_id: int | None = Query(default=None, gt=0),
    payment_mode: Literal[
        "Cash", "UPI", "Bank Transfer", "Card", "Cheque"
    ] | None = Query(default=None),
    db: Session = Depends(get_db),
    current_user=Depends(require_roles("admin"))
):
    validate_report_dates(start_date, end_date)
    report = build_payment_report(
        db, start_date, end_date, course_id, payment_mode
    )

    workbook = Workbook()
    summary_sheet = workbook.active
    summary_sheet.title = "Summary"
    summary_sheet.append(["Fee Payment Report"])
    summary_sheet.append(["Start Date", start_date.isoformat() if start_date else "All time"])
    summary_sheet.append(["End Date", end_date.isoformat() if end_date else "Today"])
    summary_sheet.append([])
    summary_sheet.append(["Metric", "Value"])
    summary_sheet.append(["Total Payments", report["summary"]["total_payments"]])
    summary_sheet.append(["Total Collection", report["summary"]["total_collected"]])
    for mode in PAYMENT_MODES:
        summary_sheet.append([
            f"{mode} Collection",
            report["summary"]["by_payment_mode"][mode]
        ])

    payments_sheet = workbook.create_sheet("Payments")
    headers = [
        "Payment ID", "Receipt Number", "Payment Date", "Student ID",
        "Student Name", "Email", "Course", "Amount", "Payment Mode",
        "Transaction Reference", "Payment Type", "Installment ID", "Remarks"
    ]
    payments_sheet.append(headers)

    for row in report["payments"]:
        payments_sheet.append([
            row["payment_id"],
            row["receipt_number"],
            row["payment_date"],
            row["student_id"],
            row["student_name"],
            row["student_email"],
            row["course_name"],
            row["amount"],
            row["payment_mode"],
            row["transaction_reference"],
            row["payment_type"],
            row["installment_id"],
            row["remarks"],
        ])

    # Force exported strings to literal text, never spreadsheet formulas.
    for row in payments_sheet.iter_rows():
        for cell in row:
            if isinstance(cell.value, str):
                cell.data_type = "s"

    header_fill = PatternFill("solid", fgColor="1E3A8A")
    for sheet in [summary_sheet, payments_sheet]:
        sheet.freeze_panes = "A2"
        for cell in sheet[1]:
            cell.font = Font(bold=True, color="FFFFFF")
            cell.fill = header_fill
            cell.alignment = Alignment(horizontal="center")
        for column_cells in sheet.columns:
            max_length = max(
                (len(str(cell.value or "")) for cell in column_cells),
                default=10
            )
            sheet.column_dimensions[column_cells[0].column_letter].width = min(
                max(max_length + 2, 12), 35
            )

    buffer = BytesIO()
    workbook.save(buffer)
    content = buffer.getvalue()
    buffer.close()

    return Response(
        content=content,
        media_type=(
            "application/vnd.openxmlformats-officedocument."
            "spreadsheetml.sheet"
        ),
        headers={
            "Content-Disposition":
                'attachment; filename="fee_payment_report.xlsx"'
        }
    )


# ==========================================
# GENERATE PAYMENT RECEIPT PDF
# ==========================================

@router.get("/payments/{payment_id}/receipt")
def generate_payment_receipt(

    payment_id: int,

    download: bool = Query(default=False),

    db: Session = Depends(get_db),

    current_user=Depends(require_roles("admin"))

):

    payment = (
        db.query(FeePayment)
        .options(
            joinedload(FeePayment.fee)
            .joinedload(Fee.student)
            .joinedload(Student.course),
            joinedload(FeePayment.installment)
        )
        .filter(FeePayment.id == payment_id)
        .first()
    )

    if not payment:

        raise HTTPException(
            status_code=404,
            detail="Payment receipt not found"
        )

    fee = payment.fee
    student = fee.student if fee else None
    course = student.course if student else None
    installment = payment.installment

    if not student:

        raise HTTPException(
            status_code=404,
            detail="Student details not found"
        )

    buffer = BytesIO()

    document = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        rightMargin=20 * mm,
        leftMargin=20 * mm,
        topMargin=18 * mm,
        bottomMargin=18 * mm
    )

    styles = getSampleStyleSheet()

    title_style = ParagraphStyle(
        "ReceiptTitle",
        parent=styles["Title"],
        alignment=TA_CENTER,
        fontSize=20,
        textColor=colors.HexColor("#1e3a8a"),
        spaceAfter=8
    )

    subtitle_style = ParagraphStyle(
        "ReceiptSubtitle",
        parent=styles["Normal"],
        alignment=TA_CENTER,
        fontSize=10,
        textColor=colors.grey
    )

    story = []

    receipt_number = f"RCP-{payment.id:06d}"

    payment_type = (
        "Admission Payment"
        if payment.installment_id is None
        else f"Installment {installment.semester_number}"
    )

    story.append(
        Paragraph(
            "STUDENT MANAGEMENT SYSTEM",
            title_style
        )
    )

    story.append(
        Paragraph(
            "OFFICIAL FEE PAYMENT RECEIPT",
            subtitle_style
        )
    )

    story.append(Spacer(1, 12 * mm))

    receipt_data = [

        ["Receipt Number", receipt_number],

        ["Payment Date", format_date(payment.payment_date)],

        ["Payment Type", payment_type],

        ["Student Name", student.name],

        ["Student ID", str(student.id)],

        ["Student UUID", student.uuid],

        ["Phone", student.phone],

        ["Email", student.email],

        ["Course", course.name if course else "N/A"],

        ["Payment Mode", payment.payment_mode],

        [
            "Transaction Reference",
            payment.transaction_reference or "N/A"
        ],

        [
            "Installment",
            str(installment.semester_number)
            if installment else "Not applicable"
        ],

        ["Amount Paid", f"Rs. {money(payment.amount):,.2f}"],

        ["Total Course Fee", f"Rs. {money(fee.total_amount):,.2f}"],

        ["Total Paid", f"Rs. {money(fee.paid_amount):,.2f}"],

        [
            "Remaining Balance",
            f"Rs. {money(fee.remaining_amount):,.2f}"
        ],

        ["Payment Remarks", payment.remarks or "N/A"],

    ]

    receipt_table = Table(
        receipt_data,
        colWidths=[55 * mm, 105 * mm]
    )

    receipt_table.setStyle(
        TableStyle([

            (
                "BACKGROUND",
                (0, 0),
                (0, -1),
                colors.HexColor("#eff6ff")
            ),

            (
                "TEXTCOLOR",
                (0, 0),
                (0, -1),
                colors.HexColor("#1e3a8a")
            ),

            (
                "FONTNAME",
                (0, 0),
                (-1, -1),
                "Helvetica"
            ),

            (
                "FONTNAME",
                (0, 0),
                (0, -1),
                "Helvetica-Bold"
            ),

            (
                "FONTSIZE",
                (0, 0),
                (-1, -1),
                9
            ),

            (
                "GRID",
                (0, 0),
                (-1, -1),
                0.5,
                colors.HexColor("#d1d5db")
            ),

            (
                "VALIGN",
                (0, 0),
                (-1, -1),
                "MIDDLE"
            ),

            (
                "TOPPADDING",
                (0, 0),
                (-1, -1),
                9
            ),

            (
                "BOTTOMPADDING",
                (0, 0),
                (-1, -1),
                9
            ),

            (
                "LEFTPADDING",
                (0, 0),
                (-1, -1),
                8
            ),

        ])
    )

    story.append(receipt_table)

    story.append(Spacer(1, 15 * mm))

    story.append(
        Paragraph(
            "This is a computer-generated payment receipt.",
            subtitle_style
        )
    )

    story.append(Spacer(1, 5 * mm))

    story.append(
        Paragraph(
            "Thank you!",
            ParagraphStyle(
                "ThankYou",
                parent=styles["Normal"],
                alignment=TA_CENTER,
                fontSize=12,
                textColor=colors.HexColor("#1e3a8a")
            )
        )
    )

    document.build(story)

    pdf_content = buffer.getvalue()
    buffer.close()

    disposition = "attachment" if download else "inline"

    return Response(
        content=pdf_content,
        media_type="application/pdf",
        headers={
            "Content-Disposition": (
                f'{disposition}; filename="{receipt_number}.pdf"'
            )
        }
    )