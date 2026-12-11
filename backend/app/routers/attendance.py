from datetime import date
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError

from app.database.connection import get_db
from app.models.attendance import Attendance
from app.models.student import Student
from app.models.subject import Subject
from app.models.teacher import Teacher
from app.models.timetable import Timetable

from app.schemas.attendance import (
    AttendanceCreate,
    AttendanceUpdate,
    AttendanceResponse,
    BulkAttendanceCreate,
    BulkAttendanceResponse
)

from app.utils.dependencies import require_roles


router = APIRouter(
    prefix="/attendance",
    tags=["Teacher Attendance"]
)


# ==========================================
# GET LOGGED-IN TEACHER
# ==========================================

def get_logged_in_teacher(current_user, db: Session):

    teacher = db.query(Teacher).filter(
        Teacher.user_id == current_user.id,
        Teacher.is_active.is_(True)
    ).first()

    if not teacher:
        raise HTTPException(
            status_code=404,
            detail="Teacher profile not found or inactive"
        )

    return teacher


# ==========================================
# VERIFY TEACHER'S TIMETABLE
# ==========================================

def get_teacher_timetable(
    timetable_id: int,
    teacher_id: int,
    db: Session
):

    timetable = db.query(Timetable).filter(
        Timetable.id == timetable_id,
        Timetable.teacher_id == teacher_id,
        Timetable.is_active.is_(True)
    ).first()

    if not timetable:
        raise HTTPException(
            status_code=404,
            detail="Timetable not found or not assigned to you"
        )

    return timetable


# ==========================================
# VALIDATE TIMETABLE DATE
# ==========================================

def validate_attendance_date(
    attendance_date: date,
    timetable: Timetable
):

    if attendance_date.strftime("%A") != timetable.day_of_week:
        raise HTTPException(
            status_code=400,
            detail="This timetable lecture is not scheduled for this day"
        )


# ==========================================
# GET TEACHER'S STUDENTS
# COURSE-WISE / SUBJECT-WISE
# ==========================================

@router.get("/students")
def get_teacher_students(
    course_id: Optional[int] = Query(default=None, gt=0),
    subject_id: Optional[int] = Query(default=None, gt=0),
    db: Session = Depends(get_db),
    current_user=Depends(require_roles("teacher"))
):

    teacher = get_logged_in_teacher(current_user, db)

    query = db.query(Student).join(
        Timetable,
        Student.course_id == Timetable.course_id
    ).filter(
        Timetable.teacher_id == teacher.id,
        Timetable.is_active.is_(True),
        Student.is_active.is_(True),
        Student.subjects.any(
            Subject.id == Timetable.subject_id
        )
    )

    if course_id is not None:
        query = query.filter(
            Timetable.course_id == course_id
        )

    if subject_id is not None:
        query = query.filter(
            Timetable.subject_id == subject_id
        )

    students = query.distinct().order_by(Student.name).all()

    return [
        {
            "student_id": student.id,
            "student_uuid": student.uuid,
            "name": student.name,
            "email": student.email,
            "phone": student.phone,
            "course_id": student.course_id,
            "course_name": student.course.name if student.course else None,
            "subjects": [
                {
                    "id": subject.id,
                    "name": subject.name
                }
                for subject in student.subjects
                if subject.id in [
                    timetable.subject_id
                    for timetable in db.query(Timetable.subject_id).filter(
                        Timetable.teacher_id == teacher.id,
                        Timetable.course_id == student.course_id,
                        Timetable.is_active.is_(True)
                    ).distinct().all()
                ]
            ]
        }
        for student in students
    ]


# ==========================================
# GET STUDENTS FOR A PARTICULAR LECTURE
# ==========================================

