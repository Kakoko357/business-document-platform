from datetime import datetime
from pathlib import Path
from uuid import uuid4
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy import or_, select
from sqlalchemy.orm import Session
from app.auth.dependencies import get_current_user, require_admin
from app.config import get_settings
from app.db import get_db
from app.extraction import extract_text
from app.models.access import DocumentAccessDepartment, DocumentAccessProjectGroup, DocumentAccessUser
from app.models.document import Document, DocumentVersion
from app.models.identity import User
from app.permissions.service import check_access
from app.permissions.types import DocumentAction
from app.storage.local import storage
from app.audit_service import record_audit_event

router = APIRouter()
ALLOWED_EXTENSIONS = {".pdf", ".docx", ".pptx", ".xlsx", ".txt", ".md"}


def serialize_document(document: Document, current_version: DocumentVersion | None = None) -> dict:
    return {
        "id": document.id,
        "title": document.title,
        "filename": document.filename,
        "description": document.description,
        "category": document.category,
        "owner_id": document.owner_id,
        "security_level": document.security_level,
        "status": document.status,
        "current_version_id": document.current_version_id,
        "version": current_version.version_number if current_version else None,
        "processing_status": current_version.processing_status if current_version else None,
        "updated_at": document.updated_at,
    }


def get_document_or_404(document_id: str, db: Session) -> Document:
    document = db.get(Document, document_id)
    if document is None:
        raise HTTPException(status_code=404, detail="Document not found")
    return document

@router.post("")
async def upload_document(
    title: str = Form(...),
    category: str = Form("综合事务"),
    description: str = Form(""),
    security_level: str = Form("ordinary"),
    department_ids: str = Form(""),
    project_group_ids: str = Form(""),
    user_ids: str = Form(""),
    file: UploadFile = File(...),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    suffix = Path(file.filename or "").suffix.lower()
    if suffix not in ALLOWED_EXTENSIONS:
        raise HTTPException(status_code=415, detail="Unsupported file type")
    content = await file.read()
    max_size = get_settings().max_file_size_mb * 1024 * 1024
    if len(content) > max_size:
        raise HTTPException(status_code=413, detail="File is too large")
    document = Document(
        organization_id=user.organization_id,
        title=title.strip(),
        filename=file.filename or "document",
        description=description,
        category=category,
        owner_id=user.id,
        security_level=security_level,
        status="draft",
    )
    db.add(document)
    db.flush()
    object_key = f"{user.organization_id}/{document.id}/v1-{file.filename or 'document'}"
    stored = storage.put(__import__("io").BytesIO(content), object_key, file.content_type or "application/octet-stream")
    version = DocumentVersion(
        document_id=document.id,
        version_number=1,
        object_key=stored.object_key,
        mime_type=file.content_type or "application/octet-stream",
        size=stored.size,
        checksum=stored.checksum,
        created_by=user.id,
    )
    db.add(version)
    db.flush()
    document.current_version_id = version.id
    requested_department_ids = [item.strip() for item in department_ids.split(",") if item.strip()]
    if not requested_department_ids and not project_group_ids.strip() and not user_ids.strip():
        requested_department_ids = [department.id for department in user.departments]
    for department_id in requested_department_ids:
        db.add(DocumentAccessDepartment(document_id=document.id, department_id=department_id))
    for group_id in filter(None, (item.strip() for item in project_group_ids.split(","))):
        db.add(DocumentAccessProjectGroup(document_id=document.id, project_group_id=group_id))
    for user_id in filter(None, (item.strip() for item in user_ids.split(","))):
        db.add(DocumentAccessUser(document_id=document.id, user_id=user_id))
    db.add(record_audit_event(db, user.id, "upload", "document", document.id, {"filename": file.filename}))
    db.commit()
    db.refresh(document)
    return serialize_document(document, version)

@router.get("/{document_id}")
def get_document(document_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    document = get_document_or_404(document_id, db)
    if not check_access(db, user, document, DocumentAction.VIEW):
        raise HTTPException(status_code=404, detail="Document not found")
    version = db.get(DocumentVersion, document.current_version_id) if document.current_version_id else None
    return serialize_document(document, version)

@router.get("/{document_id}/versions")
def list_versions(document_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    document = get_document_or_404(document_id, db)
    if not check_access(db, user, document, DocumentAction.VIEW):
        raise HTTPException(status_code=404, detail="Document not found")
    return [{"id": item.id, "version": item.version_number, "change_note": item.change_note, "processing_status": item.processing_status, "created_at": item.created_at} for item in sorted(document.versions, key=lambda item: item.version_number, reverse=True)]

@router.post("/{document_id}/versions")
async def upload_version(document_id: str, file: UploadFile = File(...), change_note: str = Form(""), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    document = get_document_or_404(document_id, db)
    if not check_access(db, user, document, DocumentAction.UPLOAD_VERSION):
        raise HTTPException(status_code=404, detail="Document not found")
    suffix = Path(file.filename or "").suffix.lower()
    if suffix not in ALLOWED_EXTENSIONS:
        raise HTTPException(status_code=415, detail="Unsupported file type")
    content = await file.read()
    if len(content) > get_settings().max_file_size_mb * 1024 * 1024:
        raise HTTPException(status_code=413, detail="File is too large")
    next_number = max((item.version_number for item in document.versions), default=0) + 1
    object_key = f"{document.organization_id}/{document.id}/v{next_number}-{file.filename or 'document'}"
    stored = storage.put(__import__("io").BytesIO(content), object_key, file.content_type or "application/octet-stream")
    version = DocumentVersion(document_id=document.id, version_number=next_number, object_key=stored.object_key, mime_type=file.content_type or "application/octet-stream", size=stored.size, checksum=stored.checksum, created_by=user.id, change_note=change_note)
    db.add(version)
    document.status = "draft"
    db.add(record_audit_event(db, user.id, "upload_version", "document", document.id, {"version": next_number}))
    db.commit()
    db.refresh(version)
    return {"id": version.id, "version": version.version_number, "status": document.status}

@router.get("/{document_id}/download")
def download_document(document_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    document = get_document_or_404(document_id, db)
    if not check_access(db, user, document, DocumentAction.DOWNLOAD):
        raise HTTPException(status_code=404, detail="Document not found")
    version = db.get(DocumentVersion, document.current_version_id)
    if version is None:
        raise HTTPException(status_code=404, detail="Document file not found")
    file_path = storage.path(version.object_key)
    if not file_path.exists():
        raise HTTPException(status_code=404, detail="Document file not found")
    db.add(record_audit_event(db, user.id, "download", "document", document.id, {"version": version.version_number}))
    db.commit()
    return FileResponse(file_path, filename=document.filename, media_type=version.mime_type)

@router.post("/{document_id}/reprocess")
def reprocess_document(document_id: str, user: User = Depends(require_admin), db: Session = Depends(get_db)):
    document = get_document_or_404(document_id, db)
    version = db.get(DocumentVersion, document.current_version_id)
    if version is None:
        raise HTTPException(status_code=404, detail="Document version not found")
    result = extract_text(storage.path(version.object_key), version.mime_type)
    version.extracted_text = result.text
    version.processing_status = result.status
    version.processing_error = result.error
    db.commit()
    return {"document_id": document.id, "processing_status": version.processing_status, "error": version.processing_error}


