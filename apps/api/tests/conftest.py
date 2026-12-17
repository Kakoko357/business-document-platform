import os
from pathlib import Path
import pytest
os.environ["DATABASE_URL"] = "sqlite:///./test_platform.db"
os.environ["STORAGE_ROOT"] = "./test_storage"
os.environ["JWT_SECRET"] = "test-secret"
from fastapi.testclient import TestClient
from app.db import Base, SessionLocal, engine
from app.main import app
from app.auth.passwords import hash_password
from app.models import Organization, Department, User, SecurityLevel

@pytest.fixture(autouse=True)
def reset_database():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    organization = Organization(name="测试单位")
    db.add(organization)
    db.flush()
    department = Department(organization_id=organization.id, name="财务部")
    other_department = Department(organization_id=organization.id, name="行政部")
    db.add_all([department, other_department])
    for code, name, rank in [("ordinary", "普通", 0), ("internal", "内部", 1), ("important", "重要", 2), ("confidential", "机密", 3)]:
        db.add(SecurityLevel(code=code, name=name, rank=rank))
    admin = User(organization_id=organization.id, email="admin@test.local", name="管理员", password_hash=hash_password("admin-pass"), role="system_admin", security_level="confidential")
    member = User(organization_id=organization.id, email="member@test.local", name="财务成员", password_hash=hash_password("member-pass"), role="member", security_level="internal")
    member.departments.append(department)
    other = User(organization_id=organization.id, email="other@test.local", name="行政成员", password_hash=hash_password("other-pass"), role="member", security_level="confidential")
    other.departments.append(other_department)
    db.add_all([admin, member, other])
    db.commit()
    db.close()
    yield
    Base.metadata.drop_all(bind=engine)
    engine.dispose()
    Path("test_platform.db").unlink(missing_ok=True)
    storage = Path("test_storage")
    if storage.exists():
        import shutil
        shutil.rmtree(storage)

@pytest.fixture
def client():
    with TestClient(app) as test_client:
        yield test_client

def login(client, email, password):
    response = client.post("/api/auth/login", json={"email": email, "password": password})
    assert response.status_code == 200
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


