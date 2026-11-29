import logging
import re
from datetime import datetime, timedelta, timezone
from typing import Optional, List
from sqlalchemy import or_
from sqlalchemy.orm import Session
from app.models.product import Product
from app.models.barcode_lookup_cache import BarcodeLookupCache
from app.schemas.product import ProductResponse, NutrientsSchema
from app.services.open_food_facts import OpenFoodFactsService
from app.services.usda_fdc_service import USDAFoodDataService

logger = logging.getLogger("nutrilens.product_service")
NEGATIVE_CACHE_TTL_HOURS = 24


def _normalize_barcode(raw: str) -> str:
    stripped = raw.strip()
    digits = re.sub(r"\D", "", stripped)
    return digits if 8 <= len(digits) <= 14 else stripped


class ProductService:
    @staticmethod
    def _model_to_schema(product: Product, cached: bool = True) -> ProductResponse:
        nutrients = NutrientsSchema(
            energy_kcal=product.energy_kcal_100g,
            fat=product.fat_100g,
            saturated_fat=product.saturated_fat_100g,
            carbohydrates=product.carbohydrates_100g,
            sugars=product.sugars_100g,
            added_sugars=product.added_sugars_100g,
            fiber=product.fiber_100g,
            proteins=product.proteins_100g,
            salt=product.salt_100g,
            sodium=product.sodium_100g,
        )
        return ProductResponse(
            id=product.id,
            barcode=product.barcode,
            product_name=product.product_name,
            brand=product.brand,
            categories=product.categories,
            serving_size=product.serving_size,
            image_url=product.image_url,
            ingredients_text=product.ingredients_text,
            allergens_text=str(product.allergens_text) if product.allergens_text else None,
            nutrients_per_100g=nutrients,
            source=product.source,
            cached=cached,
            created_at=product.created_at,
        )

    @classmethod
    async def get_or_fetch_product(
        cls,
        barcode: str,
        db: Optional[Session] = None
    ) -> Optional[ProductResponse]:
        """
        Local-first barcode lookup workflow:
        1. Normalize barcode and search local PostgreSQL `products` catalogue.
        2. Check negative lookup cache (`barcode_lookup_cache`) to avoid repeated external API hits.
        3. On miss, query USDA FoodData Central & Open Food Facts v2 API.
        4. Validate & persist suitable external records into `products`, or cache negative result.
        """
        clean_barcode = _normalize_barcode(barcode)

        # 1. Check local PostgreSQL / SQL catalogue first
        if db is not None:
            try:
                cached_product = db.query(Product).filter(Product.barcode == clean_barcode).first()
                if cached_product:
                    # Enrich missing image_url / ingredients_text from Open Food Facts once and persist
                    if not cached_product.image_url:
                        try:
                            raw_off = await OpenFoodFactsService.fetch_product_by_barcode(clean_barcode)
                            if raw_off:
                                off_img = raw_off.get("image_front_url") or raw_off.get("image_url") or raw_off.get("image_front_small_url")
                                off_ing = raw_off.get("ingredients_text") or raw_off.get("ingredients_text_en")
                                updated = False
                                if off_img:
                                    cached_product.image_url = off_img[:500]
                                    updated = True
                                if off_ing and not cached_product.ingredients_text:
                                    cached_product.ingredients_text = off_ing
                                    updated = True
                                if updated:
                                    db.commit()
                                    db.refresh(cached_product)
                        except Exception as enrich_exc:
                            db.rollback()
                            logger.debug(f"Image enrichment skipped for {clean_barcode}: {enrich_exc}")

                    logger.info(f"Local catalogue hit for barcode {clean_barcode}")
                    return cls._model_to_schema(cached_product, cached=True)

                # Check negative lookup cache before calling external APIs
                neg = (
                    db.query(BarcodeLookupCache)
                    .filter(BarcodeLookupCache.barcode == clean_barcode)
                    .first()
                )
                if neg and neg.expires_at:
                    exp = neg.expires_at if neg.expires_at.tzinfo else neg.expires_at.replace(tzinfo=timezone.utc)
                    if exp > datetime.now(timezone.utc):
                        logger.info(f"Negative cache hit for unknown barcode {clean_barcode}; skipping external APIs.")
                        return None
            except Exception as exc:
                logger.warning(f"Database lookup failed for barcode {clean_barcode}: {exc}")

        # 2. Cache miss: Query Official USDA FoodData Central Government API first
        logger.info(f"Cache miss for {clean_barcode}. Querying USDA FoodData Central & Open Food Facts...")
        parsed_data = await USDAFoodDataService.fetch_by_barcode(clean_barcode)

        # 3. Fallback to Open Food Facts v2 API if not in USDA FDC
        if not parsed_data:
            raw_product = await OpenFoodFactsService.fetch_product_by_barcode(clean_barcode)
            if raw_product:
                parsed_data = OpenFoodFactsService.parse_product_payload(clean_barcode, raw_product)

        # 4. Validate returned product data; if not found/invalid, record negative cache
        if not parsed_data or not (parsed_data.get("product_name") or "").strip():
            if db is not None:
                try:
                    now = datetime.now(timezone.utc)
                    exp = now + timedelta(hours=NEGATIVE_CACHE_TTL_HOURS)
                    neg = db.query(BarcodeLookupCache).filter(BarcodeLookupCache.barcode == clean_barcode).first()
                    if neg:
                        neg.status = "not_found"
                        neg.source_checked = "usda_fdc,open_food_facts"
                        neg.checked_at = now
                        neg.expires_at = exp
                    else:
                        db.add(
                            BarcodeLookupCache(
                                barcode=clean_barcode,
                                status="not_found",
                                source_checked="usda_fdc,open_food_facts",
                                checked_at=now,
                                expires_at=exp,
                            )
                        )
                    db.commit()
                except Exception as exc:
                    db.rollback()
                    logger.warning(f"Failed to write negative cache for {clean_barcode}: {exc}")
            return None

        # Set quality/attribution metadata on newly fetched external products
        src = parsed_data.get("source", "open_food_facts")
        parsed_data.setdefault(
            "verification_status",
            "verified" if src in ("usda_fdc", "govt_nin") else "community",
        )
        parsed_data.setdefault(
            "source_attribution",
            "Open Food Facts (ODbL-1.0)" if src == "open_food_facts" else "USDA FoodData Central",
        )

        # 5. Persist validated external product to local catalogue
        if db is not None:
            try:
                new_product = Product(**parsed_data)
                db.add(new_product)
                db.commit()
                db.refresh(new_product)
                logger.info(f"Successfully saved external product {clean_barcode} to catalogue (ID: {new_product.id})")
                return cls._model_to_schema(new_product, cached=False)
            except Exception as exc:
                db.rollback()
                logger.warning(f"Failed to persist product {clean_barcode} to database: {exc}")

        # If DB was not connected or persist failed, return parsed data directly
        nutrients = NutrientsSchema(
            energy_kcal=parsed_data.get("energy_kcal_100g"),
            fat=parsed_data.get("fat_100g"),
            saturated_fat=parsed_data.get("saturated_fat_100g"),
            carbohydrates=parsed_data.get("carbohydrates_100g"),
            sugars=parsed_data.get("sugars_100g"),
            added_sugars=parsed_data.get("added_sugars_100g"),
            fiber=parsed_data.get("fiber_100g"),
            proteins=parsed_data.get("proteins_100g"),
            salt=parsed_data.get("salt_100g"),
            sodium=parsed_data.get("sodium_100g"),
        )
        return ProductResponse(
            id=None,
            barcode=clean_barcode,
            product_name=parsed_data.get("product_name"),
            brand=parsed_data.get("brand"),
            categories=parsed_data.get("categories"),
            serving_size=parsed_data.get("serving_size"),
            image_url=parsed_data.get("image_url"),
            ingredients_text=parsed_data.get("ingredients_text"),
            allergens_text=str(parsed_data.get("allergens_text")) if parsed_data.get("allergens_text") else None,
            nutrients_per_100g=nutrients,
            source=parsed_data.get("source", "open_food_facts"),
            cached=False,
            created_at=None,
        )

    @classmethod
    async def search_products(
        cls,
        query: Optional[str] = None,
        category: Optional[str] = None,
        limit: int = 20,
        db: Optional[Session] = None,
    ) -> List[ProductResponse]:
        """
        Search products in the local SQL database first, and enrich with
        official USDA FoodData Central government database when searching by name.
        """
        results: List[ProductResponse] = []
        seen_barcodes = set()

        if db is not None:
            q_obj = db.query(Product)
            if category and category.strip():
                cat_term = f"%{category.strip()}%"
                q_obj = q_obj.filter(Product.categories.ilike(cat_term))
            if query and query.strip():
                term = f"%{query.strip()}%"
                q_obj = q_obj.filter(
                    or_(
                        Product.product_name.ilike(term),
                        Product.brand.ilike(term),
                        Product.categories.ilike(term),
                        Product.barcode.ilike(term),
                    )
                )
            rows = q_obj.order_by(Product.id.asc()).limit(limit).all()
            for r in rows:
                seen_barcodes.add(r.barcode)
                results.append(cls._model_to_schema(r, cached=True))

        # Enrich with live USDA FoodData Central government search if user typed a query
        if query and query.strip() and len(results) < limit:
            usda_items = await USDAFoodDataService.search_foods(
                query=query.strip(), limit=min(8, limit - len(results))
            )
            for item in usda_items:
                bc = item["barcode"]
                if bc in seen_barcodes:
                    continue
                seen_barcodes.add(bc)
                if db is not None:
                    try:
                        existing = db.query(Product).filter(Product.barcode == bc).first()
                        if existing:
                            results.append(cls._model_to_schema(existing, cached=True))
                            continue
                        new_p = Product(**item)
                        db.add(new_p)
                        db.commit()
                        db.refresh(new_p)
                        results.append(cls._model_to_schema(new_p, cached=False))
                        continue
                    except Exception:
                        db.rollback()
                nutrients = NutrientsSchema(
                    energy_kcal=item.get("energy_kcal_100g"),
                    fat=item.get("fat_100g"),
                    saturated_fat=item.get("saturated_fat_100g"),
                    carbohydrates=item.get("carbohydrates_100g"),
                    sugars=item.get("sugars_100g"),
                    added_sugars=item.get("added_sugars_100g"),
                    fiber=item.get("fiber_100g"),
                    proteins=item.get("proteins_100g"),
                    salt=item.get("salt_100g"),
                    sodium=item.get("sodium_100g"),
                )
                results.append(
                    ProductResponse(
                        id=None,
                        barcode=bc,
                        product_name=item.get("product_name"),
                        brand=item.get("brand"),
                        categories=item.get("categories"),
                        serving_size=item.get("serving_size"),
                        image_url=None,
                        ingredients_text=item.get("ingredients_text"),
                        allergens_text=None,
                        nutrients_per_100g=nutrients,
                        source=item.get("source", "usda_fooddata_central"),
                        cached=False,
                        created_at=None,
                    )
                )

        return results
