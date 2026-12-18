import bcrypt
import jwt
import hashlib, secrets
from datetime import datetime, timedelta, timezone
from app.core.config import settings

BCRYPT_ROUNDS = 12

def hash_password(password: str):
    salt = bcrypt.gensalt(rounds=BCRYPT_ROUNDS)
    return bcrypt.hashpw(password.encode("utf-8"), salt).decode("utf-8")

def verify_password(password: str, password_digest: str) -> bool:
    try:
        return bcrypt.checkpw(password.encode("utf-8"), password_digest.encode("utf-8"))
    except ValueError:
        return False

def create_access_token(email: str, token_version: int) -> str:
    now = datetime.now(timezone.utc)
    payload = {
        "type": "access",
        "sub": str(email),
        "ver": token_version,
        "iat": now,
        "exp": now + timedelta(minutes= settings.jwt_access_token_expire_minutes)
    }
    return jwt.encode(payload, settings.jwt_secret_key, algorithm=settings.jwt_algorithm)

def decode_access_token(token: str) -> dict | None:
    try:
        payload = jwt.decode(
            token,
            settings.jwt_secret_key,
            algorithms=[settings.jwt_algorithm],
            options={"require": ["exp", "iat", "sub", "type", "ver"]}
        )
    except jwt.PyJWTError:
        return None
    if payload.get("type") != "access":
        return None
    return payload

def generate_refresh_token() -> str:
    return secrets.token_urlsafe(48)

def hash_refresh_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()