from conftest import login


def upload_and_submit(client, headers, title, security_level):
    response = client.post(
        "/api/documents",
        headers=headers,
        data={"title": title, "category": "综合事务", "security_level": security_level},
        files={"file": (f"{title}.txt", title.encode("utf-8"), "text/plain")},
    )
    assert response.status_code == 200
    document_id = response.json()["id"]
    response = client.post(f"/api/reviews/documents/{document_id}/submit", headers=headers)
    assert response.status_code == 200
    return document_id


def approve(client, document_id):
    admin_headers = login(client, "admin@test.local", "admin-pass")
    response = client.post(f"/api/reviews/documents/{document_id}/approve", headers=admin_headers)
    assert response.status_code == 200
    return admin_headers


def test_security_level_visibility_and_important_download_approval(client):
    member_headers = login(client, "member@test.local", "member-pass")
    other_headers = login(client, "other@test.local", "other-pass")

    ordinary_id = upload_and_submit(client, member_headers, "公开资料", "ordinary")
    approve(client, ordinary_id)
    internal_id = upload_and_submit(client, member_headers, "部门资料", "internal")
    approve(client, internal_id)
    important_id = upload_and_submit(client, member_headers, "重要资料", "important")
    approve(client, important_id)

    response = client.get("/api/search", headers=other_headers)
    assert response.status_code == 200
    visible_ids = {item["id"] for item in response.json()["items"]}
    assert ordinary_id in visible_ids
    assert internal_id not in visible_ids
    assert important_id in visible_ids

    response = client.get(f"/api/documents/{important_id}", headers=other_headers)
    assert response.status_code == 200
    assert response.json()["download_approved"] is False

    response = client.get(f"/api/documents/{important_id}/download", headers=other_headers)
    assert response.status_code == 404

    response = client.post(
        f"/api/documents/{important_id}/download-approval",
        headers=member_headers,
        json={"approved": True},
    )
    assert response.status_code == 200
    assert response.json()["download_approved"] is True

    response = client.get(f"/api/documents/{important_id}/download", headers=other_headers)
    assert response.status_code == 200
