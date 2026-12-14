from fastapi import APIRouter, Depends, HTTPException, status

from sqlalchemy.orm import Session
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.schemas.user import UserOut, CreateUser
from app.schemas.session import LoginRequest, TokenResponse
from app.db.models.user import User
from app.db.session import get_db
from app.core.security import hash_password, verify_password, create_access_token
from app.core.config import settings

from datetime import timezone, datetime


router = APIRouter(prefix="/auth", tags=["auth"])
DUMMY_DIGEST = hash_password("dummy-password-for-timing")


@router.post("/register", response_model=UserOut, status_code=status.HTTP_201_CREATED, summary="Register a new user")
def register(payload: CreateUser, db: Session = Depends(get_db)):
    existing = db.scalar(select(User).where(User.email == payload.email))
    if existing is not None:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Something went wrong while signing up.")
    
    user = User(
        name=payload.name,
        email=payload.email,
        password_digest=hash_password(payload.password),
    )

    db.add(user)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Something went wrong while signing up.")
    
    db.refresh(user)
    return user

@router.post("/login", response_model=TokenResponse, status_code=status.HTTP_200_OK, summary="Login with any user")
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.email == payload.email))
    if user is None:
        verify_password(payload.password, DUMMY_DIGEST)
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid credentials.")
    
    if not verify_password(payload.password, user.password_digest):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid credentials.")
    
    if not user.is_active:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Account disabled.")
    
    user.last_login_at = datetime.utcnow()
    db.commit()

    return TokenResponse(
        token=create_access_token(user.email),
        token_type="bearer",
        expires_in=settings.jwt_access_token_expire_minutes * 60
    )