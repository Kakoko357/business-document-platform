from app.permissions.policy import can_access_document
from app.permissions.types import AccessDocument, AccessUser, DocumentAction

def test_user_must_match_department_and_security_level():
    user = AccessUser("u", "o", {"finance"}, set(), "internal", "member", "active")
    document = AccessDocument("o", {"finance"}, set(), set(), "owner", "important", "published")
    assert can_access_document(user, document, DocumentAction.VIEW) is False

def test_user_in_allowed_department_with_sufficient_level_can_view():
    user = AccessUser("u", "o", {"finance"}, set(), "important", "member", "active")
    document = AccessDocument("o", {"finance"}, set(), set(), "owner", "important", "published")
    assert can_access_document(user, document, DocumentAction.VIEW) is True

def test_archived_document_is_hidden():
    user = AccessUser("u", "o", {"finance"}, set(), "confidential", "member", "active")
    document = AccessDocument("o", {"finance"}, set(), set(), "owner", "ordinary", "archived")
    assert can_access_document(user, document, DocumentAction.VIEW) is False
