
import os
from pathlib import Path
from contextlib import asynccontextmanager

from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles


# Load environment variables
load_dotenv()


# Load models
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
# ENVIRONMENT SETTINGS
# ==========================================

ALLOWED_ORIGINS = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "https://student-management-system-scion6.vercel.app"
]


# Additional frontend URLs from environment
frontend_urls = os.getenv("FRONTEND_URL", "")

if frontend_urls:

    ALLOWED_ORIGINS.extend([
        url.strip().rstrip("/")
        for url in frontend_urls.split(",")
        if url.strip()
    ])


# Remove duplicate origins
ALLOWED_ORIGINS = list(dict.fromkeys(ALLOWED_ORIGINS))


# ==========================================
# SCHEDULER SETTINGS
# ==========================================

ENABLE_SCHEDULER = (
    os.getenv("ENABLE_SCHEDULER", "true")
    .strip()
    .lower() == "true"
)


# ==========================================
# APPLICATION LIFESPAN
# ==========================================

@asynccontextmanager
async def lifespan(app: FastAPI):

    if ENABLE_SCHEDULER:

        if not scheduler.running:
            start_attendance_scheduler()

    try:
        yield

    finally:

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
    allow_origins=ALLOWED_ORIGINS,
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

app.include_router(attendance.router)
app.include_router(attendance_reports.router)

app.include_router(fees.router)
app.include_router(timetable.router)
app.include_router(student_documents.router)
app.include_router(activity_logs.router)

app.include_router(examinations.router)
app.include_router(exam_result.router)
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
