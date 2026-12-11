
from datetime import datetime
from typing import Optional

from pydantic import (
    BaseModel,
    ConfigDict,
    Field
)


# ==========================================
# CREATE NOTIFICATION
# ==========================================

class NotificationCreate(BaseModel):

    recipient_id: str

    title: str = Field(
        min_length=1,
        max_length=150
    )

    message: str = Field(
        min_length=1
    )

    notification_type: str = Field(
        default="General",
        max_length=50
    )


# ==========================================
# UPDATE NOTIFICATION
# ==========================================

class NotificationUpdate(BaseModel):

    is_read: Optional[bool] = None


# ==========================================
# NOTIFICATION RESPONSE
# ==========================================

class NotificationResponse(BaseModel):

    id: str

    recipient_id: str

    title: str

    message: str

    notification_type: str

    is_read: bool

    created_at: datetime

    model_config = ConfigDict(
        from_attributes=True
    )
