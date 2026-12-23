from pydantic import BaseModel, EmailStr, Field, field_validator, model_validator

from app.schemas.vault import AuthKey

class LoginRequest(BaseModel):
    email: EmailStr
    password: str | None = Field(default=None,max_length=180)
    auth_key: AuthKey | None = None

    @model_validator(mode="after")
    def one_credential(self):
        if bool(self.password)==bool(self.auth_key):raise ValueError("Supply exactly one credential")
        return self

    @field_validator("email")
    @classmethod
    def normalize_email(cls, v: str) -> str:
        return v.strip().lower()

class TokenResponse(BaseModel):
    owner_id: int
    token: str
    refresh_token: str
    token_type: str = "bearer"
    expires_in: int