@router.get("/timetable/{timetable_id}/students")
def get_lecture_students(
    timetable_id: int,
    attendance_date: date = Query(...),
    db: Session = Depends(get_db),
    current_user=Depends(require_roles("teacher"))
):

    teacher = get_logged_in_teacher(current_user, db)

    timetable = get_teacher_timetable(
        timetable_id,
        teacher.id,
        db
    )

    validate_attendance_date(attendance_date, timetable)

    students = db.query(Student).filter(
        Student.course_id == timetable.course_id,
        Student.is_active.is_(True),
        Student.subjects.any(
            Subject.id == timetable.subject_id
        )
    ).order_by(Student.name).all()

    results = []

    for student in students:

        attendance = db.query(Attendance).filter(
            Attendance.student_id == student.id,
            Attendance.timetable_id == timetable.id,
            Attendance.attendance_date == attendance_date
        ).first()

        results.append({
            "student_id": student.id,
            "student_uuid": student.uuid,
            "name": student.name,
            "course_id": timetable.course_id,
            "course_name": timetable.course.name,
            "subject_id": timetable.subject_id,
            "subject_name": timetable.subject.name,
            "timetable_id": timetable.id,
            "lecture_number": timetable.lecture_number,
            "attendance_date": attendance_date,
            "attendance_status": (
                attendance.status if attendance else None
            ),
            "remarks": (
                attendance.remarks if attendance else None
            )
        })

    return results


# ==========================================
# MARK SINGLE STUDENT ATTENDANCE
# ==========================================

@router.post("/", response_model=AttendanceResponse)
def mark_attendance(
    attendance_data: AttendanceCreate,
    db: Session = Depends(get_db),
    current_user=Depends(require_roles("teacher"))
):

    teacher = get_logged_in_teacher(current_user, db)

    timetable = get_teacher_timetable(
        attendance_data.timetable_id,
        teacher.id,
        db
    )

    validate_attendance_date(
        attendance_data.attendance_date,
        timetable
    )

    student = db.query(Student).filter(
        Student.id == attendance_data.student_id,
        Student.is_active.is_(True)
    ).first()

    if not student:
        raise HTTPException(
            status_code=404,
            detail="Student not found or inactive"
        )

    if student.course_id != timetable.course_id:
        raise HTTPException(
            status_code=403,
            detail="Student does not belong to this course"
        )

    if not any(
        subject.id == timetable.subject_id
        for subject in student.subjects
    ):
        raise HTTPException(
            status_code=403,
            detail="Student is not enrolled in this subject"
        )

    existing = db.query(Attendance).filter(
        Attendance.student_id == student.id,
        Attendance.timetable_id == timetable.id,
        Attendance.attendance_date == attendance_data.attendance_date
    ).first()

    if existing:
        raise HTTPException(
            status_code=409,
            detail="Attendance already marked for this lecture"
        )

    attendance = Attendance(
        student_id=student.id,
        subject_id=timetable.subject_id,
        teacher_id=teacher.id,
        timetable_id=timetable.id,
        attendance_date=attendance_data.attendance_date,
        status=attendance_data.status,
        remarks=attendance_data.remarks
    )

    try:
        db.add(attendance)
        db.commit()
        db.refresh(attendance)

    except IntegrityError:
        db.rollback()

        raise HTTPException(
            status_code=409,
            detail="Attendance already exists for this lecture"
        )

    return attendance


# ==========================================
# BULK ATTENDANCE
# MARK ENTIRE CLASS AT ONCE
# ==========================================

