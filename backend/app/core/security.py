import bcrypt
import jwt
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

def create_access_token(email: str) -> str:
    now = datetime.now(timezone.utc)
    payload = {
        "type": "access",
        "sub": str(email),
        "iat": now,
        "exp": now + timedelta(minutes= settings.jwt_access_token_expire_minutes)
    }
    return jwt.encode(payload, settings.jwt_secret_key, algorithm=settings.jwt_algorithm)