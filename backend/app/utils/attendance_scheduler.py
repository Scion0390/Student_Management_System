from datetime import datetime
from zoneinfo import ZoneInfo

from apscheduler.schedulers.background import BackgroundScheduler
from sqlalchemy.exc import IntegrityError

from app.database.connection import SessionLocal

from app.models.teacher import Teacher
from app.models.teacher_attendance import TeacherAttendance
from app.models.examination import Examination


INDIA_TIMEZONE = ZoneInfo("Asia/Kolkata")

scheduler = BackgroundScheduler(
    timezone=INDIA_TIMEZONE
)


# ==========================================
# TEACHER ATTENDANCE SCHEDULER
# ==========================================

def mark_absent_teachers():

    db = SessionLocal()

    try:

        today = datetime.now(INDIA_TIMEZONE).date()

        # Get all active teachers
        teachers = db.query(Teacher).filter(
            Teacher.is_active == True
        ).all()

        for teacher in teachers:

            # Check whether attendance already exists
            existing_attendance = db.query(
                TeacherAttendance
            ).filter(
                TeacherAttendance.teacher_id == teacher.id,
                TeacherAttendance.attendance_date == today
            ).first()

            if existing_attendance:
                continue

            # Create Absent attendance
            attendance = TeacherAttendance(
                teacher_id=teacher.id,
                attendance_date=today,
                login_time=None,
                status="Absent",
                remarks="No login recorded"
            )

            db.add(attendance)

            try:
                db.commit()

            except IntegrityError:
                # Another process may have inserted the record.
                db.rollback()

    except Exception as error:

        db.rollback()
        print("Attendance Scheduler Error:", error)

    finally:

        db.close()


# ==========================================
# EXAMINATION CLEANUP
# ==========================================

def delete_examinations(semesters, semester_name):

    db = SessionLocal()

    try:

        deleted_count = db.query(Examination).filter(
            Examination.semester.in_(semesters)
        ).delete(
            synchronize_session=False
        )

        db.commit()

        print(
            f"Examination Cleanup Completed: "
            f"{semester_name} semesters. "
            f"Deleted {deleted_count} examination records."
        )

    except Exception as error:

        db.rollback()

        print(
            f"Examination Cleanup Error ({semester_name}):",
            error
        )

    finally:

        db.close()


# ==========================================
# FEBRUARY CLEANUP
# Delete previous even semester examinations
# ==========================================

def delete_even_semester_examinations():

    delete_examinations(
        semesters=[2, 4, 6],
        semester_name="Even"
    )


# ==========================================
# JULY CLEANUP
# Delete previous odd semester examinations
# ==========================================

def delete_odd_semester_examinations():

    delete_examinations(
        semesters=[1, 3, 5],
        semester_name="Odd"
    )


# ==========================================
# START ALL SCHEDULERS
# ==========================================

def start_attendance_scheduler():

    if not scheduler.running:

        # Teacher attendance: Every day at 3 PM
        scheduler.add_job(
            mark_absent_teachers,
            trigger="cron",
            hour=15,
            minute=0,
            id="teacher_absent_scheduler",
            replace_existing=True
        )

        # Examination cleanup: Every year on 15 February
        scheduler.add_job(
            delete_even_semester_examinations,
            trigger="cron",
            month=2,
            day=15,
            hour=0,
            minute=5,
            id="even_semester_exam_cleanup",
            replace_existing=True
        )

        # Examination cleanup: Every year on 15 July
        scheduler.add_job(
            delete_odd_semester_examinations,
            trigger="cron",
            month=7,
            day=15,
            hour=0,
            minute=5,
            id="odd_semester_exam_cleanup",
            replace_existing=True
        )

        scheduler.start()

        print("Teacher Attendance Scheduler Started")
        print("Examination Cleanup Scheduler Started")