import { API_BASE_URL, API_ENDPOINTS } from '../constants/api';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Product, ProductLookupResult } from '../types/product';
import { NutritionScoreResult, OCRParseResult } from '../types/nutrition';
import { ProductAIExplanation, ProductAIComparison } from '../types/ai';

export interface DatabaseHealthInfo {
  status: 'connected' | 'disconnected';
  host: string;
  database: string;
  error?: string;
}

export interface HealthCheckResponse {
  status: string;
  app_name: string;
  version: string;
  database: DatabaseHealthInfo;
  environment: string;
}

export interface ApiCallResult<T> {
  data: T | null;
  error: string | null;
  success: boolean;
}

/**
 * Check backend server availability and database connectivity.
 */
export async function checkBackendHealth(): Promise<ApiCallResult<HealthCheckResponse>> {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 4000);

    const response = await fetch(API_ENDPOINTS.HEALTH, {
      method: 'GET',
      headers: { 'Accept': 'application/json' },
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      return {
        data: null,
        error: `Backend responded with HTTP status ${response.status}`,
        success: false,
      };
    }

    const data: HealthCheckResponse = await response.json();
    return { data, error: null, success: true };
  } catch (err: any) {
    let errorMessage = 'Could not reach backend server.';
    if (err.name === 'AbortError') {
      errorMessage = 'Connection timed out. Ensure the backend is running.';
    } else if (err.message) {
      errorMessage = err.message;
    }
    return { data: null, error: errorMessage, success: false };
  }
}

const _barcodeCache = new Map<string, { product: Product; ts: number }>();
const BARCODE_CACHE_TTL_MS = 5 * 60 * 1000;
const BARCODE_CACHE_MAX = 50;

/**
 * Fetch product details by barcode via FastAPI backend (with 5-min in-memory cache).
 */
export async function fetchProductByBarcode(barcode: string): Promise<ProductLookupResult> {
  const cleanBarcode = barcode.trim();
  if (!cleanBarcode) {
    return {
      product: null,
      notFound: false,
      error: 'Please enter or scan a valid barcode.',
      success: false,
    };
  }

  const cachedEntry = _barcodeCache.get(cleanBarcode);
  if (cachedEntry && Date.now() - cachedEntry.ts < BARCODE_CACHE_TTL_MS) {
    return {
      product: cachedEntry.product,
      notFound: false,
      error: null,
      success: true,
    };
  }

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8000);

    const url = `${API_BASE_URL}/api/v1/products/barcode/${encodeURIComponent(cleanBarcode)}`;
    const response = await fetch(url, {
      method: 'GET',
      headers: { 'Accept': 'application/json' },
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (response.status === 404) {
      return {
        product: null,
        notFound: true,
        error: `Product with barcode "${cleanBarcode}" was not found in Open Food Facts.`,
        success: false,
      };
    }

    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      return {
        product: null,
        notFound: false,
        error: errData.detail || `Server returned error (${response.status})`,
        success: false,
      };
    }

    const product: Product = await response.json();
    if (_barcodeCache.size >= BARCODE_CACHE_MAX) {
      const oldestKey = _barcodeCache.keys().next().value;
      if (oldestKey !== undefined) _barcodeCache.delete(oldestKey);
    }
    _barcodeCache.set(cleanBarcode, { product, ts: Date.now() });
    return {
      product,
      notFound: false,
      error: null,
      success: true,
    };
  } catch (err: any) {
    let errorMessage = 'Failed to connect to NutriLens backend.';
    if (err.name === 'AbortError') {
      errorMessage = 'Lookup timed out. Please check your network connection.';
    } else if (err.message) {
      errorMessage = err.message;
    }
    return {
      product: null,
      notFound: false,
      error: errorMessage,
      success: false,
    };
  }
}

/**
 * Request deterministic nutrition rating (0.0 to 5.0) from backend engine.
 */
export async function calculateNutritionScore(
  nutrients: Record<string, number | null | undefined>,
  isBeverage: boolean = false
): Promise<ApiCallResult<NutritionScoreResult>> {
  try {
    const response = await fetch(API_ENDPOINTS.NUTRITION_SCORE, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      body: JSON.stringify({
        nutrients_per_100g: nutrients,
        is_beverage: isBeverage,
      }),
    });

    if (!response.ok) {
      return {
        data: null,
        error: `Scoring failed with HTTP status ${response.status}`,
        success: false,
      };
    }

    const result: NutritionScoreResult = await response.json();
    return { data: result, error: null, success: true };
  } catch (err: any) {
    return {
      data: null,
      error: err.message || 'Failed to calculate nutritional score.',
      success: false,
    };
  }
}

