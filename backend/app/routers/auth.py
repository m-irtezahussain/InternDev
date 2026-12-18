from fastapi import APIRouter, Depends, HTTPException, status

from sqlalchemy.orm import Session
from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError

from app.schemas.user import UserOut, CreateUser, ResetPassword
from app.schemas.session import LoginRequest, TokenResponse
from app.schemas.refresh import RefreshRequest
from app.db.models.user import User
from app.db.models.refresh_token import RefreshToken
from app.db.session import get_db
from app.core.deps import get_current_user
from app.core.security import hash_password, verify_password, create_access_token, hash_refresh_token
from app.core.config import settings
from app.core.rate_limit import RateLimiter
from app.core.tokens import issue_token, revoke_all_sessions

from datetime import timezone, datetime, timedelta


router = APIRouter(prefix="/auth", tags=["auth"])
DUMMY_DIGEST = hash_password("dummy-password-for-timing")
limit_login = RateLimiter(limit=10, window_seconds=60)
limit_register = RateLimiter(limit=5, window_seconds=60)


@router.post("/register", response_model=UserOut, status_code=status.HTTP_201_CREATED, dependencies=[Depends(limit_register)], summary="Register a new user")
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

@router.post("/login", response_model=TokenResponse, status_code=status.HTTP_200_OK, dependencies=[Depends(limit_login)], summary="Login with any user")
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.email == payload.email))
    if user is None:
        verify_password(payload.password, DUMMY_DIGEST)
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid credentials.")
    
    now = datetime.now(timezone.utc)

    if user.locked_until and user.locked_until > now:
        retry = int((user.locked_until - now).total_seconds()) + 1
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Account locked. Please try again later.", headers={"Retry-After": str(retry)})
    
    if not verify_password(payload.password, user.password_digest):
        user.failed_login_attempts += 1
        if user.failed_login_attempts >= settings.max_failed_logins:
            user.locked_until = now + timedelta(minutes=settings.lockout_minutes)
            user.failed_login_attempts = 0
        db.commit()
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid credentials.")
    
    if not user.is_active:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Account disabled.")

    tokens = issue_token(db=db, user=user)

    user.failed_login_attempts = 0
    user.locked_until = None
    user.last_login_at = now
    db.commit()
    return tokens

@router.post("/refresh", response_model=TokenResponse)
def refresh(payload: RefreshRequest, db: Session = Depends(get_db)):
    unauthorized = HTTPException(status_code=401, detail="Invalid or expired refresh token")

    token = db.scalar(select(RefreshToken).where(RefreshToken.token_hash == hash_refresh_token(payload.refresh_token)).with_for_update())
    if token is None:
        raise unauthorized
    
    if token.revoked_at is not None:
        db.execute(
            update(RefreshToken).where(RefreshToken.family_id == token.family_id, RefreshToken.revoked_at.is_(None))
            .values(revoked_at=datetime.now(timezone.utc))
        )
        db.commit()
        raise unauthorized

    if token.expires_at <= datetime.now(timezone.utc):
        raise unauthorized
    
    user = db.get(User, token.user_id)
    if user is None or not user.is_active:
        raise unauthorized
    
    token.revoked_at = datetime.now(timezone.utc)
    tokens = issue_token(db, user, family_id=token.family_id)
    db.commit()

    return tokens


@router.post("/reset-password", response_model=TokenResponse, status_code=status.HTTP_200_OK, summary="Reset password for any user")
def reset_password(payload: ResetPassword, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if not verify_password(payload.old_pw, current_user.password_digest):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid credentials.")
    
    current_user.password_digest = hash_password(payload.new_pw)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Something went wrong while resetting password.")

    revoke_all_sessions(db, current_user)
    tokens = issue_token(db, current_user)
    db.commit()
    return tokens
    
    

@router.post("/logout")
def logout(payload: RefreshRequest, db: Session = Depends(get_db)):
    token = db.scalar(select(RefreshToken).where(
        RefreshToken.token_hash == hash_refresh_token(payload.refresh_token)))
    if token and token.revoked_at is None:
        token.revoked_at = datetime.now(timezone.utc)
        db.commit()
    return {"message": "Logged out"}


@router.post("/logout-all")
def logout_all(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    revoke_all_sessions(db, current_user)
    db.commit()
    return {"message": "All sessions terminated"}

@router.get("/me", response_model=UserOut)
def me(user: User = Depends(get_current_user)) -> User:
    return user
