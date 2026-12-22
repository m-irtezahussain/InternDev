from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, Field, StringConstraints, ConfigDict, field_validator, model_validator

from app.services.note_content import validate_note_content

Title = Annotated[str, StringConstraints(min_length=1, max_length=200, strip_whitespace=True)]

class NoteCreate(BaseModel):
    title: Title
    content: str = Field(default="", max_length=200_000)
    content_format: Literal["plain", "tiptap"] = "plain"
    project_id: int | None = None

    @model_validator(mode="after")
    def valid_content(self):
        validate_note_content(self.content, self.content_format)
        return self

class NoteUpdate(BaseModel):
    content_format: Literal["plain", "tiptap"] | None = None
    title: Title | None = None
    content: str | None = Field(default=None, max_length=200_000)
    project_id: int | None = None

    @field_validator("title", "content", "content_format")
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
    content_format: Literal["plain", "tiptap"]
    project_id: int | None
    created_at: datetime
    updated_at: datetime

