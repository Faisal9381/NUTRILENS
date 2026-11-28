"""
Nutrition Profile & Onboarding Survey Router — NutriLens API

Endpoints (all require authenticated Bearer token):
  POST /nutrition-profile         — Create nutrition profile (409 if duplicate)
  GET  /nutrition-profile         — Retrieve authenticated user's profile
  PUT  /nutrition-profile         — Update authenticated user's profile
  GET  /nutrition-profile/status  — Check whether onboarding is completed
"""
from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.models.nutrition_profile import NutritionProfile
from app.routers.auth import get_current_user_optional_db, _try_db
from app.schemas.nutrition_profile import (
    NutritionProfileCreate,
    NutritionProfileUpdate,
    NutritionProfileResponse,
    OnboardingStatusResponse,
)

router = APIRouter(prefix="/nutrition-profile", tags=["Nutrition Profile"])

DATA_DIR = Path(__file__).resolve().parent.parent.parent / "data"
PROFILES_FILE = DATA_DIR / "nutrition_profiles.json"


def _get_optional_db():
    db = None
    try:
        from app.database.session import SessionLocal
        db = SessionLocal()
        yield db
    finally:
        if db is not None:
            try:
                db.close()
            except Exception:
                pass


def _get_user_id(current_user) -> int:
    if hasattr(current_user, "id"):
        return int(current_user.id)
    return int(current_user.get("id", 0))


def _load_file_profiles() -> dict:
    if PROFILES_FILE.exists():
        try:
            return json.loads(PROFILES_FILE.read_text(encoding="utf-8"))
        except Exception:
            return {}
    return {}


def _save_file_profiles(profiles: dict) -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    PROFILES_FILE.write_text(json.dumps(profiles, indent=2), encoding="utf-8")


@router.post(
    "",
    response_model=NutritionProfileResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_nutrition_profile(
    payload: NutritionProfileCreate,
    current_user=Depends(get_current_user_optional_db),
    db: Optional[Session] = Depends(_get_optional_db),
):
    """Create a nutrition profile for the authenticated user (one profile per user)."""
    user_id = _get_user_id(current_user)

    if _try_db(db):
        existing = (
            db.query(NutritionProfile)
            .filter(NutritionProfile.user_id == user_id)
            .first()
        )
        if existing:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Nutrition profile already exists. Use PUT to update.",
            )
        profile = NutritionProfile(user_id=user_id, **payload.model_dump())
        db.add(profile)
        db.commit()
        db.refresh(profile)
        return profile

    profiles = _load_file_profiles()
    key = str(user_id)
    if key in profiles:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Nutrition profile already exists. Use PUT to update.",
        )
    now_iso = datetime.now(timezone.utc).isoformat()
    record = {
        "id": len(profiles) + 1,
        "user_id": user_id,
        **payload.model_dump(),
        "created_at": now_iso,
        "updated_at": now_iso,
    }
    profiles[key] = record
    _save_file_profiles(profiles)
    return record


@router.get("", response_model=NutritionProfileResponse)
def get_nutrition_profile(
    current_user=Depends(get_current_user_optional_db),
    db: Optional[Session] = Depends(_get_optional_db),
):
    """Retrieve the authenticated user's nutrition profile."""
    user_id = _get_user_id(current_user)

    if _try_db(db):
        profile = (
            db.query(NutritionProfile)
            .filter(NutritionProfile.user_id == user_id)
            .first()
        )
        if not profile:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Nutrition profile not found.",
            )
        return profile

    profiles = _load_file_profiles()
    record = profiles.get(str(user_id))
    if not record:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Nutrition profile not found.",
        )
    return record


@router.put("", response_model=NutritionProfileResponse)
def update_nutrition_profile(
    payload: NutritionProfileUpdate,
    current_user=Depends(get_current_user_optional_db),
    db: Optional[Session] = Depends(_get_optional_db),
):
    """Update the authenticated user's nutrition profile."""
    user_id = _get_user_id(current_user)
    updates = payload.model_dump(exclude_unset=True)

    if _try_db(db):
        profile = (
            db.query(NutritionProfile)
            .filter(NutritionProfile.user_id == user_id)
            .first()
        )
        if not profile:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Nutrition profile not found.",
            )
        for field, value in updates.items():
            setattr(profile, field, value)
        db.commit()
        db.refresh(profile)
        return profile

    profiles = _load_file_profiles()
    key = str(user_id)
    record = profiles.get(key)
    if not record:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Nutrition profile not found.",
        )
    record.update(updates)
    record["updated_at"] = datetime.now(timezone.utc).isoformat()
    profiles[key] = record
    _save_file_profiles(profiles)
    return record


@router.get("/status", response_model=OnboardingStatusResponse)
def get_onboarding_status(
    current_user=Depends(get_current_user_optional_db),
    db: Optional[Session] = Depends(_get_optional_db),
):
    """Check whether the authenticated user has completed the nutrition survey."""
    user_id = _get_user_id(current_user)

    if _try_db(db):
        profile = (
            db.query(NutritionProfile)
            .filter(NutritionProfile.user_id == user_id)
            .first()
        )
        return OnboardingStatusResponse(
            onboarding_completed=profile is not None,
            profile=profile,
        )

    profiles = _load_file_profiles()
    record = profiles.get(str(user_id))
    return OnboardingStatusResponse(
        onboarding_completed=record is not None,
        profile=record,
    )
