from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session
from sqlalchemy import select

from app.db.models.user import User
from app.core.security import decode_access_token
from app.db.session import get_db

bearer_scheme = HTTPBearer(auto_error=False)

def get_current_user(creds: HTTPAuthorizationCredentials | None = Depends(bearer_scheme), db: Session = Depends(get_db)) -> User:
    unauthorized = HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired token")

    if creds is None:
        raise unauthorized

    payload = decode_access_token(creds.credentials)
    if payload is None:
        raise unauthorized

    user = db.scalar(select(User).where(User.email == payload.get("sub")))
    if user is None or not user.is_active or user.token_version != payload.get("ver"):
        raise unauthorized

    return user