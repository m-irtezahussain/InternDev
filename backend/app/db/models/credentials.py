from datetime import datetime, timezone

from sqlalchemy import String, ForeignKey, UniqueConstraint, Text, func, DateTime, SmallInteger
from sqlalchemy.orm import  Mapped, mapped_column

from app.db.base import Base

class Credential(Base):
    __tablename__ = "credentials"
    __table_args__ = (
        UniqueConstraint("user_id", "crypto_id", name="uq_credentials_user_crypto_id"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    project_id: Mapped[int | None] = mapped_column(ForeignKey("projects.id", ondelete="SET NULL"), index=True, default=None)

    crypto_id: Mapped[str] = mapped_column(String(36))
    payload: Mapped[str] = mapped_column(Text)
    encryption_version: Mapped[int] = mapped_column(SmallInteger(), default=1, server_default="1")
    revision: Mapped[int] = mapped_column(default=1, server_default="1")

    last_revealed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), default=None
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )
