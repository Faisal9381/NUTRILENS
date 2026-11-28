/**
 * NutriLens — Phase 2 Personalization Engine
 *
 * Deterministically selects:
 *   1. Up to TWO prominent nutrient highlights tailored to the user's saved survey profile.
 *   2. A Personalized Match Score (out of 10) separate from the objective 0–5.0 backend rating.
 *
 * Rules:
 *   - Never fabricates missing nutrient values; falls back to the next relevant available nutrient.
 *   - If only one relevant nutrient is available, returns one highlight.
 *   - Clearly distinguishes personalized match from official government/objective ratings.
 */
import { NutrientsPer100g } from '../types/product';
import { NutritionProfilePayload } from './apiClient';

export interface NutrientHighlight {
  key: string;
  label: string;
  icon: string;
  valueDisplay: string;
  unit: string;
  basis: string;
  tone: 'positive' | 'caution' | 'neutral';
  bg: string;
  border: string;
  accent: string;
}

export interface PersonalizedMatchResult {
  score: number;
  maxScore: number;
  label: string;
  color: string;
  explanation: string;
  disclaimer: string;
}

interface NutrientMeta {
  label: string;
  icon: string;
  unit: string;
  format: (v: number) => string;
  evaluateTone: (v: number) => 'positive' | 'caution' | 'neutral';
}

const NUTRIENT_META: Record<string, NutrientMeta> = {
  proteins: {
    label: 'PROTEIN',
    icon: '💪',
    unit: 'g',
    format: (v) => `${Number(v.toFixed(1))}`,
    evaluateTone: (v) => (v >= 10 ? 'positive' : v < 3 ? 'neutral' : 'neutral'),
  },
  sugars: {
    label: 'TOTAL SUGAR',
    icon: '🍬',
    unit: 'g',
    format: (v) => `${Number(v.toFixed(1))}`,
    evaluateTone: (v) => (v <= 5 ? 'positive' : v >= 15 ? 'caution' : 'neutral'),
  },
  added_sugars: {
    label: 'ADDED SUGAR',
    icon: '🍯',
    unit: 'g',
    format: (v) => `${Number(v.toFixed(1))}`,
    evaluateTone: (v) => (v <= 2 ? 'positive' : v >= 10 ? 'caution' : 'neutral'),
  },
  energy_kcal: {
    label: 'CALORIES',
    icon: '🔥',
    unit: 'kcal',
    format: (v) => `${Math.round(v)}`,
    evaluateTone: (v) => (v <= 150 ? 'positive' : v >= 450 ? 'caution' : 'neutral'),
  },
  fiber: {
    label: 'FIBRE',
    icon: '🌾',
    unit: 'g',
    format: (v) => `${Number(v.toFixed(1))}`,
    evaluateTone: (v) => (v >= 5 ? 'positive' : 'neutral'),
  },
  fat: {
    label: 'TOTAL FAT',
    icon: '🥑',
    unit: 'g',
    format: (v) => `${Number(v.toFixed(1))}`,
    evaluateTone: (v) => (v <= 3 ? 'positive' : v >= 20 ? 'caution' : 'neutral'),
  },
  saturated_fat: {
    label: 'SAT. FAT',
    icon: '🧈',
    unit: 'g',
    format: (v) => `${Number(v.toFixed(1))}`,
    evaluateTone: (v) => (v <= 1.5 ? 'positive' : v >= 6 ? 'caution' : 'neutral'),
  },
  carbohydrates: {
    label: 'CARBS',
    icon: '🍞',
    unit: 'g',
    format: (v) => `${Number(v.toFixed(1))}`,
    evaluateTone: (v) => (v <= 15 ? 'positive' : v >= 60 ? 'caution' : 'neutral'),
  },
  sodium: {
    label: 'SODIUM',
    icon: '🧂',
    unit: 'mg',
    format: (v) => `${v < 10 ? Math.round(v * 1000) : Math.round(v)}`,
    evaluateTone: (v) => {
      const mg = v < 10 ? v * 1000 : v;
      return mg <= 120 ? 'positive' : mg >= 600 ? 'caution' : 'neutral';
    },
  },
};

function getTonePalette(tone: 'positive' | 'caution' | 'neutral') {
  if (tone === 'positive') {
    return { bg: '#ECFDF3', border: '#A7F3D0', accent: '#166534' };
  }
  if (tone === 'caution') {
    return { bg: '#FFF4ED', border: '#FED7AA', accent: '#B45309' };
  }
  return { bg: '#F5ECFF', border: '#DDD6FE', accent: '#5B3491' };
}

