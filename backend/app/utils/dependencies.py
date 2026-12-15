from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.orm import Session
from jose import JWTError, jwt

from app.database.connection import get_db
from app.models.user import User
from app.utils.security import SECRET_KEY, ALGORITHM


# ==========================================
# SECURITY CONFIGURATION
# ==========================================

security = HTTPBearer()


# ==========================================
# GET CURRENT AUTHENTICATED USER
# ==========================================

def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security),
    db: Session = Depends(get_db)
):
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Invalid or expired authentication token",
        headers={"WWW-Authenticate": "Bearer"}
    )

    try:
        token = credentials.credentials

        # Decode and validate JWT token
        payload = jwt.decode(
            token,
            SECRET_KEY,
            algorithms=[ALGORITHM],
            options={
                "require_exp": True,
                "require_sub": True
            }
        )

        # Extract user ID
        user_id = payload.get("sub")

        if not isinstance(user_id, str) or not user_id.strip():
            raise credentials_exception

    except JWTError:
        raise credentials_exception

    # Find user in database
    user = (
        db.query(User)
        .filter(User.id == user_id)
        .first()
    )

    # Reject deleted or nonexistent users
    if not user:
        raise credentials_exception

    return user


# ==========================================
# CHECK ACTIVE USER
# ==========================================

def get_current_active_user(
    current_user: User = Depends(get_current_user)
):
    if not current_user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Your account is inactive"
        )

    return current_user


# ==========================================
# ROLE-BASED ACCESS CONTROL
# ==========================================

def require_roles(*allowed_roles: str):

    def role_checker(
        current_user: User = Depends(get_current_active_user)
    ):
        if current_user.role not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have permission to access this resource"
            )

        return current_user

    return role_checker