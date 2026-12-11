from datetime import date, datetime, time, timedelta
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import or_, func
from sqlalchemy.orm import Session, joinedload

from app.database.connection import get_db
from app.models.activity_log import ActivityLog
from app.utils.dependencies import require_roles


router = APIRouter(
    prefix="/activity-logs",
    tags=["Activity Logs"]
)


# ==========================================
# HELPER: FORMAT ACTIVITY
# ==========================================

def format_activity(activity):

    user = activity.user

    return {
        "id": activity.id,
        "user_id": activity.user_id,
        "user_name": user.name if user else "Deleted User",
        "user_email": user.email if user else None,
        "user_role": user.role if user else None,
        "action": activity.action,
        "entity_type": activity.entity_type,
        "entity_id": activity.entity_id,
        "description": activity.description,
        "ip_address": activity.ip_address,
        "created_at": (
            activity.created_at.isoformat()
            if activity.created_at else None
        )
    }


# ==========================================
# ACTIVITY SUMMARY
# ==========================================

@router.get("/summary")
def activity_summary(
    db: Session = Depends(get_db),
    current_user=Depends(require_roles("admin"))
):

    total_activities = db.query(
        func.count(ActivityLog.id)
    ).scalar() or 0

    today_start = datetime.combine(
        date.today(),
        time.min
    )

    tomorrow_start = today_start + timedelta(days=1)

    today_activities = db.query(
        func.count(ActivityLog.id)
    ).filter(
        ActivityLog.created_at >= today_start,
        ActivityLog.created_at < tomorrow_start
    ).scalar() or 0

    total_users = db.query(
        func.count(func.distinct(ActivityLog.user_id))
    ).filter(
        ActivityLog.user_id.isnot(None)
    ).scalar() or 0

    return {
        "total_activities": total_activities,
        "today_activities": today_activities,
        "users_with_activities": total_users
    }


# ==========================================
# GET ALL ACTIVITY LOGS
# ==========================================

@router.get("/")
def get_activity_logs(
    search: Optional[str] = Query(None),
    user_id: Optional[str] = Query(None),
    action: Optional[str] = Query(None),
    entity_type: Optional[str] = Query(None),
    start_date: Optional[date] = Query(None),
    end_date: Optional[date] = Query(None),
    sort_order: str = Query("desc", pattern="^(asc|desc)$"),
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=500),

    db: Session = Depends(get_db),
    current_user=Depends(require_roles("admin"))
):

    query = db.query(ActivityLog).options(
        joinedload(ActivityLog.user)
    )

    # Search
    if search:

        search_term = f"%{search.strip()}%"

        query = query.join(
            ActivityLog.user,
            isouter=True
        ).filter(
            or_(
                ActivityLog.action.ilike(search_term),
                ActivityLog.description.ilike(search_term),
                ActivityLog.entity_type.ilike(search_term),
                ActivityLog.entity_id.ilike(search_term),
                ActivityLog.user.has(
                    # Search user's name and email
                    __import__(
                        "sqlalchemy"
                    ).or_(
                        __import__(
                            "sqlalchemy"
                        ).func.lower(
                            __import__(
                                "sqlalchemy"
                            ).literal_column("users.name")
                        ).like(search_term.lower()),
                        __import__(
                            "sqlalchemy"
                        ).func.lower(
                            __import__(
                                "sqlalchemy"
                            ).literal_column("users.email")
                        ).like(search_term.lower())
                    )
                )
            )
        )

    # User filter
    if user_id:
        query = query.filter(
            ActivityLog.user_id == user_id
        )

    # Action filter
    if action:
        query = query.filter(
            ActivityLog.action.ilike(f"%{action.strip()}%")
        )

    # Entity filter
    if entity_type:
        query = query.filter(
            ActivityLog.entity_type.ilike(
                f"%{entity_type.strip()}%"
            )
        )

    # Date filters
    if start_date:
        query = query.filter(
            ActivityLog.created_at >= datetime.combine(
                start_date,
                time.min
            )
        )

    if end_date:
        query = query.filter(
            ActivityLog.created_at < datetime.combine(
                end_date + timedelta(days=1),
                time.min
            )
        )

    if start_date and end_date and start_date > end_date:
        raise HTTPException(
            status_code=400,
            detail="Start date cannot be after end date."
        )

    total = query.count()

    # Sorting
    if sort_order == "asc":
        query = query.order_by(
            ActivityLog.created_at.asc()
        )
    else:
        query = query.order_by(
            ActivityLog.created_at.desc()
        )

    activities = query.offset(skip).limit(limit).all()

    return {
        "total": total,
        "skip": skip,
        "limit": limit,
        "activities": [
            format_activity(activity)
            for activity in activities
        ]
    }