from fastapi import APIRouter, Depends, HTTPException, Query, status

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.schemas.project import ProjectCreate, ProjectOut, UpdateProject
from app.core.config import settings
from app.core.deps import get_current_user, get_db
from app.db.models.project import Project
from app.db.models.user import User

router = APIRouter(prefix="/projects", tags=["project"])

def get_project_or_404(db: Session, user: User, project_id: int) -> Project:
    project = db.scalar(select(Project).where(Project.id == project_id, Project.user_id == user.id))
    if project is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")
    return project

def get_own_projects(project_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> Project:
    return get_project_or_404(db, user, project_id)

@router.post("/create", response_model=ProjectOut, status_code=status.HTTP_201_CREATED, summary="Create new project")
def create_project(payload: ProjectCreate, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    project = Project(user_id=user.id, name=payload.name, description=payload.description)
    db.add(project)
    db.commit()
    db.refresh(project)
    return project

@router.get("/projects", response_model=list[ProjectOut], status_code=status.HTTP_200_OK, summary="Get all user projects")
def get_all_projects(limit: int= Query(default=20, ge=1, le=100), offset: int= Query(default=0, ge=0), db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    stmt= (select(Project).where(Project.user_id == user.id).order_by(Project.id.desc()).limit(limit).offset(offset))
    projects = db.scalars(stmt).all()
    return projects

@router.get("/{project_id}", response_model=ProjectOut, status_code=status.HTTP_200_OK, summary="Get project details")
def get_project(project: Project = Depends(get_own_projects)):
    return project

@router.post("/update/{project_id}", response_model=ProjectOut, status_code=status.HTTP_200_OK, summary="Update project details")
def update_project(payload: UpdateProject, project: Project = Depends(get_own_projects), db: Session = Depends(get_db)):
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(project, field, value)
    db.commit()
    db.refresh(project)
    return project

@router.post("/delete/{project_id}", status_code=status.HTTP_204_NO_CONTENT, summary="Delete project")
def delete_project(project: Project = Depends(get_own_projects), db: Session = Depends(get_db)):
    db.delete(project)
    db.commit()
    return None