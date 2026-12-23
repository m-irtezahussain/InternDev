from app.db.base import Base
from sqlalchemy import DateTime, String, func
from sqlalchemy.orm import mapped_column, Mapped
from datetime import datetime, timezone

class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    email: Mapped[str] = mapped_column(String(255), nullable=False, unique=True, index=True)
    password_digest: Mapped[str] = mapped_column(String(255))

    vault_salt: Mapped[str | None] = mapped_column(String(22), default=None)
    wrapped_vault_key: Mapped[str | None] = mapped_column(String(96), default=None)
    recovery_wrapped_key: Mapped[str | None] = mapped_column(String(96), default=None)
    recovery_digest: Mapped[str | None] = mapped_column(String(255), default=None)
    vault_version: Mapped[int] = mapped_column(default=0, server_default="0")

    is_active: Mapped[bool] = mapped_column(default=True)
    token_version: Mapped[int] = mapped_column(default=0, server_default="0")
    failed_login_attempts: Mapped[int] = mapped_column(default=0, server_default="0")
    locked_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), default=None)
    last_login_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), default=None)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )