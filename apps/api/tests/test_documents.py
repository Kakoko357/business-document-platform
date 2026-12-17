from conftest import login


def test_upload_requires_supported_file_and_returns_draft(client):
    headers = login(client, "member@test.local", "member-pass")
    response = client.post(
        "/api/documents",
        headers=headers,
        data={"title": "报销流程", "category": "财务管理", "security_level": "internal"},
        files={"file": ("expense.txt", "报销流程 采购审批".encode("utf-8"), "text/plain")},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "draft"
    assert body["version"] == 1


def test_upload_rejects_unknown_extension(client):
    headers = login(client, "member@test.local", "member-pass")
    response = client.post(
        "/api/documents",
        headers=headers,
        data={"title": "脚本"},
        files={"file": ("bad.exe", b"x", "application/octet-stream")},
    )
    assert response.status_code == 415
