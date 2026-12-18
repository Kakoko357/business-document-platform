from datetime import datetime, timedelta, timezone
from secrets import token_urlsafe
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.auth.dependencies import get_current_user, require_admin
from app.auth.passwords import hash_password, verify_password
from app.auth.tokens import create_access_token
from app.db import get_db
from app.models.identity import Department, Invitation, Organization, User

router = APIRouter()

class LoginRequest(BaseModel):
    email: str
    password: str

class AcceptInvitationRequest(BaseModel):
    token: str
    password: str

class UpdateProfileRequest(BaseModel):
    name: str

class InviteRequest(BaseModel):
    email: str
    name: str
    department_id: str | None = None
    role: str = "member"
    security_level: str = "ordinary"

@router.post("/login")
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.email == payload.email.lower()))
    if user is None or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Email or password is incorrect")
    if user.status != "active":
        raise HTTPException(status_code=403, detail="User is not active")
    return {"access_token": create_access_token(user.id), "token_type": "bearer", "user": user_payload(user)}

@router.post("/accept-invitation")
def accept_invitation(payload: AcceptInvitationRequest, db: Session = Depends(get_db)):
    invitation = db.scalar(select(Invitation).where(Invitation.token == payload.token))
    if invitation is None or invitation.used_at is not None or invitation.expires_at < datetime.now(timezone.utc).replace(tzinfo=None):
        raise HTTPException(status_code=400, detail="Invitation is invalid or expired")
    existing = db.scalar(select(User).where(User.email == invitation.email.lower()))
    if existing is not None:
        raise HTTPException(status_code=409, detail="User already exists")
    user = User(
        organization_id=invitation.organization_id,
        email=invitation.email.lower(),
        name=invitation.name,
        password_hash=hash_password(payload.password),
        role=invitation.role,
        security_level=invitation.security_level,
    )
    if invitation.department_id:
        department = db.get(Department, invitation.department_id)
        if department:
            user.departments.append(department)
    invitation.used_at = datetime.now(timezone.utc).replace(tzinfo=None)
    db.add(user)
    db.commit()
    db.refresh(user)
    return {"access_token": create_access_token(user.id), "token_type": "bearer", "user": user_payload(user)}

@router.get("/me")
def me(user: User = Depends(get_current_user)):
    return user_payload(user)

@router.patch("/me")
def update_me(payload: UpdateProfileRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    name = payload.name.strip()
    if not name:
        raise HTTPException(status_code=422, detail="Name is required")
    if len(name) > 120:
        raise HTTPException(status_code=422, detail="Name is too long")
    user.name = name
    db.commit()
    db.refresh(user)
    return user_payload(user)

def user_payload(user: User) -> dict:
    return {
        "id": user.id,
        "email": user.email,
        "name": user.name,
        "organization_id": user.organization_id,
        "role": user.role,
        "security_level": user.security_level,
        "status": user.status,
        "department_ids": [department.id for department in user.departments],
    }

