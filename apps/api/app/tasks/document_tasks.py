from app.extraction import extract_text
from app.models.document import DocumentVersion
from app.storage.local import storage
from sqlalchemy.orm import Session

def process_document_version(db: Session, version_id: str) -> dict:
    version = db.get(DocumentVersion, version_id)
    if version is None:
        raise ValueError("document version not found")
    result = extract_text(storage.path(version.object_key), version.mime_type)
    version.extracted_text = result.text
    version.processing_status = result.status
    version.processing_error = result.error
    db.commit()
    return {"version_id": version.id, "status": result.status, "error": result.error}
