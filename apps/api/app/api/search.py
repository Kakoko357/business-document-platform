from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.api.documents import is_download_approved, serialize_document
from app.auth.dependencies import get_current_user
from app.db import get_db
from app.models.document import Document, DocumentVersion
from app.models.identity import User
from app.permissions.service import check_access
from app.permissions.types import DocumentAction

router = APIRouter()


class SearchQuery(BaseModel):
    q: str = ""
    department_id: str | None = None
    category: str | None = None
    security_level: str | None = None
    status: str | None = None


@router.get("")
def search_documents(
    q: str = "",
    department_id: str | None = None,
    category: str | None = None,
    security_level: str | None = None,
    status: str | None = None,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = select(Document).where(Document.organization_id == user.organization_id)
    if q.strip():
        pattern = f"%{q.strip()}%"
        query = (
            query.outerjoin(DocumentVersion, DocumentVersion.document_id == Document.id)
            .where(
                or_(
                    Document.title.ilike(pattern),
                    Document.description.ilike(pattern),
                    DocumentVersion.extracted_text.ilike(pattern),
                )
            )
            .distinct()
        )
    if category:
        query = query.where(Document.category == category)
    if security_level:
        query = query.where(Document.security_level == security_level)
    if status:
        query = query.where(Document.status == status)
    else:
        query = query.where(Document.status == "published")
    documents = db.scalars(query.order_by(Document.updated_at.desc())).all()
    items = []
    for document in documents:
        if department_id:
            from app.models.access import DocumentAccessDepartment

            if db.get(DocumentAccessDepartment, (document.id, department_id)) is None:
                continue
        if not check_access(db, user, document, DocumentAction.SEARCH):
            continue
        version = db.get(DocumentVersion, document.current_version_id) if document.current_version_id else None
        owner = db.get(User, document.owner_id)
        items.append(serialize_document(document, version, is_download_approved(document.id, db), owner))
    return {"items": items, "total": len(items)}
