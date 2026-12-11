from app.schemas.user import (
    UserCreate,
    UserLogin,
    UserResponse
)

from app.schemas.student import (
    StudentCreate,
    StudentUpdate,
    StudentResponse
)

from app.schemas.course import (
    CourseCreate,
    CourseUpdate,
    CourseResponse
)

from app.schemas.subject import (
    SubjectCreate,
    SubjectUpdate,
    SubjectResponse
)

from app.schemas.teacher import (
    TeacherCreate,
    TeacherUpdate,
    TeacherResponse
)

from app.schemas.course_seat import (
    CourseSeatCreate,
    CourseSeatUpdate,
    CourseSeatResponse
)

from app.schemas.attendance import (
    AttendanceCreate,
    AttendanceUpdate,
    AttendanceResponse
)

from app.schemas.fee import (
    FeeCreate,
    FeeUpdate,
    FeeResponse
)

from app.schemas.notification import (
    NotificationCreate,
    NotificationUpdate,
    NotificationResponse
)

from app.schemas.teacher_attendance import (
    TeacherAttendanceResponse,
    TeacherAttendanceUpdate
)

from app.schemas.timetable import (
    TimetableCreate,
    TimetableUpdate,
    TimetableResponse
)

from app.schemas.examination import (
    ExaminationCreate,
    ExaminationUpdate,
    ExaminationResponse
)

from app.schemas.student_document import (
    StudentDocumentCreate,
    StudentDocumentResponse
)

from app.schemas.activity_log import ActivityLogResponse