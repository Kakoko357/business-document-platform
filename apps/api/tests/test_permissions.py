from app.permissions.policy import can_access_document
from app.permissions.types import AccessDocument, AccessUser, DocumentAction


def test_important_document_can_be_seen_but_not_downloaded_without_publisher_approval():
    user = AccessUser("u", "o", {"finance"}, set(), "ordinary", "member", "active")
    document = AccessDocument("o", {"finance"}, set(), set(), "owner", "important", "published")
    assert can_access_document(user, document, DocumentAction.VIEW) is True
    assert can_access_document(user, document, DocumentAction.DOWNLOAD) is False


def test_important_document_can_be_downloaded_after_publisher_approval():
    user = AccessUser("u", "o", {"finance"}, set(), "ordinary", "member", "active")
    document = AccessDocument("o", {"finance"}, set(), set(), "owner", "important", "published", True)
    assert can_access_document(user, document, DocumentAction.DOWNLOAD) is True


def test_internal_document_requires_same_department():
    user = AccessUser("u", "o", {"administration"}, set(), "ordinary", "member", "active")
    document = AccessDocument("o", {"finance"}, set(), set(), "owner", "internal", "published")
    assert can_access_document(user, document, DocumentAction.VIEW) is False
    assert can_access_document(user, document, DocumentAction.DOWNLOAD) is False


def test_ordinary_document_is_public_inside_organization():
    user = AccessUser("u", "o", {"administration"}, set(), "ordinary", "member", "active")
    document = AccessDocument("o", {"finance"}, set(), set(), "owner", "ordinary", "published")
    assert can_access_document(user, document, DocumentAction.VIEW) is True
    assert can_access_document(user, document, DocumentAction.DOWNLOAD) is True


def test_archived_document_is_hidden():
    user = AccessUser("u", "o", {"finance"}, set(), "confidential", "member", "active")
    document = AccessDocument("o", {"finance"}, set(), set(), "owner", "ordinary", "archived")
    assert can_access_document(user, document, DocumentAction.VIEW) is False
