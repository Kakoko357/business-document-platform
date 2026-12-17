from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.auth.dependencies import require_admin
from app.db import get_db
from app.models.access import SecurityLevel
from app.models.identity import User

router = APIRouter()

class SecurityLevelInput(BaseModel):
    code: str
    name: str
    rank: int
    enabled: bool = True

@router.get("/security-levels")
def list_security_levels(user: User = Depends(require_admin), db: Session = Depends(get_db)):
    rows = db.scalars(select(SecurityLevel).where(SecurityLevel.enabled.is_(True)).order_by(SecurityLevel.rank)).all()
    return [{"code": row.code, "name": row.name, "rank": row.rank} for row in rows]

@router.post("/security-levels")
def upsert_security_level(payload: SecurityLevelInput, user: User = Depends(require_admin), db: Session = Depends(get_db)):
    row = db.get(SecurityLevel, payload.code)
    if row is None:
        row = SecurityLevel(code=payload.code, name=payload.name, rank=payload.rank, enabled=payload.enabled)
        db.add(row)
    else:
        row.name, row.rank, row.enabled = payload.name, payload.rank, payload.enabled
    db.commit()
    return {"code": row.code, "name": row.name, "rank": row.rank, "enabled": row.enabled}
