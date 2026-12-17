from sqlalchemy.orm import Session
from app.models.audit import AuditLog

def record_audit_event(db: Session, actor_id: str | None, action: str, resource_type: str, resource_id: str | None = None, metadata: dict | None = None) -> AuditLog:
    event = AuditLog(actor_id=actor_id, action=action, resource_type=resource_type, resource_id=resource_id, metadata_json=metadata or {})
    db.add(event)
    db.flush()
    return event
