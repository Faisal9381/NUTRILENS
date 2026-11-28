from datetime import datetime
from typing import Literal, Optional
from pydantic import BaseModel

PrimaryGoalType = Literal[
    "Muscle building / Gym",
    "Weight management",
    "Healthy lifestyle",
    "Sugar-conscious eating",
    "General fitness",
]

FoodPriorityType = Literal[
    "High protein",
    "Low sugar",
    "Low calories",
    "Balanced nutrition",
    "Taste and enjoyment",
]

NutritionalFocusType = Literal[
    "Protein-rich foods",
    "Low-fat foods",
    "Low-carb foods",
    "High-fibre foods",
    "No specific preference",
]

SugarImportanceType = Literal[
    "Very important",
    "Moderately important",
    "Not a priority",
]

ActivityLevelType = Literal[
    "Highly active",
    "Moderately active",
    "Mostly sedentary",
]


class NutritionProfileCreate(BaseModel):
    primary_goal: PrimaryGoalType
    food_priority: FoodPriorityType
    nutritional_focus: NutritionalFocusType
    sugar_importance: SugarImportanceType
    activity_level: ActivityLevelType


class NutritionProfileUpdate(BaseModel):
    primary_goal: Optional[PrimaryGoalType] = None
    food_priority: Optional[FoodPriorityType] = None
    nutritional_focus: Optional[NutritionalFocusType] = None
    sugar_importance: Optional[SugarImportanceType] = None
    activity_level: Optional[ActivityLevelType] = None


class NutritionProfileResponse(BaseModel):
    id: int
    user_id: int
    primary_goal: str
    food_priority: str
    nutritional_focus: str
    sugar_importance: str
    activity_level: str
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class OnboardingStatusResponse(BaseModel):
    onboarding_completed: bool
    profile: Optional[NutritionProfileResponse] = None