function getCandidatePriorityOrder(profile: NutritionProfilePayload | null): string[] {
  if (!profile) {
    return ['proteins', 'sugars', 'energy_kcal', 'fiber'];
  }

  const goal = profile.primary_goal;
  const prio = profile.food_priority;
  const focus = profile.nutritional_focus;
  const sugarImp = profile.sugar_importance;

  // Sugar-conscious priority
  if (
    goal === 'Sugar-conscious eating' ||
    prio === 'Low sugar' ||
    sugarImp === 'Very important'
  ) {
    if (goal === 'Muscle building / Gym' || prio === 'High protein') {
      return ['proteins', 'sugars', 'added_sugars', 'energy_kcal', 'fiber'];
    }
    return ['sugars', 'added_sugars', 'carbohydrates', 'fiber', 'proteins'];
  }

  // Gym / Muscle building
  if (
    goal === 'Muscle building / Gym' ||
    prio === 'High protein' ||
    focus === 'Protein-rich foods'
  ) {
    return ['proteins', 'sugars', 'energy_kcal', 'fiber', 'saturated_fat'];
  }

  // Weight management / Low calories
  if (goal === 'Weight management' || prio === 'Low calories') {
    return ['energy_kcal', 'proteins', 'fiber', 'sugars', 'fat'];
  }

  // Low-fat focus
  if (focus === 'Low-fat foods') {
    return ['fat', 'saturated_fat', 'energy_kcal', 'proteins', 'fiber'];
  }

  // Low-carb focus
  if (focus === 'Low-carb foods') {
    return ['carbohydrates', 'sugars', 'proteins', 'fiber', 'energy_kcal'];
  }

  // Healthy lifestyle / High-fibre
  if (goal === 'Healthy lifestyle' || focus === 'High-fibre foods') {
    return ['fiber', 'sugars', 'sodium', 'proteins', 'energy_kcal'];
  }

  // Taste-focused: show factual energy & sugar/fat transparency
  if (prio === 'Taste and enjoyment') {
    return ['energy_kcal', 'sugars', 'fat', 'proteins', 'sodium'];
  }

  // Balanced nutrition / General fitness default
  return ['proteins', 'fiber', 'sugars', 'energy_kcal', 'sodium'];
}

export function getTopTwoHighlights(
  nutrients: NutrientsPer100g | undefined | null,
  profile: NutritionProfilePayload | null
): NutrientHighlight[] {
  if (!nutrients) return [];

  const candidates = getCandidatePriorityOrder(profile);
  const selected: NutrientHighlight[] = [];

  for (const key of candidates) {
    if (selected.length >= 2) break;
    const raw = nutrients[key];
    if (raw === null || raw === undefined || Number.isNaN(Number(raw))) {
      continue;
    }
    const val = Number(raw);
    const meta = NUTRIENT_META[key];
    if (!meta) continue;

    const tone = meta.evaluateTone(val);
    const palette = getTonePalette(tone);

    selected.push({
      key,
      label: meta.label,
      icon: meta.icon,
      valueDisplay: meta.format(val),
      unit: meta.unit,
      basis: 'Per 100 g',
      tone,
      ...palette,
    });
  }

  return selected;
}

