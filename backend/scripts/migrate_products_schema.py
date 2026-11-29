"""
Non-destructive schema migration for NutriLens `products` and `barcode_lookup_cache`.

Adds new metadata, quality, and serving columns to `products` without deleting
or overwriting any existing records. Works on both PostgreSQL (Neon) and SQLite.

Usage:
    python scripts/migrate_products_schema.py
    python scripts/migrate_products_schema.py --database-url "postgresql://..."
"""
import argparse
import os
import sys
from pathlib import Path

# Ensure backend/ is importable
BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))

from sqlalchemy import create_engine, text
from app.core.config import settings
from app.database.session import Base
import app.models  # noqa: F401 - register all ORM models


PRODUCT_NEW_COLUMNS = [
    ("variant", "VARCHAR(255)"),
    ("quantity_value", "DOUBLE PRECISION" if False else "FLOAT"),
    ("quantity_unit", "VARCHAR(32)"),
    ("serving_nutrients", "JSON"),
    ("source_attribution", "VARCHAR(255)"),
    ("data_completeness", "VARCHAR(32) NOT NULL DEFAULT 'partial'"),
    ("verification_status", "VARCHAR(32) NOT NULL DEFAULT 'community'"),
    ("last_verified_at", "TIMESTAMP WITH TIME ZONE"),
]


def run_migration(database_url: str) -> None:
    connect_args = {"check_same_thread": False} if database_url.startswith("sqlite") else {"connect_timeout": 10}
    engine = create_engine(database_url, pool_pre_ping=True, connect_args=connect_args)

    # Create any missing tables (e.g. barcode_lookup_cache, or products on fresh DB)
    Base.metadata.create_all(bind=engine)

    is_sqlite = database_url.startswith("sqlite")
    with engine.begin() as conn:
        if is_sqlite:
            existing_cols = {
                row[1]
                for row in conn.execute(text("PRAGMA table_info(products)")).fetchall()
            }
            for col_name, col_type in PRODUCT_NEW_COLUMNS:
                if col_name not in existing_cols:
                    sqlite_type = col_type.replace("TIMESTAMP WITH TIME ZONE", "DATETIME")
                    conn.execute(text(f"ALTER TABLE products ADD COLUMN {col_name} {sqlite_type}"))
                    print(f"[SQLite] Added column products.{col_name}")
        else:
            for col_name, col_type in PRODUCT_NEW_COLUMNS:
                pg_type = "DOUBLE PRECISION" if col_type == "FLOAT" else col_type
                conn.execute(
                    text(f"ALTER TABLE products ADD COLUMN IF NOT EXISTS {col_name} {pg_type}")
                )
            # Helpful indexes for fast search & lookup on 20k+ rows
            conn.execute(text("CREATE INDEX IF NOT EXISTS ix_products_product_name ON products (product_name)"))
            conn.execute(text("CREATE INDEX IF NOT EXISTS ix_products_brand ON products (brand)"))
            conn.execute(text("CREATE INDEX IF NOT EXISTS ix_products_source ON products (source)"))
            print("[PostgreSQL] Verified columns and indexes on products & barcode_lookup_cache.")


def main():
    parser = argparse.ArgumentParser(description="Migrate NutriLens products schema safely.")
    parser.add_argument("--database-url", default=os.getenv("DATABASE_URL") or settings.sync_database_url)
    args = parser.parse_args()
    run_migration(args.database_url)


if __name__ == "__main__":
    main()
