
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

# Load models so SQLAlchemy relationships and metadata are registered.
from app import models

from app.routers import (
    auth,
    courses,
    students,
    subjects,
    teachers,
    attendance,
    attendance_reports,
    fees,
    timetable,
    student_documents,
    activity_logs,
    examinations,
    exam_result,
    notifications
)

from app.utils.attendance_scheduler import (
    start_attendance_scheduler,
    scheduler
)


# ==========================================
# BASE DIRECTORY AND UPLOADS
# ==========================================

BASE_DIR = Path(__file__).resolve().parent

UPLOAD_DIR = BASE_DIR / "uploads"
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)


# ==========================================
# APPLICATION LIFESPAN
# ==========================================

@asynccontextmanager
async def lifespan(app: FastAPI):

    # Database migrations are managed through Alembic.
    # Run: alembic upgrade head

    # Start scheduler only if it is not already running.
    if not scheduler.running:
        start_attendance_scheduler()

    try:
        yield

    finally:
        # Stop scheduler when application shuts down.
        if scheduler.running:
            scheduler.shutdown(wait=False)


# ==========================================
# FASTAPI APPLICATION
# ==========================================

app = FastAPI(
    title="Student Management System API",
    description="API for Student Management System",
    version="1.0.0",
    lifespan=lifespan
)


# ==========================================
# CORS CONFIGURATION
# ==========================================

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173"
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"]
)


# ==========================================
# STATIC FILES
# ==========================================

app.mount(
    "/uploads",
    StaticFiles(directory=str(UPLOAD_DIR)),
    name="uploads"
)


# ==========================================
# REGISTER ROUTERS
# ==========================================

app.include_router(auth.router)

app.include_router(courses.router)

app.include_router(students.router)

app.include_router(subjects.router)

app.include_router(teachers.router)

# Student Attendance Management
app.include_router(attendance.router)

# Teacher Attendance Reports
app.include_router(attendance_reports.router)

# Fee Management
app.include_router(fees.router)

# Timetable Management
app.include_router(timetable.router)

# Student Documents Management
app.include_router(student_documents.router)

# Activity Logs Management
app.include_router(activity_logs.router)

# Examination Management
app.include_router(examinations.router)

# Examination Results
app.include_router(exam_result.router)

# Notifications Management
app.include_router(notifications.router)


# ==========================================
# ROOT ROUTE
# ==========================================

@app.get("/")
def root():

    return {
        "message": "Student Management System API is running"
    }


# ==========================================
# HEALTH CHECK
# ==========================================

@app.get("/health")
def health_check():

    return {
        "status": "healthy"
    }