/**
 * Parse raw nutrition facts text or transcribed values.
 */
export async function parseNutritionText(text: string): Promise<ApiCallResult<OCRParseResult>> {
  try {
    const response = await fetch(API_ENDPOINTS.PARSE_TEXT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      body: JSON.stringify({ text }),
    });

    if (!response.ok) {
      return {
        data: null,
        error: `OCR parsing failed (${response.status})`,
        success: false,
      };
    }

    const result: OCRParseResult = await response.json();
    return { data: result, error: null, success: true };
  } catch (err: any) {
    return {
      data: null,
      error: err.message || 'Failed to parse nutrition label text.',
      success: false,
    };
  }
}

/**
 * Request Gemini AI explanation for verified product information.
 * Always passes verified numbers and official score to the backend.
 */
export async function fetchAIExplanation(
  product: Product,
  score?: number | null,
  grade?: string | null
): Promise<ApiCallResult<ProductAIExplanation>> {
  try {
    const response = await fetch(API_ENDPOINTS.AI_EXPLAIN, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      body: JSON.stringify({
        product_name: product.product_name,
        brand: product.brand,
        categories: product.categories,
        serving_size: product.serving_size,
        ingredients_text: product.ingredients_text,
        allergens_text: product.allergens_text,
        nutrients_per_100g: product.nutrients_per_100g,
        score: score,
        grade: grade,
      }),
    });

    if (!response.ok) {
      return {
        data: null,
        error: `AI explanation failed (${response.status})`,
        success: false,
      };
    }

    const result: ProductAIExplanation = await response.json();
    return { data: result, error: null, success: true };
  } catch (err: any) {
    return {
      data: null,
      error: err.message || 'Failed to reach AI explanation service.',
      success: false,
    };
  }
}

/**
 * Ask a grounded question about a specific product.
 */
export async function fetchAIChat(
  product: Product,
  question: string,
  score?: number | null,
  grade?: string | null,
  history?: { role: string; text: string }[]
): Promise<ApiCallResult<{ answer: string; is_grounded: boolean; model_used: string }>> {
  try {
    const response = await fetch(API_ENDPOINTS.AI_CHAT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      body: JSON.stringify({
        product_name: product.product_name,
        brand: product.brand,
        categories: product.categories,
        ingredients_text: product.ingredients_text,
        allergens_text: product.allergens_text,
        nutrients_per_100g: product.nutrients_per_100g,
        score: score,
        grade: grade,
        question: question,
        history: history || [],
      }),
    });

    if (!response.ok) {
      return {
        data: null,
        error: `AI Chat request failed (${response.status})`,
        success: false,
      };
    }

    const result = await response.json();
    return { data: result, error: null, success: true };
  } catch (err: any) {
    return {
      data: null,
      error: err.message || 'Failed to reach AI Chat service.',
      success: false,
    };
  }
}

/**
 * Request side-by-side AI comparison for two products per 100g/ml.
 */
export async function fetchAIComparison(
  productA: Product,
  scoreA: number | null,
  gradeA: string | null,
  productB: Product,
  scoreB: number | null,
  gradeB: string | null
): Promise<ApiCallResult<ProductAIComparison>> {
  try {
    const response = await fetch(API_ENDPOINTS.AI_COMPARE, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      body: JSON.stringify({
        product_a: {
          product_name: productA.product_name,
          brand: productA.brand,
          categories: productA.categories,
          serving_size: productA.serving_size,
          ingredients_text: productA.ingredients_text,
          allergens_text: productA.allergens_text,
          nutrients_per_100g: productA.nutrients_per_100g,
          score: scoreA,
          grade: gradeA,
        },
        product_b: {
          product_name: productB.product_name,
          brand: productB.brand,
          categories: productB.categories,
          serving_size: productB.serving_size,
          ingredients_text: productB.ingredients_text,
          allergens_text: productB.allergens_text,
          nutrients_per_100g: productB.nutrients_per_100g,
          score: scoreB,
          grade: gradeB,
        },
      }),
    });

    if (!response.ok) {
      return {
        data: null,
        error: `AI comparison failed (${response.status})`,
        success: false,
      };
    }

    const result: ProductAIComparison = await response.json();
    return { data: result, error: null, success: true };
  } catch (err: any) {
    return {
      data: null,
      error: err.message || 'Failed to reach AI comparison service.',
      success: false,
    };
  }
}

/**
 * Register a new user account.
 */
