import logging
import uuid
from io import BytesIO
from pathlib import Path
from typing import List

from fastapi import APIRouter, Depends, HTTPException, status, UploadFile, File
from PIL import Image, ImageOps, UnidentifiedImageError
from sqlalchemy.orm import Session, selectinload
from sqlalchemy.exc import IntegrityError

from app.database.connection import get_db
from app.models.teacher import Teacher
from app.models.subject import Subject
from app.models.user import User
from app.models.timetable import Timetable
from app.models.teacher_attendance import TeacherAttendance
from app.models.attendance import Attendance
from app.schemas.teacher import TeacherCreate, TeacherUpdate, TeacherResponse
from app.utils.dependencies import require_roles
from app.utils.security import get_password_hash
from app.utils.activity_logger import log_activity

router = APIRouter(prefix='/teachers', tags=['Teacher Management'])
logger = logging.getLogger(__name__)
BASE_DIR = Path(__file__).resolve().parents[1]
UPLOAD_DIR = BASE_DIR / 'uploads' / 'teachers'
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
MAX_IMAGE_SIZE = 5 * 1024 * 1024
MAX_IMAGE_PIXELS = 16_000_000
ALLOWED_IMAGE_TYPES = {'image/jpeg': ('JPEG', '.jpg'), 'image/png': ('PNG', '.png'), 'image/webp': ('WEBP', '.webp')}


def teacher_response(teacher):
    return dict(id=teacher.id, user_id=teacher.user_id,
                name=teacher.user.name, age=teacher.user.age, email=teacher.user.email,
                employee_id=teacher.employee_id, phone=teacher.phone,
                qualification=teacher.qualification, is_active=teacher.is_active,
                subject_ids=[s.id for s in teacher.subjects], profile_image=teacher.profile_image)


def clean_text(value, field, minimum=2):
    if value is None or len(value.strip()) < minimum:
        raise HTTPException(400, f'Invalid {field}')
    return value.strip()


def validate_subjects(db, subject_ids):
    if not subject_ids:
        raise HTTPException(400, 'Please assign at least one subject')
    if len(set(subject_ids)) != len(subject_ids):
        raise HTTPException(400, 'Duplicate subjects are not allowed')
    subjects = db.query(Subject).filter(Subject.id.in_(subject_ids), Subject.is_active.is_(True)).all()
    if len(subjects) != len(subject_ids):
        raise HTTPException(400, 'One or more selected subjects are invalid or inactive')
    return subjects


def find_teacher(db, teacher_id, lock=False):
    query = db.query(Teacher).filter(Teacher.id == teacher_id)
    if lock:
        query = query.with_for_update()
    teacher = query.first()
    if not teacher:
        raise HTTPException(404, 'Teacher not found')
    return teacher


def cleanup_image(stored_path):
    if not stored_path:
        return
    try:
        path = (BASE_DIR / stored_path.lstrip('/')).resolve()
        if path.is_relative_to(UPLOAD_DIR.resolve()) and path.is_file():
            path.unlink()
    except (OSError, ValueError):
        logger.warning('Unable to clean up teacher profile image')


@router.get('/subjects/available')
def get_available_subjects(db: Session = Depends(get_db), current_user: User = Depends(require_roles('admin'))):
    subjects = db.query(Subject).options(selectinload(Subject.courses)).filter(Subject.is_active.is_(True)).order_by(Subject.name.asc()).all()
    return [dict(id=s.id, name=s.name, code=s.code, course_ids=[c.id for c in s.courses], course_names=[c.name for c in s.courses]) for s in subjects]


@router.post('/', response_model=TeacherResponse, status_code=status.HTTP_201_CREATED)
def create_teacher(teacher_data: TeacherCreate, db: Session = Depends(get_db), current_user: User = Depends(require_roles('admin'))):
    try:
        email = str(teacher_data.email).strip().lower()
        employee_id = clean_text(teacher_data.employee_id, 'employee ID')
        if db.query(User).filter(User.email == email).first():
            raise HTTPException(400, 'This email is already registered')
        if db.query(Teacher).filter(Teacher.employee_id == employee_id).first():
            raise HTTPException(400, 'Employee ID already exists')
        subjects = validate_subjects(db, teacher_data.subject_ids)
        user = User(name=clean_text(teacher_data.name, 'name'), age=teacher_data.age,
                    email=email, hashed_password=get_password_hash(teacher_data.password), role='teacher', is_active=True)
        db.add(user)
        db.flush()
        teacher = Teacher(user_id=user.id, employee_id=employee_id,
                          phone=clean_text(teacher_data.phone, 'phone', 10),
                          qualification=clean_text(teacher_data.qualification, 'qualification'), subjects=subjects, is_active=True)
        db.add(teacher)
        db.flush()
        log_activity(db=db, action='Teacher Added', description=f'{user.name} was added successfully.', user_id=current_user.id, entity_type='Teacher', entity_id=teacher.id)
        result = teacher_response(teacher)
        db.commit()
        return result
    except IntegrityError:
        db.rollback()
        raise HTTPException(400, 'Unable to add teacher. Please check the details.')
    except Exception:
        db.rollback()
        raise