@router.post(
    "/bulk",
    response_model=BulkAttendanceResponse
)
def mark_bulk_attendance(
    attendance_data: BulkAttendanceCreate,
    db: Session = Depends(get_db),
    current_user=Depends(require_roles("teacher"))
):

    teacher = get_logged_in_teacher(current_user, db)

    timetable = get_teacher_timetable(
        attendance_data.timetable_id,
        teacher.id,
        db
    )

    validate_attendance_date(
        attendance_data.attendance_date,
        timetable
    )

    student_ids = [
        record.student_id
        for record in attendance_data.records
    ]

    # Prevent duplicate student IDs in the request
    if len(student_ids) != len(set(student_ids)):
        raise HTTPException(
            status_code=400,
            detail="Duplicate student IDs found in attendance records"
        )

    # Get eligible students
    students = db.query(Student).filter(
        Student.id.in_(student_ids),
        Student.course_id == timetable.course_id,
        Student.is_active.is_(True),
        Student.subjects.any(
            Subject.id == timetable.subject_id
        )
    ).all()

    if len(students) != len(student_ids):
        raise HTTPException(
            status_code=403,
            detail="One or more students are invalid or not enrolled in this lecture"
        )

    # Check existing attendance
    existing_records = db.query(Attendance.student_id).filter(
        Attendance.student_id.in_(student_ids),
        Attendance.timetable_id == timetable.id,
        Attendance.attendance_date == attendance_data.attendance_date
    ).all()

    if existing_records:
        existing_ids = [record[0] for record in existing_records]

        raise HTTPException(
            status_code=409,
            detail=f"Attendance already exists for student IDs: {existing_ids}"
        )

    new_records = []

    for record in attendance_data.records:

        attendance = Attendance(
            student_id=record.student_id,
            subject_id=timetable.subject_id,
            teacher_id=teacher.id,
            timetable_id=timetable.id,
            attendance_date=attendance_data.attendance_date,
            status=record.status,
            remarks=record.remarks
        )

        new_records.append(attendance)

    try:
        db.add_all(new_records)
        db.commit()

        for record in new_records:
            db.refresh(record)

    except IntegrityError:
        db.rollback()

        raise HTTPException(
            status_code=409,
            detail="Unable to save attendance. Some records may already exist."
        )

    return {
        "message": "Attendance marked successfully",
        "total_records": len(new_records),
        "records": new_records
    }


# ==========================================
# VIEW ATTENDANCE HISTORY
# ==========================================

@router.get(
    "/my",
    response_model=list[AttendanceResponse]
)
def get_my_attendance(
    attendance_date: Optional[date] = None,
    timetable_id: Optional[int] = Query(default=None, gt=0),
    course_id: Optional[int] = Query(default=None, gt=0),
    subject_id: Optional[int] = Query(default=None, gt=0),
    status: Optional[str] = Query(
        default=None,
        pattern="^(Present|Absent|Late|Leave)$"
    ),
    db: Session = Depends(get_db),
    current_user=Depends(require_roles("teacher"))
):

    teacher = get_logged_in_teacher(current_user, db)

    query = db.query(Attendance).filter(
        Attendance.teacher_id == teacher.id
    )

    if attendance_date:
        query = query.filter(
            Attendance.attendance_date == attendance_date
        )

    if timetable_id:
        query = query.filter(
            Attendance.timetable_id == timetable_id
        )

    if course_id or subject_id:
        query = query.join(
            Timetable,
            Attendance.timetable_id == Timetable.id
        )

        if course_id:
            query = query.filter(
                Timetable.course_id == course_id
            )

        if subject_id:
            query = query.filter(
                Timetable.subject_id == subject_id
            )

    if status:
        query = query.filter(
            Attendance.status == status
        )

    return query.order_by(
        Attendance.attendance_date.desc(),
        Attendance.timetable_id
    ).all()


# ==========================================
# UPDATE ATTENDANCE
# ==========================================

@router.put(
    "/{attendance_id}",
    response_model=AttendanceResponse
)
def update_attendance(
    attendance_id: int,
    attendance_data: AttendanceUpdate,
    db: Session = Depends(get_db),
    current_user=Depends(require_roles("teacher"))
):

    teacher = get_logged_in_teacher(current_user, db)

    attendance = db.query(Attendance).filter(
        Attendance.id == attendance_id,
        Attendance.teacher_id == teacher.id
    ).first()

    if not attendance:
        raise HTTPException(
            status_code=404,
            detail="Attendance record not found"
        )

    update_data = attendance_data.model_dump(
        exclude_unset=True
    )

    if not update_data:
        raise HTTPException(
            status_code=400,
            detail="No update data provided"
        )

    for key, value in update_data.items():
        setattr(attendance, key, value)

    try:
        db.commit()
        db.refresh(attendance)

    except IntegrityError:
        db.rollback()

        raise HTTPException(
            status_code=400,
            detail="Unable to update attendance"
        )

    return attendance