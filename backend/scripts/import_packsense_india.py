"""
Bulk Importer for PackSense/packsense-india (Open Food Facts ODbL-1.0 India snapshot).

Features:
  - Streams dataset download to disk (low memory footprint)
  - Processes CSV in configurable batches (default 500)
  - Validates barcodes (8-14 digits, rejects dummy all-zero/repeated codes)
  - Rejects missing names, error-flagged rows, and rows with zero nutrition data
  - Never treats missing nutritional values as 0 (preserves NULL)
  - Distinguishes source-provided vs calculated values in `raw_nutriments`
  - Upserts in batches without overwriting verified government records
  - Resumable via JSON state checkpoint after each batch

Usage:
    python scripts/import_packsense_india.py --limit 200
    python scripts/import_packsense_india.py --batch-size 500
    python scripts/import_packsense_india.py --database-url "postgresql://..." --reset-state
"""
import argparse
import csv
import json
import logging
import os
import re
import sys
import time
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import httpx
from sqlalchemy import create_engine, func, text
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert

BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))

from app.core.config import settings
from app.models.product import Product
from scripts.migrate_products_schema import run_migration

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
)
logger = logging.getLogger("packsense_importer")

DATASET_URL = "https://huggingface.co/datasets/PackSense/packsense-india/resolve/main/india_products.csv"
DEFAULT_CSV_PATH = BACKEND_DIR / "data" / "packsense_india.csv"
DEFAULT_STATE_PATH = BACKEND_DIR / "data" / "import_packsense_state.json"
SOURCE_ATTR = "Open Food Facts (ODbL-1.0) via PackSense/packsense-india"


def download_csv(url: str, dest: Path, refresh: bool = False) -> Path:
    dest.parent.mkdir(parents=True, exist_ok=True)
    if dest.exists() and dest.stat().st_size > 100_000 and not refresh:
        logger.info(f"Using cached dataset CSV: {dest} ({dest.stat().st_size / (1024*1024):.2f} MB)")
        return dest

    logger.info(f"Streaming download from {url} -> {dest}")
    tmp_path = dest.with_suffix(".csv.part")
    bytes_dl = 0
    with httpx.stream("GET", url, follow_redirects=True, timeout=120.0) as resp:
        resp.raise_for_status()
        with open(tmp_path, "wb") as fh:
            for chunk in resp.iter_bytes(chunk_size=65536):
                fh.write(chunk)
                bytes_dl += len(chunk)
    tmp_path.replace(dest)
    logger.info(f"Downloaded {bytes_dl / (1024*1024):.2f} MB to {dest}")
    return dest


def _parse_float(val: Any) -> Optional[float]:
    if val is None:
        return None
    s = str(val).strip()
    if not s or s.lower() in ("nan", "none", "null", "unknown"):
        return None
    try:
        num = float(s)
        if num < 0:
            return None
        return round(num, 3)
    except ValueError:
        return None


def _clean_tag_list(raw: Any) -> Optional[str]:
    if not raw:
        return None
    parts = [
        p.strip().replace("en:", "").replace("-", " ").title()
        for p in str(raw).split("|")
        if p.strip()
    ]
    # Deduplicate preserving order
    seen = set()
    cleaned = []
    for p in parts:
        if p.lower() not in seen and p.lower() != "unknown":
            seen.add(p.lower())
            cleaned.append(p)
    return ", ".join(cleaned[:8]) if cleaned else None


def normalize_barcode(raw_code: Any) -> Optional[str]:
    if not raw_code:
        return None
    digits = re.sub(r"\D", "", str(raw_code).strip())
    if not (8 <= len(digits) <= 14):
        return None
    # Reject dummy codes like 0000000000000 or 11111111
    if len(set(digits)) <= 1:
        return None
    return digits


