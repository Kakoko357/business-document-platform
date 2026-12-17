
from dataclasses import dataclass
from enum import StrEnum

class DocumentAction(StrEnum):
    SEARCH = "search"
    VIEW = "view"
    PREVIEW = "preview"
    DOWNLOAD = "download"
    EDIT = "edit"
    UPLOAD_VERSION = "upload_version"
    APPROVE = "approve"
    DELETE = "delete"
    ARCHIVE = "archive"

LEVEL_RANK = {"ordinary": 0, "internal": 1, "important": 2, "confidential": 3}

@dataclass(frozen=True)
class AccessUser:
    user_id: str
    organization_id: str
    department_ids: set[str]
    project_group_ids: set[str]
    security_level: str
    role: str
    status: str

@dataclass(frozen=True)
class AccessDocument:
    organization_id: str
    department_ids: set[str]
    project_group_ids: set[str]
    user_ids: set[str]
    owner_id: str
    security_level: str
    status: str