export async function registerUser(
  payload: any
): Promise<ApiCallResult<{ access_token: string; token_type: string }>> {
  try {
    const response = await fetch(API_ENDPOINTS.AUTH_REGISTER, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      return {
        data: null,
        error: errData.detail || `Registration failed (${response.status})`,
        success: false,
      };
    }

    const result = await response.json();
    return { data: result, error: null, success: true };
  } catch (err: any) {
    return {
      data: null,
      error: err.message || 'Failed to reach authentication server.',
      success: false,
    };
  }
}

/**
 * Login user with email and password.
 */
export async function loginUser(
  payload: any
): Promise<ApiCallResult<{ access_token: string; token_type: string }>> {
  try {
    const response = await fetch(API_ENDPOINTS.AUTH_LOGIN, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      return {
        data: null,
        error: errData.detail || `Login failed (${response.status})`,
        success: false,
      };
    }

    const result = await response.json();
    return { data: result, error: null, success: true };
  } catch (err: any) {
    return {
      data: null,
      error: err.message || 'Failed to reach authentication server.',
      success: false,
    };
  }
}

/**
 * Login or register user with Google OAuth payload.
 */
export async function loginGoogleUser(
  payload: { email: string; name?: string; google_id?: string; id_token?: string }
): Promise<ApiCallResult<{ access_token: string; token_type: string }>> {
  try {
    const response = await fetch(API_ENDPOINTS.AUTH_GOOGLE, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      return {
        data: null,
        error: errData.detail || `Google login failed (${response.status})`,
        success: false,
      };
    }

    const result = await response.json();
    return { data: result, error: null, success: true };
  } catch (err: any) {
    return {
      data: null,
      error: err.message || 'Failed to reach authentication server for Google Sign In.',
      success: false,
    };
  }
}

/**
 * Fetch authenticated user profile.
 */
export async function fetchUserProfile(token: string): Promise<ApiCallResult<any>> {
  try {
    const response = await fetch(API_ENDPOINTS.AUTH_ME, {
      method: 'GET',
      headers: {
        'Accept': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
    });

    if (!response.ok) {
      return {
        data: null,
        error: `Failed to fetch profile (${response.status})`,
        success: false,
      };
    }

    const result = await response.json();
    return { data: result, error: null, success: true };
  } catch (err: any) {
    return {
      data: null,
      error: err.message || 'Failed to fetch user profile.',
      success: false,
    };
  }
}

/**
 * Update authenticated user profile.
 */
export async function updateUserProfile(payload: any, token: string): Promise<ApiCallResult<any>> {
  try {
    const response = await fetch(API_ENDPOINTS.AUTH_ME, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      return {
        data: null,
        error: errData.detail || `Failed to update profile (${response.status})`,
        success: false,
      };
    }

    const result = await response.json();
    return { data: result, error: null, success: true };
  } catch (err: any) {
    return {
      data: null,
      error: err.message || 'Failed to update profile.',
      success: false,
    };
  }
}

/**
 * Search verified products in local SQL database & USDA FoodData Central.
 */
export async function searchProducts(
  query?: string,
  category?: string
): Promise<ApiCallResult<Product[]>> {
  try {
    const params = new URLSearchParams();
    if (query && query.trim()) params.append('q', query.trim());
    if (category && category.trim()) params.append('category', category.trim());
    const qs = params.toString();
    const url = qs ? `${API_ENDPOINTS.PRODUCTS_SEARCH}?${qs}` : API_ENDPOINTS.PRODUCTS_SEARCH;

    const response = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) {
      return { data: null, error: `Search failed (${response.status})`, success: false };
    }
    const data = await response.json();
    return { data, error: null, success: true };
  } catch (err: any) {
    return { data: null, error: err.message || 'Network error during search.', success: false };
  }
}

/**
 * Save a scanned product to user's SQL scan history.
 */
export async function saveScanHistory(
  payload: {
    barcode: string;
    product_name?: string;
    brand?: string;
    image_url?: string;
    nutrition_score?: number;
    nutrition_grade?: string;
    scan_source?: string;
  },
  token: string
): Promise<ApiCallResult<any>> {
  try {
    const response = await fetch(API_ENDPOINTS.HISTORY, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });
    if (!response.ok) {
      return { data: null, error: `Failed to save history (${response.status})`, success: false };
    }
    const data = await response.json();
    return { data, error: null, success: true };
  } catch (err: any) {
    return { data: null, error: err.message || 'Failed to save scan history.', success: false };
  }
}

/**
 * Fetch user's scan history from SQL database.
 */
export async function fetchScanHistory(token: string): Promise<ApiCallResult<any[]>> {
  try {
    const response = await fetch(API_ENDPOINTS.HISTORY, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
    });
    if (!response.ok) {
      return { data: [], error: `Failed to load history (${response.status})`, success: false };
    }
    const data = await response.json();
    return { data: Array.isArray(data) ? data : [], error: null, success: true };
  } catch (err: any) {
    return { data: [], error: err.message || 'Failed to load scan history.', success: false };
  }
}

