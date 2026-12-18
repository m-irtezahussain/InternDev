from typing import Annotated
from datetime import datetime

from pydantic import BaseModel, StringConstraints, Field, field_validator, ConfigDict

Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]

class ProjectCreate(BaseModel):
    name: Name
    description: str | None = Field(default=None, max_length=2000)

class UpdateProject(BaseModel):
    name: Name | None = None
    description: str | None = Field(default=None, max_length=2000)

    @field_validator('name')
    @classmethod
    def name_not_null(cls, v: str):
        if v is None:
            raise ValueError("Name can not be null.")
        return v

class ProjectOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    description: str | None
    created_at: datetime
    updated_at: datetime
