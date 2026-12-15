from pydantic import BaseModel, ConfigDict, field_validator, StringConstraints, EmailStr
from typing import Annotated
from datetime import datetime


Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=50)]

class CreateUser(BaseModel):
    name: Name
    email: EmailStr
    password: str

    @field_validator("email")
    @classmethod
    def normalize_email(cls, v: str) -> str:
        return v.strip().lower()

    @field_validator("password")
    @classmethod
    def normalize_password(cls, v: str) -> str:
        if len(v) < 8:
            raise ValueError("Password must be 8 characters long atleast.")
        return v

class ResetPassword(BaseModel):
    old_pw: str
    new_pw: str

    @field_validator("new_pw")
    @classmethod
    def validate_pw(cls, v: str) -> str:
        if len(v) < 8:
            raise ValueError("Password must be 8 characters long atleast.")
        return v

class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    email: str
    is_active: bool
    created_at: datetime
    