@router.get('/', response_model=List[TeacherResponse])
def get_teachers(db: Session = Depends(get_db), current_user: User = Depends(require_roles('admin'))):
    teachers = db.query(Teacher).options(selectinload(Teacher.user), selectinload(Teacher.subjects)).join(User, Teacher.user_id == User.id).order_by(Teacher.id.desc()).all()
    return [teacher_response(t) for t in teachers]


@router.get('/me/assignments')
def get_my_assignments(db: Session = Depends(get_db), current_user: User = Depends(require_roles('teacher'))):
    teacher = db.query(Teacher).options(selectinload(Teacher.subjects).selectinload(Subject.courses)).filter(Teacher.user_id == current_user.id, Teacher.is_active.is_(True)).first()
    if not teacher:
        raise HTTPException(404, 'Teacher profile not found or inactive')
    subjects = sorted([s for s in teacher.subjects if s.is_active], key=lambda s: s.name.lower())
    course_map = {c.id: c for s in subjects for c in s.courses if c.is_active}
    def course_response(c):
        return dict(id=c.id, name=c.name, code=c.code)
    courses = [course_response(c) for c in sorted(course_map.values(), key=lambda c: c.name.lower())]
    subject_list = [dict(id=s.id, name=s.name, code=s.code, courses=[course_response(c) for c in sorted([c for c in s.courses if c.is_active], key=lambda c: c.name.lower())]) for s in subjects]
    return dict(teacher_id=teacher.id, profile_image=teacher.profile_image, total_subjects=len(subject_list), total_courses=len(courses), subjects=subject_list, courses=courses)


def validate_image(data, content_type):
    if content_type not in ALLOWED_IMAGE_TYPES:
        raise HTTPException(400, 'Only JPG, PNG and WEBP images are allowed')
    if not data or len(data) > MAX_IMAGE_SIZE:
        raise HTTPException(400, 'Select an image no larger than 5 MB')
    expected_format, extension = ALLOWED_IMAGE_TYPES[content_type]
    try:
        with Image.open(BytesIO(data)) as image:
            if image.format != expected_format or image.width * image.height > MAX_IMAGE_PIXELS or getattr(image, 'is_animated', False):
                raise HTTPException(400, 'Invalid image format, animation or resolution (maximum 16 megapixels)')
            image.verify()
        with Image.open(BytesIO(data)) as image:
            image = ImageOps.exif_transpose(image)
            mode = 'RGBA' if expected_format != 'JPEG' and ('A' in image.getbands() or 'transparency' in image.info) else 'RGB'
            converted = image.convert(mode)
            clean = Image.new(mode, converted.size)
            clean.paste(converted)
            output = BytesIO()
            clean.save(output, format=expected_format)
            result = output.getvalue()
    except (UnidentifiedImageError, OSError, ValueError, SyntaxError, Image.DecompressionBombError):
        raise HTTPException(400, 'Invalid or damaged image')
    if len(result) > MAX_IMAGE_SIZE:
        raise HTTPException(400, 'Processed image exceeds 5 MB')
    return result, extension


