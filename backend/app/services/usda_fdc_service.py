"""
Official USDA FoodData Central (FDC) Government Database Service
API Docs: https://fdc.nal.usda.gov/api-guide.html
"""
import httpx
import logging
from typing import Optional, Dict, Any, List
from app.core.config import settings

logger = logging.getLogger("nutrilens.usda_fdc")

USDA_SEARCH_URL = "https://api.nal.usda.gov/fdc/v1/foods/search"

# USDA Nutrient IDs
NUTRIENT_MAP = {
    1008: "energy_kcal_100g",     # Energy (kcal)
    1003: "proteins_100g",        # Protein (g)
    1004: "fat_100g",             # Total lipid (fat) (g)
    1258: "saturated_fat_100g",   # Fatty acids, total saturated (g)
    1005: "carbohydrates_100g",   # Carbohydrate, by difference (g)
    2000: "sugars_100g",          # Sugars, total including NLEA (g)
    1235: "added_sugars_100g",    # Sugars, added (g)
    1079: "fiber_100g",           # Fiber, total dietary (g)
    1093: "sodium_100g",          # Sodium, Na (mg -> converted to g)
}


class USDAFoodDataService:
    @staticmethod
    def _parse_food_item(item: Dict[str, Any], fallback_barcode: Optional[str] = None) -> Dict[str, Any]:
        nutrients: Dict[str, Optional[float]] = {
            "energy_kcal_100g": None,
            "fat_100g": None,
            "saturated_fat_100g": None,
            "carbohydrates_100g": None,
            "sugars_100g": None,
            "added_sugars_100g": None,
            "fiber_100g": None,
            "proteins_100g": None,
            "salt_100g": None,
            "sodium_100g": None,
        }

        for n in item.get("foodNutrients", []):
            nid = n.get("nutrientId")
            val = n.get("value")
            if nid in NUTRIENT_MAP and val is not None:
                field = NUTRIENT_MAP[nid]
                try:
                    num_val = float(val)
                    # USDA reports sodium in mg/100g; convert to g/100g to match schema
                    if field == "sodium_100g":
                        num_val = round(num_val / 1000.0, 4)
                    nutrients[field] = round(num_val, 2)
                except (TypeError, ValueError):
                    pass

        if nutrients["sodium_100g"] is not None:
            nutrients["salt_100g"] = round(nutrients["sodium_100g"] * 2.5, 2)

        serving_size = None
        if item.get("servingSize") and item.get("servingSizeUnit"):
            serving_size = f"{item['servingSize']}{item['servingSizeUnit']}"
        elif item.get("householdServingFullText"):
            serving_size = item["householdServingFullText"]

        barcode = item.get("gtinUpc") or fallback_barcode or f"usda-{item.get('fdcId')}"

        return {
            "barcode": str(barcode).strip(),
            "product_name": (item.get("description") or "USDA Verified Food").title(),
            "brand": item.get("brandOwner") or item.get("brandName") or "USDA FoodData Central",
            "categories": item.get("foodCategory") or item.get("dataType") or "Government Verified",
            "serving_size": serving_size,
            "image_url": None,
            "ingredients_text": item.get("ingredients"),
            "allergens_text": None,
            **nutrients,
            "raw_nutriments": {"fdcId": item.get("fdcId"), "dataType": item.get("dataType")},
            "source": "usda_fooddata_central",
        }

    @classmethod
    async def fetch_by_barcode(cls, barcode: str) -> Optional[Dict[str, Any]]:
        """Query USDA FoodData Central for an exact GTIN/UPC barcode."""
        clean = barcode.strip()
        params = {
            "api_key": settings.USDA_API_KEY,
            "query": clean,
            "pageSize": 5,
        }
        try:
            async with httpx.AsyncClient(timeout=8.0) as client:
                resp = await client.get(USDA_SEARCH_URL, params=params)
                if resp.status_code != 200:
                    logger.warning(f"USDA FDC returned {resp.status_code} for {clean}")
                    return None
                foods = resp.json().get("foods", [])
                for f in foods:
                    if str(f.get("gtinUpc", "")).strip() == clean:
                        return cls._parse_food_item(f, fallback_barcode=clean)
                return None
        except Exception as exc:
            logger.warning(f"USDA FDC barcode lookup error for {clean}: {exc}")
            return None

    @classmethod
    async def search_foods(cls, query: str, limit: int = 10) -> List[Dict[str, Any]]:
        """Search official USDA FoodData Central database by food name."""
        params = {
            "api_key": settings.USDA_API_KEY,
            "query": query.strip(),
            "pageSize": limit,
            "dataType": ["Branded", "Foundation", "SR Legacy"],
        }
        try:
            async with httpx.AsyncClient(timeout=8.0) as client:
                resp = await client.get(USDA_SEARCH_URL, params=params)
                if resp.status_code != 200:
                    return []
                foods = resp.json().get("foods", [])
                return [cls._parse_food_item(f) for f in foods]
        except Exception as exc:
            logger.warning(f"USDA FDC search error for '{query}': {exc}")
            return []
