from typing import Annotated, Literal
from datetime import datetime
from pydantic import Field, BaseModel, ConfigDict

MAX_INT32 = 2_147_483_647   
PosInt = Annotated[int, Field(gt=0, le=MAX_INT32)]

CRYPTO_ID_REGEX = (r"^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$")

Payload = Annotated[str, Field(min_length=55, max_length=90_000, pattern=r"^[A-Za-z0-9_-]+$")]

class _Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")

class CredentialCreate(_Strict):
    owner_id: PosInt
    crypto_id: str = Field(pattern=CRYPTO_ID_REGEX)
    payload: Payload
    encryption_version: Literal[1] = 1
    project_id: PosInt | None = None

class CredentialUpdate(_Strict):
    owner_id: PosInt
    expected_revision: PosInt = Field(ge=1)
    payload: Payload
    encryption_version: Literal[1] = 1
    project_id: PosInt | None = None

class CredentialOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    crypto_id: str
    payload: str
    encryption_version: int
    revision: int
    project_id: int | None
    last_revealed_at: datetime | None
    created_at: datetime
    updated_at: datetime

class RevealOut(BaseModel):
    last_revealed_at: datetime | None

    