from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from app.db.models.project import Project
from app.db.models.notes import Note
from app.db.models.user import User
from app.db.models.credentials import Credential
from app.schemas.vault import EncryptedWrite

MODELS={"projects":Project,"notes":Note,"credentials":Credential}

def require_vault(user:User):
    if user.vault_version != 1:
        raise HTTPException(409,"Unlock and set up your vault first")

def owned(db:Session,user:User,kind:str,item_id:int,lock=False):
    model=MODELS[kind]
    stmt=select(model).where(model.id==item_id,model.user_id==user.id)
    if lock:stmt=stmt.with_for_update().execution_options(populate_existing=True)
    item=db.scalar(stmt)
    if item is None:raise HTTPException(404,"Item not found")
    return item

def write(db:Session,user:User,kind:str,data:EncryptedWrite,item_id:int|None=None,migration=False):
    require_vault(user)
    if data.owner_id!=user.id:
        raise HTTPException(403,"Account changed; unlock this account again")
    model=MODELS[kind]
    if item_id is not None:
        item=owned(db,user,kind,item_id,True)
        if str(data.crypto_id)!=item.crypto_id:
            raise HTTPException(409,"Item identity mismatch")
        if migration and item.payload is not None:
            return item
        if data.expected_revision!=item.revision:
            raise HTTPException(409,"Item changed in another session. Reload before saving.")
    else:
        item=db.scalar(select(model).where(model.user_id==user.id,model.crypto_id==str(data.crypto_id)))
        if item is not None:
            return item
        item=model(user_id=user.id,crypto_id=str(data.crypto_id))
    if kind in {"notes", "credentials"}:
        if data.project_id is not None:
            owned(db,user,"projects",data.project_id)
        if migration and item.project_id!=data.project_id:
            raise HTTPException(409,"Project link changed")
        item.project_id=data.project_id
        if kind == "notes":
            item.title=None
            item.content=None
            item.content_format=None
    elif kind == "projects":
        if data.project_id is not None:raise HTTPException(422,"Projects cannot have a project link")
        item.name=None;item.description=None

    item.payload=data.payload;item.encryption_version=1;item.revision=(item.revision or 0)+1
    db.add(item)
    try:db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409,"Item changed. Reload before saving.")
    db.refresh(item)
    return item
