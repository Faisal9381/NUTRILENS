# NutriLens — Development Setup

This guide is for developers and contributors who want to run the FastAPI backend or build the Android application from source. End users looking to install the app should download the ready-to-use APK from [GitHub Releases](https://github.com/Faisal9381/NUTRILENS/releases/latest).

---

## Prerequisites

- **Node.js** `20+`
- **Python** `3.11+`
- **PostgreSQL** (Neon cloud database or local PostgreSQL)
- **Android SDK & JDK 21** (for local Android Gradle builds)

---

## 1. Backend Setup (`/backend`)

```bash
cd backend
python -m venv venv
```

Activate the virtual environment:

- **Windows (PowerShell):**
  ```powershell
  .\venv\Scripts\Activate.ps1
  ```
- **macOS / Linux:**
  ```bash
  source venv/bin/activate
  ```

Install dependencies and create `.env`:

```bash
pip install -r requirements.txt
cp .env.example .env
```

Run schema migration and (optionally) import the PackSense India dataset into PostgreSQL:

```bash
python scripts/migrate_products_schema.py
python scripts/import_packsense_india.py --batch-size 500
```

Start the FastAPI development server:

```bash
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

Run backend tests:

```bash
pytest
```

---

## 2. Mobile App Setup (`/mobile`)

```bash
cd mobile
npm install
cp .env.example .env
```

Type-check TypeScript:

```bash
npx tsc --noEmit
```

Start the Metro / Expo bundler for development:

```bash
npx expo start
```

### Build the Release Android APK (Gradle)

```powershell
cd mobile\android
.\gradlew assembleRelease --no-daemon
```

Install onto a connected Android device via ADB:

```bash
adb install -r mobile/android/app/build/outputs/apk/release/app-release.apk
```

---

## 3. Environment Variables

### Backend (`backend/.env`)

| Variable | Description | Example / Default |
| :--- | :--- | :--- |
| `PROJECT_NAME` | API display name | `"NutriLens API"` |
| `API_V1_PREFIX` | REST API route prefix | `"/api/v1"` |
| `ALLOWED_ORIGINS` | Comma-separated CORS origins | `"*"` |
| `DATABASE_URL` | Neon PostgreSQL (or local SQLite) URL | `postgresql+psycopg2://user:pass@host/db?sslmode=require` |
| `GEMINI_API_KEY` | Google Gemini API key (backend-only) | `your_gemini_api_key_here` |
| `GEMINI_MODEL` | Primary Gemini model | `gemini-3.5-flash` |
| `GOOGLE_CLIENT_ID` | Google OAuth Web Client ID for token verification | `your_google_client_id` |
| `USDA_API_KEY` | USDA FoodData Central API key | `DEMO_KEY` |

### Mobile (`mobile/.env`)

| Variable | Description | Example |
| :--- | :--- | :--- |
| `EXPO_PUBLIC_API_URL` | FastAPI backend base URL (Vercel or LAN IP) | `https://nutrilens-snowy.vercel.app` |
| `EXPO_PUBLIC_GOOGLE_CLIENT_ID` | Google OAuth Web Client ID | `your_web_client_id` |
| `EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID` | Google OAuth Android Client ID | `your_android_client_id` |

---

## 4. API Reference

When running locally, interactive API docs are available at:
- **Swagger UI:** `http://localhost:8000/docs`
- **ReDoc:** `http://localhost:8000/redoc`

| Group | Method & Endpoint | Purpose |
| :--- | :--- | :--- |
| **Health** | `GET /health`, `GET /api/v1/health` | API & PostgreSQL connectivity status |
| **Auth** | `POST /api/v1/auth/register`, `POST /api/v1/auth/login`, `POST /api/v1/auth/google` | Account registration, login, and Google OAuth |
| **User Profile** | `GET /api/v1/auth/me`, `PUT /api/v1/auth/me` | Retrieve and update user profile & RDA details |
| **Nutrition Profile** | `POST /api/v1/nutrition-profile`, `GET /api/v1/nutrition-profile`, `PUT /api/v1/nutrition-profile`, `GET /api/v1/nutrition-profile/status` | Onboarding survey CRUD & completion status |
| **Products** | `GET /api/v1/products/search`, `GET /api/v1/products/barcode/{barcode}` | Search catalogue & local-first barcode lookup |
| **Nutrition & OCR** | `POST /api/v1/nutrition/score`, `POST /api/v1/nutrition/parse-text`, `POST /api/v1/nutrition/ocr-image` | Deterministic scoring & label OCR parsing |
| **AI Intelligence** | `POST /api/v1/ai/explain`, `POST /api/v1/ai/chat`, `POST /api/v1/ai/compare` | Gemini explanations, multi-turn chat & comparisons |
| **Scan History** | `POST /api/v1/history`, `GET /api/v1/history` | Save and retrieve user scan history |