def transform_row(row: Dict[str, str]) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
    """
    Validate and normalize a PackSense CSV row into a Product dict.
    Returns (product_dict, rejection_reason).
    """
    barcode = normalize_barcode(row.get("code"))
    if not barcode:
        return None, "invalid_barcode"

    name = (row.get("product_name") or "").strip()
    if not name or name.lower() in ("unknown", "unknown product", "none", "null"):
        return None, "missing_name"

    err_flags = _parse_float(row.get("open_error_flags"))
    if err_flags is not None and err_flags > 0:
        return None, "open_error_flags"

    existence = (row.get("existence_status") or "").strip()
    if existence and existence != "present_in_snapshot":
        return None, "not_present_in_snapshot"

    # Extract raw nutrients (None if missing — never 0)
    energy_kcal = _parse_float(row.get("energy_kcal"))
    energy_kj = _parse_float(row.get("energy_kj"))
    fat = _parse_float(row.get("fat"))
    sat_fat = _parse_float(row.get("saturated_fat"))
    carbs = _parse_float(row.get("carbohydrates"))
    sugars = _parse_float(row.get("sugars"))
    fiber = _parse_float(row.get("fiber"))
    proteins = _parse_float(row.get("proteins"))
    salt = _parse_float(row.get("salt"))
    sodium = _parse_float(row.get("sodium"))

    calculated_fields: List[str] = []
    serving_nutrients: Optional[Dict[str, Any]] = None

    # Handle serving-based nutrition if nutrition_per == 'serving'
    nutrition_per = (row.get("nutrition_per") or "").strip().lower()
    serving_amt = _parse_float(row.get("serving_amount"))
    serving_unit = (row.get("serving_unit") or "").strip().lower()

    if nutrition_per == "serving":
        serving_nutrients = {
            k: v
            for k, v in {
                "energy_kcal": energy_kcal,
                "fat": fat,
                "saturated_fat": sat_fat,
                "carbohydrates": carbs,
                "sugars": sugars,
                "fiber": fiber,
                "proteins": proteins,
                "salt": salt,
                "sodium": sodium,
            }.items()
            if v is not None
        } or None
        if serving_amt and serving_amt > 0 and serving_unit in ("g", "ml", "gm", "grams"):
            factor = 100.0 / serving_amt
            energy_kcal = round(energy_kcal * factor, 2) if energy_kcal is not None else None
            energy_kj = round(energy_kj * factor, 2) if energy_kj is not None else None
            fat = round(fat * factor, 2) if fat is not None else None
            sat_fat = round(sat_fat * factor, 2) if sat_fat is not None else None
            carbs = round(carbs * factor, 2) if carbs is not None else None
            sugars = round(sugars * factor, 2) if sugars is not None else None
            fiber = round(fiber * factor, 2) if fiber is not None else None
            proteins = round(proteins * factor, 2) if proteins is not None else None
            salt = round(salt * factor, 3) if salt is not None else None
            sodium = round(sodium * factor, 3) if sodium is not None else None
            calculated_fields.append("scaled_from_serving_to_100g")
        else:
            return None, "unscalable_serving_nutrition"

    # Compute energy_kcal from kJ if needed
    if energy_kcal is None and energy_kj is not None and energy_kj > 0:
        energy_kcal = round(energy_kj / 4.184, 2)
        calculated_fields.append("energy_kcal_from_kj")

    # Compute sodium from salt if needed (salt_g / 2.5 = sodium_g)
    if sodium is None and salt is not None:
        sodium = round(salt / 2.5, 3)
        calculated_fields.append("sodium_from_salt")

    # Sanity bounds per 100g/ml
    if energy_kcal is not None and energy_kcal > 1000:
        return None, "outlier_energy"
    for macro in (fat, sat_fat, carbs, sugars, fiber, proteins):
        if macro is not None and macro > 100.5:
            return None, "outlier_macro"

    brand = (row.get("brands") or "").strip()[:255] or None

    # Must have at least 1 valid nutritional value, OR have a valid brand for metadata_only
    core_values = [energy_kcal, fat, sat_fat, carbs, sugars, fiber, proteins, salt, sodium]
    present_count = sum(1 for v in core_values if v is not None)
    if present_count == 0 and not brand:
        return None, "no_nutrition_or_brand"

    if (
        energy_kcal is not None
        and proteins is not None
        and carbs is not None
        and sugars is not None
        and fat is not None
        and sat_fat is not None
        and (sodium is not None or salt is not None)
    ):
        completeness = "complete"
    elif present_count >= 3:
        completeness = "partial"
    elif present_count >= 1:
        completeness = "minimal"
    else:
        completeness = "metadata_only"

    # Quantity & serving size
    q_amt = _parse_float(row.get("product_quantity")) or _parse_float(row.get("quantity_amount"))
    q_unit = (row.get("product_quantity_unit") or row.get("quantity_unit") or "").strip() or None
    serving_size = f"{serving_amt:g} {serving_unit}".strip() if serving_amt and serving_unit else None

    categories = _clean_tag_list(row.get("categories_tags"))
    if not categories:
        pnns = (row.get("pnns_groups_2") or row.get("pnns_groups_1") or "").strip()
        if pnns and pnns.lower() != "unknown":
            categories = pnns.replace("-", " ").title()

    allergens = _clean_tag_list(row.get("allergens_tags"))

    raw_meta = {
        "nutriscore_grade": (row.get("nutriscore_grade") or "").strip() or None,
        "nova_group": (row.get("nova_group") or "").strip() or None,
        "nutrition_format": (row.get("nutrition_format") or "").strip() or None,
        "calculated_fields": calculated_fields,
        "last_modified_t": (row.get("last_modified_t") or "").strip() or None,
    }

    return {
        "barcode": barcode,
        "product_name": name[:255],
        "brand": brand,
        "variant": None,
        "categories": categories,
        "quantity_value": q_amt,
        "quantity_unit": q_unit[:32] if q_unit else None,
        "serving_size": serving_size[:100] if serving_size else None,
        "serving_nutrients": serving_nutrients,
        "image_url": None,
        "ingredients_text": None,
        "allergens_text": allergens,
        "energy_kcal_100g": energy_kcal,
        "fat_100g": fat,
        "saturated_fat_100g": sat_fat,
        "carbohydrates_100g": carbs,
        "sugars_100g": sugars,
        "added_sugars_100g": None,
        "fiber_100g": fiber,
        "proteins_100g": proteins,
        "salt_100g": salt,
        "sodium_100g": sodium,
        "raw_nutriments": raw_meta,
        "source": "packsense_india",
        "source_attribution": SOURCE_ATTR,
        "data_completeness": completeness,
        "verification_status": "community",
    }, None