@router.post('/{teacher_id}/profile-image')
def upload_teacher_profile_image(teacher_id: int, file: UploadFile = File(...), db: Session = Depends(get_db), current_user: User = Depends(require_roles('admin'))):
    stored_path = None
    commit_started = False
    try:
        data, extension = validate_image(file.file.read(MAX_IMAGE_SIZE + 1), file.content_type)
        teacher = find_teacher(db, teacher_id, lock=True)
        old_image = teacher.profile_image
        filename = f'{uuid.uuid4()}{extension}'
        stored_path = f'/uploads/teachers/{filename}'
        (UPLOAD_DIR / filename).write_bytes(data)
        teacher.profile_image = stored_path
        log_activity(db=db, action='Teacher Profile Image Updated', description=f"{teacher.user.name}'s profile image was updated.", user_id=current_user.id, entity_type='Teacher', entity_id=teacher.id)
        db.flush()
        commit_started = True
        db.commit()
    except HTTPException:
        db.rollback()
        if not commit_started:
            cleanup_image(stored_path)
        raise
    except Exception:
        db.rollback()
        if not commit_started:
            cleanup_image(stored_path)
        logger.warning('Teacher image update failed')
        raise HTTPException(500, 'Unable to upload teacher profile image')
    finally:
        file.file.close()
    cleanup_image(old_image)
    return dict(message='Teacher profile image uploaded successfully', profile_image=stored_path)


@router.get('/{teacher_id}', response_model=TeacherResponse)
def get_teacher(teacher_id: int, db: Session = Depends(get_db), current_user: User = Depends(require_roles('admin'))):
    return teacher_response(find_teacher(db, teacher_id))


@router.put('/{teacher_id}', response_model=TeacherResponse)
def update_teacher(teacher_id: int, teacher_data: TeacherUpdate, db: Session = Depends(get_db), current_user: User = Depends(require_roles('admin'))):
    try:
        teacher = find_teacher(db, teacher_id, lock=True)
        data = teacher_data.model_dump(exclude_unset=True)
        allowed = {'employee_id', 'age', 'phone', 'qualification', 'is_active', 'subject_ids'}
        if set(data) - allowed:
            raise HTTPException(400, 'Unsupported update fields')
        for field, value in data.items():
            if value is None:
                raise HTTPException(400, f'{field} cannot be null')
        if 'employee_id' in data:
            employee_id = clean_text(data['employee_id'], 'employee ID')
            if db.query(Teacher).filter(Teacher.employee_id == employee_id, Teacher.id != teacher.id).first():
                raise HTTPException(400, 'Employee ID already exists')
            teacher.employee_id = employee_id
        if 'phone' in data:
            teacher.phone = clean_text(data['phone'], 'phone', 10)
        if 'qualification' in data:
            teacher.qualification = clean_text(data['qualification'], 'qualification')
        if 'subject_ids' in data:
            teacher.subjects = validate_subjects(db, data['subject_ids'])
        if 'age' in data:
            teacher.user.age = data['age']
        if 'is_active' in data:
            teacher.is_active = data['is_active']
            teacher.user.is_active = data['is_active']
        log_activity(db=db, action='Teacher Updated', description=f"{teacher.user.name}'s record was updated successfully.", user_id=current_user.id, entity_type='Teacher', entity_id=teacher.id)
        db.flush()
        result = teacher_response(teacher)
        db.commit()
        return result
    except IntegrityError:
        db.rollback()
        raise HTTPException(400, 'Unable to update teacher details')
    except Exception:
        db.rollback()
        raise


@router.delete('/{teacher_id}')
def delete_teacher(teacher_id: int, db: Session = Depends(get_db), current_user: User = Depends(require_roles('admin'))):
    try:
        teacher = find_teacher(db, teacher_id, lock=True)
        teacher_name = teacher.user.name
        teacher_image = teacher.profile_image
        if db.query(Attendance).filter(Attendance.teacher_id == teacher_id).count() > 0:
            raise HTTPException(400, 'This teacher has student attendance records. Deletion is blocked to preserve attendance history. Reassign those records before deleting the teacher.')
        db.query(TeacherAttendance).filter(TeacherAttendance.teacher_id == teacher_id).delete(synchronize_session=False)
        db.query(Timetable).filter(Timetable.teacher_id == teacher_id).delete(synchronize_session=False)
        teacher.subjects.clear()
        teacher.user.is_active = False
        log_activity(db=db, action='Teacher Permanently Deleted', description=f"{teacher_name}'s teacher record was permanently deleted. The associated user account was retained and deactivated.", user_id=current_user.id, entity_type='Teacher', entity_id=teacher_id)
        db.delete(teacher)
        db.commit()
    except HTTPException:
        db.rollback()
        raise
    except IntegrityError:
        db.rollback()
        raise HTTPException(400, 'Teacher cannot be deleted because other records are still linked to this teacher.')
    except Exception:
        db.rollback()
        raise HTTPException(500, 'Unable to permanently delete teacher')
    cleanup_image(teacher_image)
    return dict(message='Teacher permanently deleted successfully', teacher_name=teacher_name, user_account='Preserved and deactivated')
