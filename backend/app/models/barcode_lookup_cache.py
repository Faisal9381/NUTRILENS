from sqlalchemy import Column, Integer, String, DateTime
from sqlalchemy.sql import func
from app.database.session import Base


class BarcodeLookupCache(Base):
    """
    Caches negative (not-found) external barcode lookup results with a TTL
    so repeated scans of unknown barcodes avoid hammering external APIs.
    """
    __tablename__ = "barcode_lookup_cache"

    id = Column(Integer, primary_key=True, index=True)
    barcode = Column(String(64), unique=True, index=True, nullable=False)
    status = Column(String(32), default="not_found", nullable=False)
    source_checked = Column(String(120), nullable=True)
    checked_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    expires_at = Column(DateTime(timezone=True), nullable=False)
