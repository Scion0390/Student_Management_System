from datetime import datetime, time
from zoneinfo import ZoneInfo
from pathlib import Path
from uuid import uuid4

from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    status,
    UploadFile,
    File
)

from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError

from app.database.connection import get_db

from app.models.user import User
from app.models.teacher import Teacher
from app.models.teacher_attendance import TeacherAttendance

from app.schemas.user import (
    UserCreate,
    UserLogin,
    UserResponse,
    UserProfileUpdate,
    PasswordChange
)

from app.schemas.token import TokenResponse

from app.utils.security import (
    verify_password,
    create_access_token,
    get_password_hash
)

from app.utils.dependencies import require_roles


router = APIRouter(
    prefix="/auth",
    tags=["Authentication"]
)


# ==========================================
# PROFILE PICTURE CONFIGURATION
# ==========================================

UPLOAD_DIR = (
    Path(__file__).resolve().parents[1]
    / "uploads"
    / "users"
)

UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

MAX_PROFILE_IMAGE_SIZE = 5 * 1024 * 1024

ALLOWED_IMAGE_TYPES = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp"
}


def delete_profile_image_file(file_path: str | None):
    """
    Delete an old profile image safely.
    Only files inside the users upload directory are considered.
    """

    if not file_path:
        return

    filename = Path(file_path).name
    old_file = UPLOAD_DIR / filename

    try:
        if old_file.is_file():
            old_file.unlink()
    except OSError:
        pass


# ==========================================
# ATTENDANCE CONFIGURATION
# ==========================================

INDIA_TIMEZONE = ZoneInfo("Asia/Kolkata")

PRESENT_END_TIME = time(9, 0)
COLLEGE_END_TIME = time(15, 0)


# ==========================================
# AUTOMATIC TEACHER ATTENDANCE
# ==========================================

def mark_teacher_attendance(db: Session, user: User):

    if user.role != "teacher":
        return

    teacher = db.query(Teacher).filter(
        Teacher.user_id == user.id
    ).first()

    if not teacher:
        return

    current_datetime = datetime.now(INDIA_TIMEZONE)

    attendance_date = current_datetime.date()

    login_time = current_datetime.time().replace(tzinfo=None)

    existing_attendance = db.query(TeacherAttendance).filter(
        TeacherAttendance.teacher_id == teacher.id,
        TeacherAttendance.attendance_date == attendance_date
    ).first()

    if existing_attendance:
        return

    if login_time <= PRESENT_END_TIME:
        attendance_status = "Present"

    elif login_time <= COLLEGE_END_TIME:
        attendance_status = "Late"

    else:
        attendance_status = "Absent"

    attendance = TeacherAttendance(
        teacher_id=teacher.id,
        attendance_date=attendance_date,
        login_time=login_time,
        status=attendance_status
    )

    db.add(attendance)

    try:
        db.commit()

    except IntegrityError:
        db.rollback()

        existing_attendance = db.query(TeacherAttendance).filter(
            TeacherAttendance.teacher_id == teacher.id,
            TeacherAttendance.attendance_date == attendance_date
        ).first()

        if not existing_attendance:
            raise


# ==========================================
# CREATE USER (ADMIN ONLY)
# ==========================================

@router.post(
    "/users",
    response_model=UserResponse,
    status_code=status.HTTP_201_CREATED
)
def create_user(
    user_data: UserCreate,
    current_user: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db)
):

    if not 1 <= user_data.age <= 120:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Age must be between 1 and 120"
        )

    existing_user = db.query(User).filter(
        User.email == user_data.email
    ).first()

    if existing_user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This email is already registered"
        )

    new_user = User(
        name=user_data.name.strip(),
        age=user_data.age,
        email=user_data.email,
        hashed_password=get_password_hash(user_data.password),
        role=user_data.role,
        is_active=True
    )

    db.add(new_user)
    db.commit()
    db.refresh(new_user)

    return new_user


# ==========================================
# LOGIN
# ==========================================

