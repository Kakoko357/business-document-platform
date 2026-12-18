from app.permissions.types import AccessDocument, AccessUser, DocumentAction, LEVEL_RANK

VISIBLE_STATUSES = {"draft", "pending_review", "published", "suspended"}
ADMIN_ROLES = {"system_admin", "department_admin"}


def _in_explicit_scope(user: AccessUser, document: AccessDocument) -> bool:
    return (
        not document.department_ids and not document.project_group_ids and not document.user_ids
    ) or bool(user.department_ids & document.department_ids) or bool(user.project_group_ids & document.project_group_ids) or user.user_id in document.user_ids


def _can_view_by_level(user: AccessUser, document: AccessDocument, is_admin: bool) -> bool:
    if is_admin or user.user_id == document.owner_id:
        return True
    if document.security_level == "ordinary":
        return True
    if document.security_level == "internal":
        return bool(user.department_ids & document.department_ids)
    if document.security_level == "important":
        return True
    if document.security_level == "confidential":
        return LEVEL_RANK.get(user.security_level, -1) >= LEVEL_RANK.get(document.security_level, 999) and _in_explicit_scope(user, document)
    return _in_explicit_scope(user, document)


def can_access_document(user: AccessUser, document: AccessDocument, action: DocumentAction) -> bool:
    if user.status != "active" or user.organization_id != document.organization_id:
        return False
    if action in {DocumentAction.SEARCH, DocumentAction.VIEW, DocumentAction.PREVIEW, DocumentAction.DOWNLOAD} and document.status not in VISIBLE_STATUSES:
        return False

    is_admin = user.role in ADMIN_ROLES
    if action in {DocumentAction.EDIT, DocumentAction.UPLOAD_VERSION, DocumentAction.DELETE, DocumentAction.ARCHIVE}:
        return is_admin or user.user_id == document.owner_id
    if action == DocumentAction.APPROVE:
        return is_admin
    if action in {DocumentAction.SEARCH, DocumentAction.VIEW, DocumentAction.PREVIEW, DocumentAction.DOWNLOAD}:
        if not _can_view_by_level(user, document, is_admin):
            return False
        if action == DocumentAction.DOWNLOAD and document.security_level == "important":
            return is_admin or user.user_id == document.owner_id or document.download_approved
        if action == DocumentAction.DOWNLOAD and document.security_level == "confidential":
            return is_admin or user.user_id == document.owner_id
        return True
    return False
