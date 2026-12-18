from datetime import datetime
from typing import Annotated

from pydantic import BaseModel, Field, StringConstraints, ConfigDict, field_validator

Title = Annotated[str, StringConstraints(min_length=1, max_length=200, strip_whitespace=True)]

class NoteCreate(BaseModel):
    title: Title
    content: str = Field(default="", max_length=50_000)
    project_id: int | None = None

class NoteUpdate(BaseModel):
    title: Title | None = None
    content: str | None = Field(default=None, max_length=50_000)
    project_id: int | None = None

    @field_validator("title", "content")
    @classmethod
    def not_null(cls, v):
        if v is None:
            raise ValueError("must not be None")
        return v

class NoteOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    content: str
    project_id: int | None
    created_at: datetime
    updated_at: datetime

