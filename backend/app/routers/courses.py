from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError

from app.database.connection import get_db
from app.models.course import Course
from app.models.student import Student
from app.models.user import User

from app.schemas.course import (
    CourseCreate,
    CourseUpdate,
    CourseResponse
)

from app.utils.dependencies import (
    require_roles,
    get_current_active_user
)


router = APIRouter(
    prefix="/courses",
    tags=["Course Management"]
)


# ==========================================
# COURSE RESPONSE WITH SEAT INFORMATION
# ==========================================

def format_course(course, db):

    enrolled_students = db.query(Student).filter(
        Student.course_id == course.id,
        Student.is_active == True
    ).count()

    available_seats = max(
        0,
        course.total_seats - enrolled_students
    )

    return {
        "id": course.id,
        "name": course.name,
        "code": course.code,
        "description": course.description,
        "duration": course.duration,
        "total_fees": course.total_fees,
        "total_semesters": course.total_semesters,
        "total_seats": course.total_seats,
        "enrolled_students": enrolled_students,
        "available_seats": available_seats,
        "semester_duration": course.semester_duration,
        "is_active": course.is_active
    }


# ==========================================
# CREATE COURSE - ADMIN ONLY
# ==========================================

@router.post(
    "/",
    response_model=CourseResponse,
    status_code=status.HTTP_201_CREATED
)
def create_course(
    course_data: CourseCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin"))
):

    existing_course = db.query(Course).filter(
        (Course.name == course_data.name.strip()) |
        (Course.code == course_data.code.strip())
    ).first()

    if existing_course:
        raise HTTPException(
            status_code=400,
            detail="Course name or code already exists"
        )

    new_course = Course(
        name=course_data.name.strip(),
        code=course_data.code.strip(),
        description=course_data.description,
        duration=course_data.duration,
        total_fees=course_data.total_fees,
        total_semesters=course_data.total_semesters,
        total_seats=course_data.total_seats,
        semester_duration=course_data.semester_duration,
        is_active=True
    )

    try:
        db.add(new_course)
        db.commit()
        db.refresh(new_course)

    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=400,
            detail="Unable to create course. Check duplicate values and course details."
        )

    return format_course(new_course, db)


# ==========================================
# GET ALL COURSES - ALL ACTIVE USERS
# ==========================================

@router.get(
    "/",
    response_model=List[CourseResponse]
)
def get_courses(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):

    courses = db.query(Course).order_by(
        Course.id.desc()
    ).all()

    return [
        format_course(course, db)
        for course in courses
    ]


# ==========================================
# GET ACTIVE COURSES - ALL ACTIVE USERS
# ==========================================

@router.get(
    "/active",
    response_model=List[CourseResponse]
)
def get_active_courses(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):

    courses = db.query(Course).filter(
        Course.is_active == True
    ).order_by(Course.name.asc()).all()

    return [
        format_course(course, db)
        for course in courses
    ]


# ==========================================
# GET SINGLE COURSE - ALL ACTIVE USERS
# ==========================================

@router.get(
    "/{course_id}",
    response_model=CourseResponse
)
def get_course(
    course_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):

    course = db.query(Course).filter(
        Course.id == course_id
    ).first()

    if not course:
        raise HTTPException(
            status_code=404,
            detail="Course not found"
        )

    return format_course(course, db)


# ==========================================
# UPDATE COURSE - ADMIN ONLY
# ==========================================

@router.put(
    "/{course_id}",
    response_model=CourseResponse
)
def update_course(
    course_id: int,
    course_data: CourseUpdate,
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

    update_data = course_data.model_dump(exclude_unset=True)

    if "name" in update_data and update_data["name"] is not None:
        update_data["name"] = update_data["name"].strip()

    if "code" in update_data and update_data["code"] is not None:
        update_data["code"] = update_data["code"].strip()

    # CHECK SEAT CAPACITY USING ACTIVE STUDENTS ONLY
    if (
        "total_seats" in update_data
        and update_data["total_seats"] is not None
    ):

        enrolled_students = db.query(Student).filter(
            Student.course_id == course.id,
            Student.is_active == True
        ).count()

        if update_data["total_seats"] < enrolled_students:
            raise HTTPException(
                status_code=400,
                detail=(
                    f"Cannot reduce seats below {enrolled_students}. "
                    f"Currently {enrolled_students} active students are enrolled."
                )
            )

    for field, value in update_data.items():
        setattr(course, field, value)

    try:
        db.commit()
        db.refresh(course)

    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=400,
            detail="Course name or code already exists, or the details are invalid"
        )

    return format_course(course, db)


# ==========================================
# DELETE COURSE - ADMIN ONLY
# ==========================================

@router.delete("/{course_id}")
def delete_course(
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

    try:
        db.delete(course)
        db.commit()

    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=400,
            detail="This course cannot be deleted because it has linked records. Deactivate it instead."
        )

    return {
        "message": "Course deleted successfully"
    }