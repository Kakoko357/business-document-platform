from datetime import datetime, timedelta, timezone
from secrets import token_urlsafe
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.auth.dependencies import get_current_user, require_admin
from app.db import get_db
from app.models.identity import Department, Invitation, Organization, User

router = APIRouter()

class OrganizationCreate(BaseModel):
    name: str

class DepartmentCreate(BaseModel):
    name: str

@router.post("")
def create_organization(payload: OrganizationCreate, db: Session = Depends(get_db)):
    organization = Organization(name=payload.name.strip())
    db.add(organization)
    db.commit()
    db.refresh(organization)
    return {"id": organization.id, "name": organization.name}

@router.post("/departments")
def create_department(payload: DepartmentCreate, user: User = Depends(require_admin), db: Session = Depends(get_db)):
    department = Department(organization_id=user.organization_id, name=payload.name.strip())
    db.add(department)
    db.commit()
    db.refresh(department)
    return {"id": department.id, "name": department.name}

@router.get("/departments")
def list_departments(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = db.scalars(select(Department).where(Department.organization_id == user.organization_id).order_by(Department.name)).all()
    return [{"id": item.id, "name": item.name} for item in rows]

@router.post("/invitations")
def invite_user(payload: dict, user: User = Depends(require_admin), db: Session = Depends(get_db)):
    email = str(payload.get("email", "")).strip().lower()
    name = str(payload.get("name", "")).strip()
    if not email or not name:
        raise HTTPException(status_code=422, detail="email and name are required")
    invitation = Invitation(
        organization_id=user.organization_id,
        email=email,
        name=name,
        department_id=payload.get("department_id"),
        role=payload.get("role", "member"),
        security_level=payload.get("security_level", "ordinary"),
        token=token_urlsafe(32),
        expires_at=(datetime.now(timezone.utc) + timedelta(days=7)).replace(tzinfo=None),
    )
    db.add(invitation)
    db.commit()
    return {"id": invitation.id, "token": invitation.token, "expires_at": invitation.expires_at}

@router.get("/users")
def list_users(user: User = Depends(require_admin), db: Session = Depends(get_db)):
    rows = db.scalars(select(User).where(User.organization_id == user.organization_id).order_by(User.name)).all()
    return [{"id": item.id, "email": item.email, "name": item.name, "role": item.role, "security_level": item.security_level, "status": item.status} for item in rows]
