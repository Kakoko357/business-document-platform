from conftest import login


def upload_and_submit(client):
    headers = login(client, "member@test.local", "member-pass")
    upload = client.post(
        "/api/documents",
        headers=headers,
        data={"title": "采购制度", "category": "采购管理", "security_level": "internal"},
        files={"file": ("proc.txt", "采购审批流程".encode("utf-8"), "text/plain")},
    )
    assert upload.status_code == 200
    document_id = upload.json()["id"]
    submitted = client.post(f"/api/reviews/documents/{document_id}/submit", headers=headers)
    assert submitted.status_code == 200
    return document_id


def test_publish_and_search(client):
    document_id = upload_and_submit(client)
    admin_headers = login(client, "admin@test.local", "admin-pass")
    approved = client.post(f"/api/reviews/documents/{document_id}/approve", headers=admin_headers)
    assert approved.status_code == 200
    member_headers = login(client, "member@test.local", "member-pass")
    search = client.get("/api/search", params={"q": "采购"}, headers=member_headers)
    assert search.status_code == 200
    assert search.json()["total"] == 1
    download = client.get(f"/api/documents/{document_id}/download", headers=member_headers)
    assert download.status_code == 200
    assert download.content == "采购审批流程".encode("utf-8")


def test_other_department_cannot_search_document(client):
    document_id = upload_and_submit(client)
    admin_headers = login(client, "admin@test.local", "admin-pass")
    client.post(f"/api/reviews/documents/{document_id}/approve", headers=admin_headers)
    other_headers = login(client, "other@test.local", "other-pass")
    response = client.get("/api/search", params={"q": "采购"}, headers=other_headers)
    assert response.status_code == 200
    assert response.json()["total"] == 0
    direct = client.get(f"/api/documents/{document_id}", headers=other_headers)
    assert direct.status_code == 404