def upsert_batch(engine, batch: List[Dict[str, Any]], is_sqlite: bool) -> int:
    if not batch:
        return 0
    # Deduplicate within batch by barcode (keep last)
    deduped = list({item["barcode"]: item for item in batch}.values())

    insert_fn = sqlite_insert if is_sqlite else pg_insert
    stmt = insert_fn(Product).values(deduped)

    update_cols = {
        "product_name": stmt.excluded.product_name,
        "brand": func.coalesce(stmt.excluded.brand, Product.brand),
        "categories": func.coalesce(stmt.excluded.categories, Product.categories),
        "quantity_value": func.coalesce(stmt.excluded.quantity_value, Product.quantity_value),
        "quantity_unit": func.coalesce(stmt.excluded.quantity_unit, Product.quantity_unit),
        "serving_size": func.coalesce(stmt.excluded.serving_size, Product.serving_size),
        "serving_nutrients": func.coalesce(stmt.excluded.serving_nutrients, Product.serving_nutrients),
        "allergens_text": func.coalesce(stmt.excluded.allergens_text, Product.allergens_text),
        "energy_kcal_100g": stmt.excluded.energy_kcal_100g,
        "fat_100g": stmt.excluded.fat_100g,
        "saturated_fat_100g": stmt.excluded.saturated_fat_100g,
        "carbohydrates_100g": stmt.excluded.carbohydrates_100g,
        "sugars_100g": stmt.excluded.sugars_100g,
        "fiber_100g": stmt.excluded.fiber_100g,
        "proteins_100g": stmt.excluded.proteins_100g,
        "salt_100g": stmt.excluded.salt_100g,
        "sodium_100g": stmt.excluded.sodium_100g,
        "raw_nutriments": stmt.excluded.raw_nutriments,
        "source": stmt.excluded.source,
        "source_attribution": stmt.excluded.source_attribution,
        "data_completeness": stmt.excluded.data_completeness,
        "verification_status": stmt.excluded.verification_status,
        "updated_at": func.now(),
    }

    # Never overwrite government/official verified records
    stmt = stmt.on_conflict_do_update(
        index_elements=["barcode"],
        set_=update_cols,
        where=(Product.verification_status != "verified"),
    )

    with engine.begin() as conn:
        result = conn.execute(stmt)
        return result.rowcount or len(deduped)


