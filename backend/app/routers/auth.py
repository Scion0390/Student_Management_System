from datetime import datetime, time
from zoneinfo import ZoneInfo
import logging
from io import BytesIO
from PIL import Image, ImageOps, UnidentifiedImageError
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
from app.utils.storage import USERS_BUCKET, upload_file, get_signed_url, delete_file

logger = logging.getLogger(__name__)


router = APIRouter(
    prefix="/auth",
    tags=["Authentication"]
)


# ==========================================
# PROFILE PICTURE CONFIGURATION
# ==========================================

MAX_PROFILE_IMAGE_SIZE = 5 * 1024 * 1024
MAX_IMAGE_PIXELS = 16_000_000
ALLOWED_IMAGE_TYPES = {
    "image/jpeg": ("JPEG", ".jpg"),
    "image/png": ("PNG", ".png"),
    "image/webp": ("WEBP", ".webp")
}


def user_image_key(path):
    prefix = "/uploads/users/"
    if not isinstance(path, str) or not path.startswith(prefix):
        return None
    key = path[len(prefix):]
    if not key or key in (".", "..") or "/" in key or "\\" in key:
        return None
    return key


def user_response(user):
    result = UserResponse.model_validate(user, from_attributes=True)
    key = user_image_key(user.profile_image)
    url = None
    if key:
        try:
            url = get_signed_url(USERS_BUCKET, key, 900)
        except Exception:
            logger.warning("Unable to sign user profile image")
    return result.model_copy(update={"profile_image": url})


def delete_profile_image_file(path):
    key = user_image_key(path)
    if key:
        try:
            delete_file(USERS_BUCKET, key)
        except Exception:
            logger.warning("Unable to clean up user profile image")


def validate_profile_image(data, content_type):
    if content_type not in ALLOWED_IMAGE_TYPES:
        raise HTTPException(400, "Only JPG, PNG and WEBP images are allowed")
    if not data or len(data) > MAX_PROFILE_IMAGE_SIZE:
        raise HTTPException(400, "Select an image no larger than 5 MB")
    fmt, extension = ALLOWED_IMAGE_TYPES[content_type]
    try:
        with Image.open(BytesIO(data)) as image:
            if image.format != fmt or image.width * image.height > MAX_IMAGE_PIXELS or getattr(image, "is_animated", False):
                raise HTTPException(400, "Invalid image format, animation or resolution")
            image.verify()
        with Image.open(BytesIO(data)) as image:
            image = ImageOps.exif_transpose(image)
            mode = "RGBA" if fmt != "JPEG" and ("A" in image.getbands() or "transparency" in image.info) else "RGB"
            converted = image.convert(mode)
            clean = Image.new(mode, converted.size)
            clean.paste(converted)
            output = BytesIO()
            clean.save(output, format=fmt)
            data = output.getvalue()
    except (UnidentifiedImageError, OSError, ValueError, SyntaxError, Image.DecompressionBombError):
        raise HTTPException(400, "Invalid or damaged image")
    if len(data) > MAX_PROFILE_IMAGE_SIZE:
        raise HTTPException(400, "Processed image exceeds 5 MB")
    return data, extension


def lock_user(db, user):
    return db.query(User).filter(User.id == user.id).populate_existing().with_for_update().one()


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

    return user_response(new_user)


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
        "user": user_response(user)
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

    return user_response(current_user)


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

    return user_response(current_user)


# ==========================================
# UPLOAD PROFILE PICTURE
# ADMIN AND TEACHER
# ==========================================

@router.post(
    "/profile-picture",
    response_model=UserResponse
)
def upload_profile_picture(
    file: UploadFile = File(...),
    current_user: User = Depends(require_roles("admin", "teacher")),
    db: Session = Depends(get_db)
):
    stored_path = None
    commit_started = False
    try:
        data, extension = validate_profile_image(
            file.file.read(MAX_PROFILE_IMAGE_SIZE + 1), file.content_type
        )
        current_user = lock_user(db, current_user)
        old_image_path = current_user.profile_image
        filename = f"{uuid4()}{extension}"
        stored_path = f"/uploads/users/{filename}"
        upload_file(USERS_BUCKET, filename, data, file.content_type)
        current_user.profile_image = stored_path
        db.flush()
        commit_started = True
        db.commit()
    except HTTPException:
        db.rollback()
        if not commit_started:
            delete_profile_image_file(stored_path)
        raise
    except Exception:
        db.rollback()
        if not commit_started:
            delete_profile_image_file(stored_path)
        logger.warning("User profile image upload failed")
        raise HTTPException(500, "Unable to upload profile picture")
    finally:
        file.file.close()
    if old_image_path and old_image_path != stored_path:
        delete_profile_image_file(old_image_path)
    return user_response(current_user)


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

    current_user = lock_user(db, current_user)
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

    return user_response(current_user)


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