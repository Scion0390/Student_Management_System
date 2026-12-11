from pydantic import BaseModel, ConfigDict
from typing import Optional
from datetime import datetime


# Data returned by the backend
class ActivityLogResponse(BaseModel):
    id: int
    user_id: Optional[str] = None
    action: str
    entity_type: Optional[str] = None
    entity_id: Optional[str] = None
    description: str
    ip_address: Optional[str] = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)