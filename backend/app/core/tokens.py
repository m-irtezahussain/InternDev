from datetime import datetime, timezone, timedelta
import secrets

from sqlalchemy import update
from sqlalchemy.orm import Session

from app.db.models.user import User
from app.db.models.refresh_token import RefreshToken
from app.schemas.session import TokenResponse
from app.core.security import generate_refresh_token, hash_refresh_token, create_access_token
from app.core.config import settings

def issue_token(db: Session, user: User, family_id: str | None = None) -> TokenResponse:
    raw = generate_refresh_token()
    db.add(RefreshToken(
        user_id=user.id,
        token_hash=hash_refresh_token(raw),
        family_id=family_id or secrets.token_hex(16),
        expires_at = datetime.now(timezone.utc) + timedelta(days=settings.refresh_token_expiration_days)
    ))
    return TokenResponse(
        owner_id=user.id,
        token=create_access_token(user.email, user.token_version),
        refresh_token=raw,
        expires_in=settings.jwt_access_token_expire_minutes * 60,
    )

def revoke_all_sessions(db: Session, user: User) -> None:
    db.execute(
        update(RefreshToken)
        .where(RefreshToken.user_id == user.id, RefreshToken.revoked_at.is_(None))
        .values(revoked_at=datetime.now(timezone.utc))
    )
    user.token_version += 1
    