@router.post("/login", response_model=TokenResponse)
def login(
    login_data: UserLogin,
    db: Session = Depends(get_db)
):

    user = db.query(User).filter(
        User.email == login_data.email
    ).first()

    if not user or not verify_password(
        login_data.password,
        user.hashed_password
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password"
        )

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Your account is inactive"
        )

    if user.role == "teacher":
        mark_teacher_attendance(db, user)

    access_token = create_access_token(
        data={"sub": str(user.id)}
    )

    return {
        "access_token": access_token,
        "token_type": "bearer",
        "user": user
    }


# ==========================================
# GET CURRENT USER PROFILE
# ADMIN AND TEACHER
# ==========================================

@router.get(
    "/me",
    response_model=UserResponse
)
def get_my_profile(
    current_user: User = Depends(
        require_roles("admin", "teacher")
    )
):

    return current_user


# ==========================================
# UPDATE USER PROFILE
# ADMIN AND TEACHER
# ==========================================

@router.put(
    "/profile",
    response_model=UserResponse
)
def update_profile(
    profile_data: UserProfileUpdate,
    current_user: User = Depends(
        require_roles("admin", "teacher")
    ),
    db: Session = Depends(get_db)
):

    if not 1 <= profile_data.age <= 120:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Age must be between 1 and 120"
        )

    existing_user = db.query(User).filter(
        User.email == profile_data.email,
        User.id != current_user.id
    ).first()

    if existing_user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This email is already registered"
        )

    current_user.name = profile_data.name.strip()
    current_user.email = profile_data.email
    current_user.age = profile_data.age

    db.commit()
    db.refresh(current_user)

    return current_user


# ==========================================
# UPLOAD PROFILE PICTURE
# ADMIN AND TEACHER
# ==========================================

@router.post(
    "/profile-picture",
    response_model=UserResponse
)
async def upload_profile_picture(
    file: UploadFile = File(...),
    current_user: User = Depends(
        require_roles("admin", "teacher")
    ),
    db: Session = Depends(get_db)
):

    if file.content_type not in ALLOWED_IMAGE_TYPES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only JPG, JPEG, PNG and WEBP images are allowed"
        )

    extension = ALLOWED_IMAGE_TYPES[file.content_type]

    image_data = await file.read(
        MAX_PROFILE_IMAGE_SIZE + 1
    )

    if not image_data:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please select an image"
        )

    if len(image_data) > MAX_PROFILE_IMAGE_SIZE:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Profile picture must not exceed 5 MB"
        )

    filename = f"{uuid4()}{extension}"

    new_file_path = UPLOAD_DIR / filename

    old_image_path = current_user.profile_image

    try:
        new_file_path.write_bytes(image_data)

        current_user.profile_image = (
            f"/uploads/users/{filename}"
        )

        db.commit()
        db.refresh(current_user)

    except Exception:
        db.rollback()

        if new_file_path.exists():
            new_file_path.unlink()

        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Unable to upload profile picture"
        )

    if old_image_path and old_image_path != current_user.profile_image:
        delete_profile_image_file(old_image_path)

    return current_user


# ==========================================
# REMOVE PROFILE PICTURE
# ADMIN AND TEACHER
# ==========================================

@router.delete(
    "/profile-picture",
    response_model=UserResponse
)
def remove_profile_picture(
    current_user: User = Depends(
        require_roles("admin", "teacher")
    ),
    db: Session = Depends(get_db)
):

    old_image_path = current_user.profile_image

    if not old_image_path:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No profile picture found"
        )

    try:
        current_user.profile_image = None

        db.commit()
        db.refresh(current_user)

    except Exception:
        db.rollback()

        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Unable to remove profile picture"
        )

    delete_profile_image_file(old_image_path)

    return current_user


# ==========================================
# CHANGE PASSWORD
# ADMIN AND TEACHER
# ==========================================

@router.put("/change-password")
def change_password(
    password_data: PasswordChange,
    current_user: User = Depends(
        require_roles("admin", "teacher")
    ),
    db: Session = Depends(get_db)
):

    if not verify_password(
        password_data.current_password,
        current_user.hashed_password
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Current password is incorrect"
        )

    if verify_password(
        password_data.new_password,
        current_user.hashed_password
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="New password must be different from current password"
        )

    current_user.hashed_password = get_password_hash(
        password_data.new_password
    )

    db.commit()

    return {
        "message": "Password updated successfully"
    }