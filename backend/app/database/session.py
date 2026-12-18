from urllib.parse import quote, unquote
from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker

from app.config import settings


def _normalize_database_url(url: str) -> str:
    cleaned = url.strip()
    scheme = ""
    rest = cleaned

    for prefix in ("postgresql+psycopg://", "postgresql://", "postgres://"):
        if cleaned.startswith(prefix):
            scheme = "postgresql+psycopg://"
            rest = cleaned[len(prefix) :]
            break

    if not scheme:
        return cleaned

    if "@" in rest:
        userinfo, host_part = rest.rsplit("@", 1)
        if ":" in userinfo:
            user, raw_pass = userinfo.split(":", 1)
            encoded_pass = quote(unquote(raw_pass), safe="")
            return f"{scheme}{user}:{encoded_pass}@{host_part}"

    return f"{scheme}{rest}"


def _build_engine():
    db_url = _normalize_database_url(settings.DATABASE_URL)
    connect_args = {}
    if db_url.startswith("sqlite"):
        connect_args["check_same_thread"] = False
    return create_engine(
        db_url,
        connect_args=connect_args,
        pool_pre_ping=True,
    )


engine = _build_engine()
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


class Base(DeclarativeBase):
    pass


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
