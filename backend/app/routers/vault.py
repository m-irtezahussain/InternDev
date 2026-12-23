from typing import Literal
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select, func
from sqlalchemy.orm import Session
from app.core.deps import get_current_user
from app.core.security import hash_password
from app.core.tokens import issue_token,revoke_all_sessions
from app.db.session import get_db
from app.db.models.user import User
from app.db.models.project import Project
from app.db.models.notes import Note
from app.schemas.vault import VaultSetup,VaultStatus,EncryptedWrite,EncryptedItem,LegacyItem
from app.schemas.session import TokenResponse
from app.services.encrypted_items import MODELS,write,require_vault
router=APIRouter(prefix="/vault",tags=["vault"])

@router.get("",response_model=VaultStatus)
def status(user:User=Depends(get_current_user),db:Session=Depends(get_db)):
    remaining=sum(db.scalar(select(func.count()).select_from(model).where(model.user_id==user.id,model.payload.is_(None))) for model in [Project,Note])
    return VaultStatus(owner_id=user.id,email=user.email,salt=user.vault_salt,wrapped_vault_key=user.wrapped_vault_key,recovery_wrapped_key=user.recovery_wrapped_key,vault_version=user.vault_version,remaining=remaining)

@router.post("/setup",response_model=TokenResponse)
def setup(data:VaultSetup,user:User=Depends(get_current_user),db:Session=Depends(get_db)):
    user=db.scalar(select(User).where(User.id==user.id).with_for_update().execution_options(populate_existing=True))
    if data.expected_owner_id!=user.id:raise HTTPException(403,"Account changed; sign in again")
    if user.vault_version:raise HTTPException(409,"Vault already exists; unlock it instead")
    user.vault_salt=data.salt;user.wrapped_vault_key=data.wrapped_vault_key;user.recovery_wrapped_key=data.recovery_wrapped_key
    user.password_digest=hash_password(data.auth_key);user.recovery_digest=hash_password(data.recovery_auth);user.vault_version=1
    revoke_all_sessions(db,user)
    tokens=issue_token(db,user);db.commit();return tokens

@router.get("/legacy",response_model=list[LegacyItem])
def legacy(kind:Literal["projects","notes"],limit:int=Query(20,ge=1,le=100),user:User=Depends(get_current_user),db:Session=Depends(get_db)):
    require_vault(user)
    model=MODELS[kind]
    items=db.scalars(select(model).where(model.user_id==user.id,model.payload.is_(None)).order_by(model.id).limit(limit)).all()
    return [LegacyItem.model_validate(item,from_attributes=True) for item in items]

@router.post("/migrate/{kind}/{item_id}",response_model=EncryptedItem)
def migrate(kind:Literal["projects","notes"],item_id:int,data:EncryptedWrite,user:User=Depends(get_current_user),db:Session=Depends(get_db)):
    return write(db,user,kind,data,item_id,migration=True)
