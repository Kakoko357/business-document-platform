from app.models.identity import User
from app.permissions.policy import can_access_document
from app.permissions.types import AccessDocument, AccessUser, DocumentAction
from app.models.document import Document
from app.models.access import DocumentDownloadApproval
from sqlalchemy.orm import Session

def access_user(user: User) -> AccessUser:
    return AccessUser(
        user_id=user.id,
        organization_id=user.organization_id,
        department_ids={item.id for item in user.departments},
        project_group_ids={item.id for item in user.project_groups},
        security_level=user.security_level,
        role=user.role,
        status=user.status,
    )

def access_document(db: Session, document: Document) -> AccessDocument:
    from app.models.access import DocumentAccessDepartment, DocumentAccessProjectGroup, DocumentAccessUser
    departments = {row.department_id for row in db.query(DocumentAccessDepartment).filter_by(document_id=document.id).all()}
    groups = {row.project_group_id for row in db.query(DocumentAccessProjectGroup).filter_by(document_id=document.id).all()}
    users = {row.user_id for row in db.query(DocumentAccessUser).filter_by(document_id=document.id).all()}
    approval = db.get(DocumentDownloadApproval, document.id)
    return AccessDocument(
        document.organization_id,
        departments,
        groups,
        users,
        document.owner_id,
        document.security_level,
        document.status,
        bool(approval and approval.approved),
    )

def check_access(db: Session, user: User, document: Document, action: DocumentAction) -> bool:
    return can_access_document(access_user(user), access_document(db, document), action)
