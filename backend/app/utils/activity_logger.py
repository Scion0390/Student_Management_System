from sqlalchemy.orm import Session

from app.models.activity_log import ActivityLog


def log_activity(
    db: Session,
    action: str,
    description: str,
    user_id: str = None,
    entity_type: str = None,
    entity_id: str = None,
    ip_address: str = None
):
    activity = ActivityLog(
        user_id=user_id,
        action=action,
        description=description,
        entity_type=entity_type,
        entity_id=str(entity_id) if entity_id is not None else None,
        ip_address=ip_address
    )

    db.add(activity)

    return activity