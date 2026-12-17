
from datetime import datetime, timedelta, timezone
import jwt
from app.config import get_settings


def create_access_token(user_id: str, expires_minutes: int | None = None) -> str:
    settings = get_settings()
    expiry = datetime.now(timezone.utc) + timedelta(minutes=expires_minutes or settings.jwt_expire_minutes)
    return jwt.encode({"sub": user_id, "exp": expiry}, settings.jwt_secret, algorithm="HS256")


def decode_access_token(token: str) -> str:
    settings = get_settings()
    payload = jwt.decode(token, settings.jwt_secret, algorithms=["HS256"])
    user_id = payload.get("sub")
    if not user_id:
        raise ValueError("token subject missing")
    return str(user_id)
