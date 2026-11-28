from pathlib import Path
from sqlalchemy.engine import make_url
from sqlalchemy import create_engine, text
from sqlalchemy.orm import declarative_base, sessionmaker
from app.core.config import settings
import logging

logger = logging.getLogger(__name__)

# Ensure local data directory exists for SQLite database
_db_url = settings.sync_database_url
if _db_url.startswith("sqlite"):
    Path("data").mkdir(parents=True, exist_ok=True)
    _connect_args = {"check_same_thread": False}
    engine = create_engine(_db_url, pool_pre_ping=True, connect_args=_connect_args)
else:
    engine = create_engine(
        _db_url,
        pool_pre_ping=True,
        pool_size=5,
        max_overflow=10,
        connect_args={"connect_timeout": 3},
    )

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


def get_db():
    """Dependency for yielding database session in FastAPI routers."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def check_database_connection() -> dict:
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))

        db_url = make_url(settings.sync_database_url)

        return {
            "status": "connected",
            "host": db_url.host,
            "database": db_url.database,
        }

    except Exception as exc:
        logger.warning(f"Database connection check failed: {exc}")

        return {
            "status": "disconnected",
            "host": "unknown",
            "database": "unknown",
            "error": "Database server unreachable or credentials invalid"
        }