export function calculatePersonalizedMatchScore(
  nutrients: NutrientsPer100g | undefined | null,
  profile: NutritionProfilePayload | null
): PersonalizedMatchResult {
  const disclaimer =
    'Personalized match score based on your nutrition profile — not an official government rating.';

  if (!nutrients) {
    return {
      score: 5.0,
      maxScore: 10,
      label: 'Insufficient Data',
      color: '#6B7280',
      explanation: 'Nutritional breakdown is unavailable to compute a personalised match.',
      disclaimer,
    };
  }

  let score = 6.0;
  const reasons: string[] = [];

  const protein = nutrients.proteins ?? null;
  const sugar = nutrients.sugars ?? null;
  const addedSugar = nutrients.added_sugars ?? null;
  const kcal = nutrients.energy_kcal ?? null;
  const fiber = nutrients.fiber ?? null;
  const fat = nutrients.fat ?? null;
  const satFat = nutrients.saturated_fat ?? null;
  const carbs = nutrients.carbohydrates ?? null;
  const sodiumMg =
    nutrients.sodium !== null && nutrients.sodium !== undefined
      ? nutrients.sodium < 10
        ? nutrients.sodium * 1000
        : nutrients.sodium
      : null;

  const goal = profile?.primary_goal || 'Healthy lifestyle';
  const prio = profile?.food_priority || 'Balanced nutrition';
  const focus = profile?.nutritional_focus || 'No specific preference';
  const sugarImp = profile?.sugar_importance || 'Moderately important';

  // 1. Goal-specific weighting
  if (goal === 'Muscle building / Gym' || prio === 'High protein' || focus === 'Protein-rich foods') {
    if (protein !== null) {
      if (protein >= 20) {
        score += 2.6;
        reasons.push(`rich in protein (${protein}g/100g)`);
      } else if (protein >= 10) {
        score += 1.6;
        reasons.push(`good protein content (${protein}g/100g)`);
      } else if (protein >= 5) {
        score += 0.4;
      } else {
        score -= 1.8;
        reasons.push(`low protein (${protein}g/100g) for muscle goals`);
      }
    }
    // Avoid rewarding high-protein if overwhelmingly high sugar or calories
    if (kcal !== null && kcal > 500 && (protein ?? 0) < 15) {
      score -= 1.2;
      reasons.push('calorie-dense relative to protein');
    }
  } else if (goal === 'Weight management' || prio === 'Low calories') {
    if (kcal !== null) {
      if (kcal <= 120) {
        score += 2.0;
        reasons.push(`low calorie density (${Math.round(kcal)} kcal)`);
      } else if (kcal <= 250) {
        score += 0.8;
      } else if (kcal >= 450) {
        score -= 2.0;
        reasons.push(`calorie-dense (${Math.round(kcal)} kcal/100g)`);
      }
    }
    if (protein !== null && protein >= 8) {
      score += 1.0;
      reasons.push('protein supports satiety');
    }
    if (fiber !== null && fiber >= 4) {
      score += 1.0;
      reasons.push('good dietary fibre');
    }
  } else {
    // Balanced / Healthy lifestyle / General fitness
    if (protein !== null && protein >= 8) {
      score += 1.0;
      reasons.push('solid protein');
    }
    if (fiber !== null) {
      if (fiber >= 5) {
        score += 1.4;
        reasons.push(`high fibre (${fiber}g)`);
      } else if (fiber >= 2.5) {
        score += 0.6;
      }
    }
  }

  // 2. Sugar weighting (amplified for sugar-conscious profiles)
  const sugarMultiplier =
    goal === 'Sugar-conscious eating' || prio === 'Low sugar' || sugarImp === 'Very important'
      ? 1.6
      : sugarImp === 'Not a priority'
      ? 0.4
      : 1.0;

  if (sugar !== null) {
    if (sugar <= 2) {
      score += 1.0 * sugarMultiplier;
      if (sugarMultiplier >= 1.0) reasons.push(`very low sugar (${sugar}g)`);
    } else if (sugar >= 20) {
      score -= 2.2 * sugarMultiplier;
      reasons.push(`high total sugar (${sugar}g/100g)`);
    } else if (sugar >= 10) {
      score -= 1.1 * sugarMultiplier;
      reasons.push(`moderate-high sugar (${sugar}g)`);
    }
  }

  if (addedSugar !== null && addedSugar > 10) {
    score -= 0.8 * sugarMultiplier;
    reasons.push(`contains ${addedSugar}g added sugar`);
  }

  // 3. Nutritional focus adjustments
  if (focus === 'Low-fat foods' && fat !== null) {
    if (fat <= 3) {
      score += 1.2;
      reasons.push('low total fat');
    } else if (fat >= 20) {
      score -= 1.5;
      reasons.push(`high fat (${fat}g)`);
    }
  }

  if (focus === 'Low-carb foods' && carbs !== null) {
    if (carbs <= 15) {
      score += 1.2;
      reasons.push('low carbohydrate');
    } else if (carbs >= 55) {
      score -= 1.4;
      reasons.push(`high carbohydrate (${carbs}g)`);
    }
  }

  // 4. General health guardrails (saturated fat & sodium)
  if (satFat !== null && satFat >= 8) {
    score -= 0.8;
    reasons.push('high saturated fat');
  }
  if (sodiumMg !== null && sodiumMg >= 650) {
    score -= 0.8;
    reasons.push('high sodium');
  }

  const finalScore = Math.max(1.0, Math.min(10.0, Number(score.toFixed(1))));

  let label = 'Moderate Match';
  let color = '#D97706';
  if (finalScore >= 7.5) {
    label = 'Strong Match';
    color = '#16A34A';
  } else if (finalScore < 4.5) {
    label = 'Low Match';
    color = '#DC2626';
  }

  const explanation =
    reasons.length > 0
      ? `For your ${goal.toLowerCase()} goal: ${reasons.slice(0, 3).join(', ')}.`
      : `Evaluated against your ${goal.toLowerCase()} and ${prio.toLowerCase()} preferences.`;

  return {
    score: finalScore,
    maxScore: 10,
    label,
    color,
    explanation,
    disclaimer,
  };
}
