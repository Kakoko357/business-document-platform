import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
API_ROOT = ROOT / "apps" / "api"
sys.path.insert(0, str(API_ROOT))
os.environ.setdefault("DATABASE_URL", f"sqlite:///{ROOT / 'platform.db'}")
os.environ.setdefault("STORAGE_ROOT", str(ROOT / "storage"))
os.environ.setdefault("JWT_SECRET", "change-this-development-secret")

from app.auth.passwords import hash_password
from app.db import Base, SessionLocal, engine
from app.models import Department, Organization, SecurityLevel, User


def get_or_create(session, model, **filters):
    instance = session.query(model).filter_by(**filters).first()
    if instance is None:
        instance = model(**filters)
        session.add(instance)
        session.flush()
    return instance


def main() -> None:
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        organization = get_or_create(db, Organization, name="示例单位")
        departments = {
            "综合管理部": get_or_create(db, Department, organization_id=organization.id, name="综合管理部"),
            "财务部": get_or_create(db, Department, organization_id=organization.id, name="财务部"),
            "业务部": get_or_create(db, Department, organization_id=organization.id, name="业务部"),
        }
        for code, name, rank in [
            ("ordinary", "普通", 0),
            ("internal", "内部", 1),
            ("important", "重要", 2),
            ("confidential", "机密", 3),
        ]:
            row = db.query(SecurityLevel).filter_by(code=code).first()
            if row is None:
                row = SecurityLevel(code=code, name=name, rank=rank, enabled=True)
                db.add(row)
            else:
                row.name = name
                row.rank = rank
                row.enabled = True

        admin = db.query(User).filter_by(email="admin@example.com").first()
        if admin is None:
            admin = User(
                organization_id=organization.id,
                email="admin@example.com",
                name="系统管理员",
                password_hash=hash_password("change-me-now"),
                role="system_admin",
                security_level="confidential",
            )
            admin.departments.append(departments["综合管理部"])
            db.add(admin)
        db.commit()
        print("示例数据已创建")
        print("登录账号：admin@example.com")
        print("初始密码：change-me-now，请首次登录后立即修改")
    finally:
        db.close()
        engine.dispose()


if __name__ == "__main__":
    main()

