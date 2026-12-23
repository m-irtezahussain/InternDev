from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID
from pydantic import BaseModel, ConfigDict, Field, StringConstraints

AuthKey = Annotated[str, StringConstraints(pattern=r"^[A-Za-z0-9_-]{43}$")]
Salt = Annotated[str, StringConstraints(pattern=r"^[A-Za-z0-9_-]{22}$")]
WrappedKey = Annotated[str, StringConstraints(pattern=r"^[A-Za-z0-9_-]{96}$")]
Ciphertext = Annotated[str, StringConstraints(min_length=55,max_length=2_000_000,pattern=r"^[A-Za-z0-9_-]+$")]

class VaultSetup(BaseModel):
    model_config=ConfigDict(extra="forbid")
    expected_owner_id: int | None = Field(default=None,gt=0)
    salt: Salt
    auth_key: AuthKey
    wrapped_vault_key: WrappedKey
    recovery_wrapped_key: WrappedKey
    recovery_auth: AuthKey
    vault_version: Literal[1] = 1

class VaultStatus(BaseModel):
    owner_id: int
    email: str
    salt: str | None
    wrapped_vault_key: str | None
    recovery_wrapped_key: str | None
    vault_version: int
    remaining: int

class EncryptedWrite(BaseModel):
    model_config=ConfigDict(extra="forbid")
    owner_id: int
    crypto_id: UUID
    payload: Ciphertext
    encryption_version: Literal[1]
    expected_revision: int = Field(default=0,ge=0)
    project_id: int | None = Field(default=None,gt=0)

class EncryptedItem(BaseModel):
    model_config=ConfigDict(from_attributes=True)
    id: int
    user_id: int
    crypto_id: str
    payload: str | None
    encryption_version: int
    revision: int
    project_id: int | None = None
    created_at: datetime
    updated_at: datetime

class LegacyItem(BaseModel):
    id: int
    user_id: int
    crypto_id: str
    revision: int
    project_id: int | None = None
    name: str | None = None
    description: str | None = None
    title: str | None = None
    content: str | None = None
    content_format: str | None = None

class LoginParameters(BaseModel):
    legacy: bool
    salt: str
    vault_version: Literal[1] = 1

class RecoveryParameters(BaseModel):
    recovery_wrapped_key: str
