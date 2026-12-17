from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.auth.dependencies import get_current_user, require_admin
from app.db import get_db
from app.models.document import Document
from app.models.identity import User
from app.permissions.service import check_access
from app.permissions.types import DocumentAction
from app.audit_service import record_audit_event

router = APIRouter()

class RejectRequest(BaseModel):
    reason: str

@router.get("")
def list_reviews(user: User = Depends(require_admin), db: Session = Depends(get_db)):
    rows = db.scalars(select(Document).where(Document.organization_id == user.organization_id, Document.status == "pending_review").order_by(Document.updated_at.desc())).all()
    return [{"id": row.id, "title": row.title, "category": row.category, "security_level": row.security_level, "owner_id": row.owner_id, "updated_at": row.updated_at} for row in rows]

@router.post("/documents/{document_id}/submit")
def submit_review(document_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    document = db.get(Document, document_id)
    if document is None or not check_access(db, user, document, DocumentAction.EDIT):
        raise HTTPException(status_code=404, detail="Document not found")
    if document.status != "draft":
        raise HTTPException(status_code=409, detail="Only draft documents can be submitted")
    document.status = "pending_review"
    db.add(record_audit_event(db, user.id, "submit_review", "document", document.id))
    db.commit()
    return {"id": document.id, "status": document.status}

@router.post("/documents/{document_id}/approve")
def approve(document_id: str, user: User = Depends(require_admin), db: Session = Depends(get_db)):
    document = db.get(Document, document_id)
    if document is None or not check_access(db, user, document, DocumentAction.APPROVE):
        raise HTTPException(status_code=404, detail="Document not found")
    if document.status != "pending_review":
        raise HTTPException(status_code=409, detail="Only pending documents can be approved")
    version = document.current_version_id
    current = next((item for item in document.versions if item.id == version), None)
    if current is not None:
        from app.extraction import extract_text
        from app.storage.local import storage
        result = extract_text(storage.path(current.object_key), current.mime_type)
        current.extracted_text = result.text
        current.processing_status = result.status
        current.processing_error = result.error
    document.status = "published"
    db.add(record_audit_event(db, user.id, "approve", "document", document.id))
    db.commit()
    return {"id": document.id, "status": document.status}

@router.post("/documents/{document_id}/reject")
def reject(document_id: str, payload: RejectRequest, user: User = Depends(require_admin), db: Session = Depends(get_db)):
    document = db.get(Document, document_id)
    if document is None or not check_access(db, user, document, DocumentAction.APPROVE):
        raise HTTPException(status_code=404, detail="Document not found")
    if not payload.reason.strip():
        raise HTTPException(status_code=422, detail="Reason is required")
    document.status = "draft"
    db.add(record_audit_event(db, user.id, "reject", "document", document.id, {"reason": payload.reason.strip()}))
    db.commit()
    return {"id": document.id, "status": document.status}

@router.post("/documents/{document_id}/archive")
def archive(document_id: str, user: User = Depends(require_admin), db: Session = Depends(get_db)):
    document = db.get(Document, document_id)
    if document is None or not check_access(db, user, document, DocumentAction.ARCHIVE):
        raise HTTPException(status_code=404, detail="Document not found")
    document.status = "archived"
    db.add(record_audit_event(db, user.id, "archive", "document", document.id))
    db.commit()
    return {"id": document.id, "status": document.status}