export interface NutritionProfilePayload {
  primary_goal: string;
  food_priority: string;
  nutritional_focus: string;
  sugar_importance: string;
  activity_level: string;
}

/**
 * Check whether the authenticated user has completed the nutrition onboarding survey.
 */
export async function checkOnboardingStatus(
  token: string
): Promise<ApiCallResult<{ onboarding_completed: boolean; profile: any | null }>> {
  try {
    const response = await fetch(API_ENDPOINTS.NUTRITION_PROFILE_STATUS, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
    });
    if (!response.ok) {
      return { data: null, error: `Status check failed (${response.status})`, success: false };
    }
    const data = await response.json();
    return { data, error: null, success: true };
  } catch (err: any) {
    return { data: null, error: err.message || 'Network error.', success: false };
  }
}

/**
 * Retrieve authenticated user's nutrition profile.
 */
export async function fetchNutritionProfile(token: string): Promise<ApiCallResult<any>> {
  try {
    const response = await fetch(API_ENDPOINTS.NUTRITION_PROFILE, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
    });
    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      return {
        data: null,
        error: errData.detail || `Profile not found (${response.status})`,
        success: false,
      };
    }
    const data = await response.json();
    return { data, error: null, success: true };
  } catch (err: any) {
    return { data: null, error: err.message || 'Network error.', success: false };
  }
}

/**
 * Create a new nutrition profile for the authenticated user.
 */
export async function createNutritionProfile(
  payload: NutritionProfilePayload,
  token: string
): Promise<ApiCallResult<any>> {
  try {
    const response = await fetch(API_ENDPOINTS.NUTRITION_PROFILE, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });
    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      return {
        data: null,
        error: errData.detail || `Failed to save profile (${response.status})`,
        success: false,
      };
    }
    const data = await response.json();
    return { data, error: null, success: true };
  } catch (err: any) {
    return { data: null, error: err.message || 'Network error.', success: false };
  }
}

/**
 * Update the authenticated user's existing nutrition profile.
 */
export async function updateNutritionProfile(
  payload: Partial<NutritionProfilePayload>,
  token: string
): Promise<ApiCallResult<any>> {
  try {
    const response = await fetch(API_ENDPOINTS.NUTRITION_PROFILE, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });
    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      return {
        data: null,
        error: errData.detail || `Failed to update profile (${response.status})`,
        success: false,
      };
    }
    const data = await response.json();
    return { data, error: null, success: true };
  } catch (err: any) {
    return { data: null, error: err.message || 'Network error.', success: false };
  }
}

/**
 * Determine whether an authenticated user has already completed first-time
 * nutrition survey & profile setup.
 */
export async function hasCompletedOnboarding(
  email?: string,
  token?: string | null,
  profileData?: any
): Promise<boolean> {
  if (token?.startsWith('demo_token_')) return true;

  if ((profileData?.nutritional_preferences as any)?.onboarding_completed === true) {
    return true;
  }

  if (email) {
    try {
      const localFlag = await AsyncStorage.getItem(
        `@nutrilens_onboarding_done_${email.toLowerCase()}`
      );
      if (localFlag === 'true') return true;
    } catch {
      // ignore storage errors
    }
  }

  if (token) {
    const statusRes = await checkOnboardingStatus(token);
    if (statusRes.success && statusRes.data?.onboarding_completed) {
      if (email) {
        AsyncStorage.setItem(
          `@nutrilens_onboarding_done_${email.toLowerCase()}`,
          'true'
        ).catch(() => {});
      }
      return true;
    }
  }

  return false;
}

/**
 * Upload a nutrition label photo from gallery/camera to OCR endpoint.
 */
export async function uploadLabelImage(
  imageUri: string,
  mimeType: string = 'image/jpeg'
): Promise<ApiCallResult<OCRParseResult>> {
  try {
    const formData = new FormData();
    const filename = imageUri.split('/').pop() || 'label.jpg';
    formData.append('file', {
      uri: imageUri,
      name: filename,
      type: mimeType,
    } as any);

    const response = await fetch(API_ENDPOINTS.OCR_IMAGE, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
      },
      body: formData,
    });

    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      return {
        data: null,
        error: errData.detail || `OCR failed (${response.status})`,
        success: false,
      };
    }

    const data: OCRParseResult = await response.json();
    return { data, error: null, success: true };
  } catch (err: any) {
    return {
      data: null,
      error: err.message || 'Could not upload image for OCR.',
      success: false,
    };
  }
}


