
from app.models.notification import Notification
from app.models.teacher import Teacher
from app.models.timetable import Timetable


def add_notification(
    db,
    recipient_id,
    title,
    message,
    notification_type="General",
    sender_id=None
):
    """
    Add a notification to the current database transaction.
    The calling route must commit the transaction.
    """

    if recipient_id is None:
        return None

    notification = Notification(
        recipient_id=str(recipient_id),
        sender_id=str(sender_id) if sender_id is not None else None,
        title=title,
        message=message,
        notification_type=notification_type
    )

    db.add(notification)

    return notification


def notify_teacher(
    db,
    teacher_id,
    title,
    message,
    notification_type="General"
):
    """
    Notify one teacher using the teacher's user_id.
    """

    teacher = (
        db.query(Teacher)
        .filter(Teacher.id == teacher_id)
        .first()
    )

    if not teacher or not teacher.user_id:
        return None

    return add_notification(
        db=db,
        recipient_id=teacher.user_id,
        title=title,
        message=message,
        notification_type=notification_type
    )


def notify_teachers_for_course_subject(
    db,
    course_id,
    subject_id,
    title,
    message,
    notification_type="General"
):
    """
    Notify teachers who have an active timetable assignment
    for the specified course and subject.
    """

    teacher_rows = (
        db.query(Timetable.teacher_id)
        .filter(
            Timetable.course_id == course_id,
            Timetable.subject_id == subject_id,
            Timetable.is_active.is_(True)
        )
        .distinct()
        .all()
    )

    teacher_ids = {
        row[0] for row in teacher_rows if row[0] is not None
    }

    notifications = []

    for teacher_id in teacher_ids:
        notification = notify_teacher(
            db=db,
            teacher_id=teacher_id,
            title=title,
            message=message,
            notification_type=notification_type
        )

        if notification:
            notifications.append(notification)

    return notifications


def notify_teachers_for_course(
    db,
    course_id,
    title,
    message,
    notification_type="General"
):
    """
    Notify teachers with an active timetable assignment
    for the specified course.
    """

    teacher_rows = (
        db.query(Timetable.teacher_id)
        .filter(
            Timetable.course_id == course_id,
            Timetable.is_active.is_(True)
        )
        .distinct()
        .all()
    )

    teacher_ids = {
        row[0] for row in teacher_rows if row[0] is not None
    }

    notifications = []

    for teacher_id in teacher_ids:
        notification = notify_teacher(
            db=db,
            teacher_id=teacher_id,
            title=title,
            message=message,
            notification_type=notification_type
        )

        if notification:
            notifications.append(notification)

    return notifications
