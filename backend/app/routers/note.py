from fastapi import APIRouter,Depends,HTTPException,Query
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.core.deps import get_current_user
from app.db.session import get_db
from app.db.models.user import User
from app.db.models.notes import Note
from app.schemas.vault import EncryptedWrite,EncryptedItem
from app.services.encrypted_items import write,owned,require_vault

router=APIRouter(prefix="/notes",tags=["notes"])

def get_owned_note(note_id:int,user:User=Depends(get_current_user),db:Session=Depends(get_db))->Note:
    return owned(db,user,"notes",note_id)

@router.post("/create",response_model=EncryptedItem,status_code=201)
def create_note(payload:EncryptedWrite,user:User=Depends(get_current_user),db:Session=Depends(get_db)):
    return write(db,user,"notes",payload)

@router.get("",response_model=list[EncryptedItem])
def list_notes(project_id:int|None=Query(None),free:bool=Query(False),limit:int=Query(20,ge=1,le=100),offset:int=Query(0,ge=0),user:User=Depends(get_current_user),db:Session=Depends(get_db)):
    require_vault(user)
    if project_id is not None and free:raise HTTPException(400,"Use either project_id or free")
    stmt=select(Note).where(Note.user_id==user.id,Note.payload.is_not(None))
    if project_id is not None:stmt=stmt.where(Note.project_id==project_id)
    elif free:stmt=stmt.where(Note.project_id.is_(None))
    return db.scalars(stmt.order_by(Note.updated_at.desc(),Note.id.desc()).limit(limit).offset(offset)).all()

@router.get("/{note_id}",response_model=EncryptedItem)
def get_note(note:Note=Depends(get_owned_note)):
    return note

@router.post("/{note_id}",response_model=EncryptedItem)
def update_note(note_id:int,payload:EncryptedWrite,user:User=Depends(get_current_user),db:Session=Depends(get_db)):
    return write(db,user,"notes",payload,note_id)
    
@router.delete("/{note_id}",status_code=204)
def delete_note(note:Note=Depends(get_owned_note),db:Session=Depends(get_db)):
    db.delete(note);db.commit()
