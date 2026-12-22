from fastapi import APIRouter, Depends, HTTPException, status, Query

from pydantic import ValidationError
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.deps import get_current_user, get_db
from app.schemas.note import NoteCreate, NoteOut, NoteUpdate
from app.db.models.notes import Note
from app.db.models.user import User
from app.routers.project import get_project_or_404

router = APIRouter(prefix="/notes", tags=["notes"])

def get_owned_note(note_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> Note:
    note = db.scalar(select(Note).where(Note.id == note_id, Note.user_id == user.id))
    if not note:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Note not found")
    return note

@router.post("/create", response_model=NoteOut, status_code=status.HTTP_201_CREATED)
def create_note(payload: NoteCreate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if payload.project_id is not None:
        project = get_project_or_404(db=db, user=user, project_id=payload.project_id)

    note = Note(user_id=user.id, **payload.model_dump())
    db.add(note)
    db.commit()
    db.refresh(note)
    return note

@router.get("", response_model=list[NoteOut])
def list_notes(
    project_id: int | None = Query(None),
    free: bool = Query(False),
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if project_id is not None and free:
        raise HTTPException(status_code=400, detail="Use either project_id or free, not both")

    stmt = select(Note).where(Note.user_id == user.id)
    if project_id is not None:
        stmt = stmt.where(Note.project_id == project_id)
    elif free:
        stmt = stmt.where(Note.project_id.is_(None))

    stmt = stmt.order_by(Note.updated_at.desc(), Note.id.desc()).limit(limit).offset(offset)
    return db.scalars(stmt).all()

@router.get("/{note_id}", response_model=NoteOut, status_code=status.HTTP_200_OK)
def get_note(note: Note = Depends(get_owned_note)):
    return note

@router.post("/{note_id}", response_model=NoteOut, status_code=status.HTTP_200_OK)
def update_note(payload: NoteUpdate, note: Note = Depends(get_owned_note), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    data = payload.model_dump(exclude_unset=True)
    if data.get("project_id") is not None:
        project = get_project_or_404(db=db, user=user, project_id=data["project_id"])

    try:
        NoteCreate(title=data.get("title", note.title), content=data.get("content", note.content), content_format=data.get("content_format", note.content_format), project_id=data.get("project_id", note.project_id))
    except (ValidationError, ValueError):
        raise HTTPException(status_code=422, detail="Invalid note content")

    for field, value in data.items():
        setattr(note, field, value)
    
    db.commit()
    db.refresh(note)
    return note

@router.delete("/{note_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_note(note: Note = Depends(get_owned_note), db: Session = Depends(get_db)):
    db.delete(note)
    db.commit()