def load_state(path: Path, reset: bool) -> Dict[str, Any]:
    if reset or not path.exists():
        return {"last_row_index": -1, "imported": 0, "rejected": 0, "reasons": {}}
    with open(path, "r", encoding="utf-8") as fh:
        return json.load(fh)


def save_state(path: Path, state: Dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(state, fh, indent=2)


def main():
    parser = argparse.ArgumentParser(description="Bulk import PackSense/packsense-india into NutriLens DB.")
    parser.add_argument("--database-url", default=os.getenv("DATABASE_URL") or settings.sync_database_url)
    parser.add_argument("--csv-path", type=Path, default=DEFAULT_CSV_PATH)
    parser.add_argument("--state-path", type=Path, default=DEFAULT_STATE_PATH)
    parser.add_argument("--batch-size", type=int, default=500)
    parser.add_argument("--limit", type=int, default=0, help="Max valid rows to import (0 = all)")
    parser.add_argument("--refresh", action="store_true", help="Re-download CSV even if cached")
    parser.add_argument("--reset-state", action="store_true", help="Restart from row 0")
    args = parser.parse_args()

    t0 = time.time()
    db_url = args.database_url
    is_sqlite = db_url.startswith("sqlite")
    run_migration(db_url)

    connect_args = {"check_same_thread": False} if is_sqlite else {"connect_timeout": 15}
    engine = create_engine(db_url, pool_pre_ping=True, connect_args=connect_args)

    csv_path = download_csv(DATASET_URL, args.csv_path, refresh=args.refresh)
    state = load_state(args.state_path, reset=args.reset_state)
    resume_after = state.get("last_row_index", -1)

    with engine.connect() as conn:
        start_count = conn.execute(text("SELECT COUNT(*) FROM products")).scalar() or 0

    logger.info(
        f"Starting import (resume_after_row={resume_after}, batch_size={args.batch_size}, "
        f"limit={args.limit or 'ALL'}, existing_products={start_count})"
    )

    batch: List[Dict[str, Any]] = []
    reasons: Counter = Counter(state.get("reasons", {}))
    session_imported = 0
    session_rejected = 0
    session_processed = 0
    last_idx = resume_after

    with open(csv_path, "r", encoding="utf-8", errors="replace", newline="") as fh:
        reader = csv.DictReader(fh)
        for idx, row in enumerate(reader):
            if idx <= resume_after:
                continue

            session_processed += 1
            last_idx = idx
            item, reason = transform_row(row)
            if item is None:
                session_rejected += 1
                reasons[reason or "unknown"] += 1
                continue

            batch.append(item)
            if len(batch) >= args.batch_size:
                affected = upsert_batch(engine, batch, is_sqlite=is_sqlite)
                session_imported += affected
                batch.clear()
                state = {
                    "last_row_index": last_idx,
                    "imported": state.get("imported", 0) + affected,
                    "rejected": state.get("rejected", 0) + session_rejected,
                    "reasons": dict(reasons),
                    "updated_at": datetime.now(timezone.utc).isoformat(),
                }
                save_state(args.state_path, state)
                logger.info(
                    f"Row {idx}: committed batch (session_imported={session_imported}, "
                    f"session_rejected={session_rejected})"
                )

            if args.limit and session_imported + len(batch) >= args.limit:
                break

    if batch:
        affected = upsert_batch(engine, batch, is_sqlite=is_sqlite)
        session_imported += affected
        batch.clear()

    state = {
        "last_row_index": last_idx,
        "imported": state.get("imported", 0) + session_imported,
        "rejected": state.get("rejected", 0) + session_rejected,
        "reasons": dict(reasons),
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }
    save_state(args.state_path, state)

    with engine.connect() as conn:
        end_count = conn.execute(text("SELECT COUNT(*) FROM products")).scalar() or 0

    elapsed = round(time.time() - t0, 2)
    summary = {
        "database_dialect": "sqlite" if is_sqlite else "postgresql",
        "rows_scanned_this_run": session_processed,
        "upserted_this_run": session_imported,
        "rejected_this_run": session_rejected,
        "rejection_breakdown": dict(reasons),
        "products_before": start_count,
        "products_after": end_count,
        "elapsed_seconds": elapsed,
    }
    print("\n=== IMPORT SUMMARY ===")
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()
