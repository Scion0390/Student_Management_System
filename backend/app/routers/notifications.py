
from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    status
)

from sqlalchemy.orm import Session

from app.database.connection import get_db

from app.models.notification import Notification
from app.models.user import User

from app.schemas.notification import (
    NotificationCreate,
    NotificationResponse
)

from app.utils.dependencies import require_roles


router = APIRouter(
    prefix="/notifications",
    tags=["Notifications"]
)


# ==========================================
# GET MY NOTIFICATIONS
# TEACHER ONLY
# ==========================================

@router.get(
    "/my",
    response_model=list[NotificationResponse]
)
def get_my_notifications(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("teacher"))
):

    notifications = db.query(Notification).filter(
        Notification.recipient_id == str(current_user.id)
    ).order_by(
        Notification.created_at.desc()
    ).all()

    return notifications


# ==========================================
# GET UNREAD NOTIFICATION COUNT
# TEACHER ONLY
# ==========================================

@router.get("/my/unread-count")
def get_unread_notification_count(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("teacher"))
):

    unread_count = db.query(Notification).filter(
        Notification.recipient_id == str(current_user.id),
        Notification.is_read.is_(False)
    ).count()

    return {
        "unread_count": unread_count
    }


# ==========================================
# MARK SINGLE NOTIFICATION AS READ
# TEACHER ONLY
# ==========================================

@router.patch("/my/{notification_id}/read")
def mark_notification_as_read(
    notification_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("teacher"))
):

    notification = db.query(Notification).filter(
        Notification.id == notification_id,
        Notification.recipient_id == str(current_user.id)
    ).first()

    if not notification:

        raise HTTPException(
            status_code=404,
            detail="Notification not found."
        )

    notification.is_read = True

    db.commit()

    return {
        "message": "Notification marked as read.",
        "notification_id": notification.id,
        "is_read": notification.is_read
    }


# ==========================================
# MARK ALL NOTIFICATIONS AS READ
# TEACHER ONLY
# ==========================================

@router.patch("/my/read-all")
def mark_all_notifications_as_read(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("teacher"))
):

    query = db.query(Notification).filter(
        Notification.recipient_id == str(current_user.id),
        Notification.is_read.is_(False)
    )

    updated_count = query.count()

    query.update(
        {
            Notification.is_read: True
        },
        synchronize_session=False
    )

    db.commit()

    return {
        "message": "All notifications marked as read.",
        "updated_count": updated_count
    }


# ==========================================
# DELETE SINGLE NOTIFICATION
# TEACHER ONLY
# ==========================================

@router.delete("/my/{notification_id}")
def delete_my_notification(
    notification_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("teacher"))
):

    notification = db.query(Notification).filter(
        Notification.id == notification_id,
        Notification.recipient_id == str(current_user.id)
    ).first()

    if not notification:

        raise HTTPException(
            status_code=404,
            detail="Notification not found."
        )

    db.delete(notification)

    db.commit()

    return {
        "message": "Notification deleted successfully.",
        "notification_id": notification_id
    }


# ==========================================
# CREATE NOTIFICATION
# ADMIN ONLY
# ==========================================

@router.post(
    "/",
    response_model=NotificationResponse,
    status_code=status.HTTP_201_CREATED
)
def create_notification(
    notification_data: NotificationCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin"))
):

    # VERIFY RECIPIENT

    recipient = db.query(User).filter(
        User.id == notification_data.recipient_id,
        User.is_active.is_(True)
    ).first()

    if not recipient:

        raise HTTPException(
            status_code=404,
            detail="Recipient not found or inactive."
        )

    # CREATE NOTIFICATION

    notification = Notification(
        recipient_id=str(recipient.id),
        sender_id=str(current_user.id),
        title=notification_data.title.strip(),
        message=notification_data.message.strip(),
        notification_type=notification_data.notification_type.strip(),
        is_read=False
    )

    db.add(notification)

    db.commit()

    db.refresh(notification)

    return notification
