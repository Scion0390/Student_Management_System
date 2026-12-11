
from typing import List

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database.connection import get_db

from app.models.subject import Subject
from app.models.course import Course
from app.models.user import User

from app.utils.dependencies import get_current_active_user


router = APIRouter(
    prefix="/subjects",
    tags=["Subject Management"]
)


# ==========================================
# SUBJECT RESPONSE HELPER
# ==========================================

def subject_response(subject: Subject):
    course_ids = [
        course.id
        for course in subject.courses
    ]

    return {
        "id": subject.id,
        "name": subject.name,
        "code": subject.code,
        "description": subject.description,
        "is_active": subject.is_active,
        "course_ids": course_ids,
        "course_id": course_ids[0] if course_ids else None
    }


# ==========================================
# GET ALL ACTIVE SUBJECTS
# ==========================================

@router.get("/")
def get_subjects(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    subjects = (
        db.query(Subject)
        .filter(Subject.is_active.is_(True))
        .order_by(Subject.name.asc())
        .all()
    )

    return [
        subject_response(subject)
        for subject in subjects
    ]


# ==========================================
# GET ACTIVE SUBJECTS BY COURSE
# ==========================================

@router.get("/course/{course_id}")
def get_subjects_by_course(
    course_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    # CHECK COURSE

    course = (
        db.query(Course)
        .filter(Course.id == course_id)
        .first()
    )

    if not course:
        raise HTTPException(
            status_code=404,
            detail="Course not found"
        )

    # GET ACTIVE SUBJECTS ASSIGNED TO THIS COURSE

    subjects = (
        db.query(Subject)
        .filter(
            Subject.is_active.is_(True),
            Subject.courses.any(
                Course.id == course_id
            )
        )
        .order_by(Subject.name.asc())
        .all()
    )

    return [
        subject_response(subject)
        for subject in subjects
    ]
