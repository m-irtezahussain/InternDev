from fastapi import APIRouter,Depends,Query
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.core.deps import get_current_user
from app.db.session import get_db
from app.db.models.user import User
from app.db.models.project import Project
from app.schemas.vault import EncryptedWrite,EncryptedItem
from app.services.encrypted_items import write,owned,require_vault

router=APIRouter(prefix="/projects",tags=["projects"])

def get_project_or_404(db:Session,user:User,project_id:int)->Project:
    return owned(db,user,"projects",project_id)
    
def get_own_projects(project_id:int,user:User=Depends(get_current_user),db:Session=Depends(get_db))->Project:
    return get_project_or_404(db,user,project_id)

@router.post("/create",response_model=EncryptedItem,status_code=201)
def create_project(payload:EncryptedWrite,db:Session=Depends(get_db),user:User=Depends(get_current_user)):
    return write(db,user,"projects",payload)

@router.get("/projects",response_model=list[EncryptedItem])
def get_all_projects(limit:int=Query(20,ge=1,le=100),offset:int=Query(0,ge=0),db:Session=Depends(get_db),user:User=Depends(get_current_user)):
    require_vault(user)
    return db.scalars(select(Project).where(Project.user_id==user.id,Project.payload.is_not(None)).order_by(Project.id.desc()).limit(limit).offset(offset)).all()

@router.get("/{project_id}",response_model=EncryptedItem)
def get_project(project:Project=Depends(get_own_projects)):
    return project

@router.post("/update/{project_id}",response_model=EncryptedItem)
def update_project(project_id:int,payload:EncryptedWrite,db:Session=Depends(get_db),user:User=Depends(get_current_user)):
    return write(db,user,"projects",payload,project_id)
    
@router.post("/delete/{project_id}",status_code=204)
def delete_project(project:Project=Depends(get_own_projects),db:Session=Depends(get_db)):
    db.delete(project);db.commit()
