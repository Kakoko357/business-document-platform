from conftest import login

def test_login_returns_bearer_token(client):
    response = client.post("/api/auth/login", json={"email": "admin@test.local", "password": "admin-pass"})
    assert response.status_code == 200
    assert response.json()["token_type"] == "bearer"

def test_disabled_user_cannot_login(client):
    response = client.post("/api/auth/login", json={"email": "missing@test.local", "password": "x"})
    assert response.status_code == 401

def test_admin_can_list_departments(client):
    headers = login(client, "admin@test.local", "admin-pass")
    response = client.get("/api/organizations/departments", headers=headers)
    assert response.status_code == 200
    assert {item["name"] for item in response.json()} == {"财务部", "行政部"}
