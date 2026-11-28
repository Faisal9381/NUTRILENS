"""
Google Gemini AI Integration Service
Responsible for generating plain-language, evidence-grounded nutritional summaries,
ingredient explanations, product comparisons, and Q&A using the official google-genai SDK.

CORE SAFETY & GROUNDING PRINCIPLES:
1. Grounded exclusively in verified product facts and deterministic backend scores.
2. Gemini NEVER calculates or overrides the official score (the score is calculated by scoring_engine.py).
3. Gemini NEVER invents missing nutrients or makes medical diagnoses / disease claims.
4. Explanations incorporate Indian nutritional reference standards (FSSAI regulations & ICMR-NIN dietary guidelines).
5. Additives (INS/E numbers) are explained objectively by culinary/preservative function rather than alarmist claims.
6. If GEMINI_API_KEY is not configured or fails, provides deterministic rule-based fallback insights.
"""

import json
import logging
from typing import Optional, Dict, Any, List
from app.core.config import settings
from app.schemas.ai import (
    ProductAIExplainRequest,
    ProductAIExplainResponse,
    ProductComparisonAIRequest,
    ProductComparisonAIResponse,
    AIChatRequest,
    AIChatResponse,
)

logger = logging.getLogger("nutrilens.ai_service")

# Lazy-loaded GenAI client instance
_genai_client = None


def get_genai_client():
    global _genai_client
    if _genai_client is None and settings.GEMINI_API_KEY:
        try:
            from google import genai
            _genai_client = genai.Client(api_key=settings.GEMINI_API_KEY)
            logger.info("Initialized Google GenAI client successfully.")
        except Exception as exc:
            logger.error(f"Failed to initialize Google GenAI Client: {exc}")
    return _genai_client


class GeminiAIService:
    @classmethod
    async def explain_product(cls, req: ProductAIExplainRequest) -> ProductAIExplainResponse:
        """
        Generates a plain-language explanation of verified product nutrition and ingredients.
        Grounded in FSSAI & ICMR-NIN Indian dietary context.
        """
        client = get_genai_client()

        # If API key is missing or client failed, use safe deterministic rule-based fallback
        if not client:
            logger.info("GEMINI_API_KEY not configured or client null. Returning deterministic fallback insights.")
            return cls._build_fallback_explanation(req)

        prompt = cls._build_explain_prompt(req)

        try:
            # Request JSON structured output from Gemini model
            response = client.models.generate_content(
                model=settings.GEMINI_MODEL,
                contents=prompt,
                config={
                    "response_mime_type": "application/json",
                    "response_schema": ProductAIExplainResponse,
                    "temperature": 0.2,  # Low temperature for factual consistency
                }
            )

            if response.parsed:
                parsed_res = response.parsed
                # Preserve the model used string
                if isinstance(parsed_res, ProductAIExplainResponse):
                    parsed_res.model_used = settings.GEMINI_MODEL
                    return parsed_res
                elif isinstance(parsed_res, dict):
                    return ProductAIExplainResponse(**parsed_res, model_used=settings.GEMINI_MODEL)
            elif response.text:
                parsed_json = json.loads(response.text)
                return ProductAIExplainResponse(**parsed_json, model_used=settings.GEMINI_MODEL)

            return cls._build_fallback_explanation(req)

        except Exception as exc:
            logger.error(f"Gemini API generation error: {exc}", exc_info=True)
            return cls._build_fallback_explanation(req)

    @classmethod
    async def compare_products(cls, req: ProductComparisonAIRequest) -> ProductComparisonAIResponse:
        """
        Compares two packaged food products strictly on verified per-100g metrics with Indian context.
        """
        client = get_genai_client()

        if not client:
            return cls._build_fallback_comparison(req)

        prompt = cls._build_comparison_prompt(req)

        try:
            response = client.models.generate_content(
                model=settings.GEMINI_MODEL,
                contents=prompt,
                config={
                    "response_mime_type": "application/json",
                    "response_schema": ProductComparisonAIResponse,
                    "temperature": 0.2,
                }
            )

            if response.parsed:
                parsed_res = response.parsed
                if isinstance(parsed_res, ProductComparisonAIResponse):
                    parsed_res.model_used = settings.GEMINI_MODEL
                    return parsed_res
                elif isinstance(parsed_res, dict):
                    return ProductComparisonAIResponse(**parsed_res, model_used=settings.GEMINI_MODEL)
            elif response.text:
                parsed_json = json.loads(response.text)
                return ProductComparisonAIResponse(**parsed_json, model_used=settings.GEMINI_MODEL)

            return cls._build_fallback_comparison(req)

        except Exception as exc:
            logger.error(f"Gemini comparison API error: {exc}", exc_info=True)
            return cls._build_fallback_comparison(req)

    @classmethod
    async def chat_answer(cls, req: AIChatRequest) -> AIChatResponse:
        """
        Provides grounded Q&A for a specific product context.
        """
        client = get_genai_client()

        if not client:
            return cls._build_fallback_chat(req)

        prompt = cls._build_chat_prompt(req)
        candidate_models = []
        for m in [settings.GEMINI_MODEL, "gemini-3.5-flash", "gemini-3.5-flash-lite", "gemini-2.5-flash-lite"]:
            if m and m not in candidate_models:
                candidate_models.append(m)

        for model_name in candidate_models:
            try:
                response = client.models.generate_content(
                    model=model_name,
                    contents=prompt,
                    config={
                        "temperature": 0.4,
                    }
                )
                text = response.text or ""
                if text.strip():
                    return AIChatResponse(
                        answer=text.strip(),
                        is_grounded=True,
                        model_used=model_name
                    )
            except Exception as exc:
                logger.warning(f"Gemini chat attempt failed on {model_name}: {exc}")

        return cls._build_fallback_chat(req)

    # ------------------------------------------------------------------
    # Prompt Builders
    # ------------------------------------------------------------------

    @staticmethod
    def _build_explain_prompt(req: ProductAIExplainRequest) -> str:
        nutrients_str = json.dumps(req.nutrients_per_100g, indent=2)
        return f"""
You are the expert nutritional intelligence AI for NutriLens, an Indian packaged food analysis platform.
Your objective is to explain verified product nutrition and ingredients to Indian consumers in simple, clear, empowering language.

CRITICAL SAFETY & GROUNDING RULES:
1. Base your analysis STRICTLY on the verified facts provided below. DO NOT invent missing nutrient numbers or assume unlisted ingredients.
2. Treat missing nutrient fields as "Not reported on packaging" rather than zero.
3. DO NOT recalculate, override, or criticize the Official Score ({req.score} / 5.0, Grade: {req.grade}).
4. DO NOT make medical diagnoses, prescribe treatments, or offer aggressive weight-loss advice.
5. DO NOT claim that NutriLens score or your summary is an official FSSAI regulatory rating.
6. Ingredient additives (INS numbers, preservatives, emulsifiers like INS 330, INS 415, palm oil, refined wheat flour/maida) must be explained objectively with their functional food industry purpose and balanced health awareness, rather than alarmist claims.
7. Frame insights considering Indian dietary patterns and reference guidelines (ICMR-NIN guidelines & FSSAI labeling norms).

PRODUCT FACTS:
- Name: {req.product_name}
- Brand: {req.brand or 'Unspecified'}
- Category: {req.categories or 'General packaged food'}
- Serving Size: {req.serving_size or 'Not specified'}
- Official Backend Score: {req.score if req.score is not None else 'Insufficient Data'} / 5.0 (Grade: {req.grade or 'N/A'})
- Verified Nutrients (Per 100g / 100ml):
{nutrients_str}
- Ingredients List: {req.ingredients_text or 'Ingredients list not provided'}
- Allergen Declarations: {req.allergens_text or 'None reported'}

OUTPUT FORMAT REQUIREMENT:
Return valid JSON adhering strictly to the schema with fields:
- summary: A 2-3 sentence overview suitable for an Indian consumer.
- key_strengths: List of 2-4 bullet points highlighting positive nutritional aspects (e.g., protein, fiber, low saturated fat).
- areas_of_concern: List of 1-3 bullet points noting elevated sugar, sodium, or saturated fat per 100g relative to ICMR-NIN thresholds.
- ingredient_insights: List of 2-4 bullet points explaining specific key ingredients, additives (INS/E numbers), emulsifiers, or palm oil/refined flour usage.
- consumer_takeaway: A practical, actionable 1-2 sentence recommendation for daily consumption context.
- is_grounded: true
- model_used: "{settings.GEMINI_MODEL}"
"""

    @staticmethod
    def _build_comparison_prompt(req: ProductComparisonAIRequest) -> str:
        a = req.product_a
        b = req.product_b
        return f"""
You are the nutritional comparison AI for NutriLens.
Compare Product A and Product B objectively on a normalized per-100g/ml basis for Indian consumers.

PRODUCT A:
- Name: {a.product_name} ({a.brand or 'Brand'})
- Score: {a.score} / 5.0 (Grade {a.grade})
- Nutrients: {json.dumps(a.nutrients_per_100g)}
- Ingredients: {a.ingredients_text or 'None reported'}

PRODUCT B:
- Name: {b.product_name} ({b.brand or 'Brand'})
- Score: {b.score} / 5.0 (Grade {b.grade})
- Nutrients: {json.dumps(b.nutrients_per_100g)}
- Ingredients: {b.ingredients_text or 'None reported'}

CRITICAL RULES:
1. Base comparisons strictly on the provided facts per 100g/ml.
2. Respect ICMR-NIN dietary guidelines (lower added sugar & sodium, higher fiber & protein).
3. Do not make medical claims.

Return JSON conforming strictly to ProductComparisonAIResponse schema.
"""

    @staticmethod
    def _build_chat_prompt(req: AIChatRequest) -> str:
        history_str = ""
        if req.history:
            history_str = "\n".join([f"{item.get('role', 'user')}: {item.get('text', '')}" for item in req.history])

        is_general = not req.product_name or req.product_name.strip().lower() in ("general product", "unknown", "")

        if is_general:
            return f"""
You are NutriLens AI, a friendly, conversational, GPT-style Indian nutrition and food-label assistant.
Respond naturally and interactively to the user's message, referencing ICMR-NIN / FSSAI guidelines where helpful.
If they greet you or ask a general question about protein, sugar, calories, food labels, or INS additives, give a clear, helpful, conversational reply and offer relevant follow-up help.
Do not make medical diagnoses. Keep responses concise (under 180 words) and easy to read.

RECENT CONVERSATION HISTORY:
{history_str or 'None'}

USER MESSAGE: {req.question}
"""

        return f"""
You are NutriLens AI, a friendly, conversational, GPT-style Indian nutrition and food-label assistant helping a consumer understand a specific packaged food product.
Respond naturally to the user's message using the verified product details below and ICMR-NIN / FSSAI dietary reference guidelines.

PRODUCT CONTEXT:
- Name: {req.product_name} ({req.brand or 'Brand unspecified'})
- Category: {req.categories or 'Packaged Food'}
- Score: {req.score if req.score is not None else 'N/A'} / 5.0 (Grade: {req.grade or 'N/A'})
- Verified Nutrients per 100g/ml: {json.dumps(req.nutrients_per_100g)}
- Ingredients: {req.ingredients_text or 'Not reported'}
- Allergens: {req.allergens_text or 'None reported'}

RECENT CONVERSATION HISTORY:
{history_str or 'None'}

USER MESSAGE: {req.question}

INSTRUCTIONS:
- Be conversational and directly answer what the user asked.
- Keep your answer under 180 words, using bullet points when comparing multiple nutrients.
- Do not make medical diagnoses or claims.
- If data is missing (e.g., added sugar not listed), state clearly that it is not reported on packaging.
"""

    # ------------------------------------------------------------------
    # Deterministic Rule-Based Fallbacks (Zero AI Failure / Offline)
    # ------------------------------------------------------------------

    @staticmethod
    def _build_fallback_explanation(req: ProductAIExplainRequest) -> ProductAIExplainResponse:
        n = req.nutrients_per_100g
        strengths = []
        concerns = []
        insights = []

        # Analyze sugars (ICMR-NIN benchmark: <= 5g low, >= 15g high per 100g)
        sugars = n.get("sugars")
        if sugars is not None:
            if sugars <= 5.0:
                strengths.append(f"Low sugar content ({sugars}g per 100g).")
            elif sugars >= 15.0:
                concerns.append(f"High sugar content ({sugars}g per 100g) relative to ICMR-NIN daily thresholds.")
            else:
                insights.append(f"Moderate sugar level ({sugars}g per 100g).")

        # Analyze saturated fat (ICMR-NIN benchmark: <= 1.5g low, >= 5.0g high)
        sat_fat = n.get("saturated_fat")
        if sat_fat is not None:
            if sat_fat <= 1.5:
                strengths.append("Low saturated fat content.")
            elif sat_fat >= 5.0:
                concerns.append(f"Contains elevated saturated fat ({sat_fat}g per 100g).")

        # Analyze fiber & protein
        fiber = n.get("fiber")
        if fiber is not None and fiber >= 3.0:
            strengths.append(f"Good source of dietary fiber ({fiber}g per 100g).")

        protein = n.get("proteins")
        if protein is not None and protein >= 5.0:
            strengths.append(f"Notable source of protein ({protein}g per 100g).")

        # Analyze sodium (ICMR-NIN benchmark: > 400mg or > 0.4g sodium per 100g is high)
        sodium = n.get("sodium")
        salt = n.get("salt")
        if sodium is not None and (sodium > 0.4 or sodium > 400):
            concerns.append("Elevated sodium level per 100g.")
        elif salt is not None and salt >= 1.5:
            concerns.append(f"High salt content ({salt}g per 100g).")

        # Ingredient checks
        ing_text = (req.ingredients_text or "").lower()
        if "palm" in ing_text:
            insights.append("Contains palm oil/palmolein, commonly used in packaged snacks for shelf life.")
        if "maida" in ing_text or "refined wheat" in ing_text:
            insights.append("Contains refined wheat flour (maida), which has lower fiber than whole grains.")
        if "ins" in ing_text or "e" in ing_text or "preservative" in ing_text or "flavor" in ing_text:
            insights.append("Contains standard FSSAI-permitted food additives/preservatives for stability and taste.")

        if not strengths:
            strengths.append("Standard packaged food composition.")
        if not concerns:
            concerns.append("No immediate high-risk nutrient thresholds breached based on reported figures.")
        if not insights:
            insights.append("Ingredients list has been recorded and verified.")

        summary = f"{req.product_name} has an official NutriLens rating of {req.score or 'N/A'}/5.0 (Grade {req.grade or 'N/A'})."
        takeaway = "Review serving sizes and compare with ICMR-NIN recommended daily intakes to balance your diet."

        return ProductAIExplainResponse(
            summary=summary,
            key_strengths=strengths,
            areas_of_concern=concerns,
            ingredient_insights=insights,
            consumer_takeaway=takeaway,
            is_grounded=True,
            model_used="deterministic-rules-engine (Gemini fallback)"
        )

    @staticmethod
    def _build_fallback_comparison(req: ProductComparisonAIRequest) -> ProductComparisonAIResponse:
        a = req.product_a
        b = req.product_b
        score_a = a.score or 0.0
        score_b = b.score or 0.0

        diffs = []
        sugar_a = a.nutrients_per_100g.get("sugars")
        sugar_b = b.nutrients_per_100g.get("sugars")
        if sugar_a is not None and sugar_b is not None:
            if sugar_a < sugar_b:
                diffs.append(f"{a.product_name} contains less sugar ({sugar_a}g vs {sugar_b}g per 100g).")
            elif sugar_b < sugar_a:
                diffs.append(f"{b.product_name} contains less sugar ({sugar_b}g vs {sugar_a}g per 100g).")

        adv_a = [f"Official NutriLens score: {score_a}/5.0"]
        adv_b = [f"Official NutriLens score: {score_b}/5.0"]

        if score_a > score_b:
            rec = f"{a.product_name} scores higher overall on normalized nutrient density."
        elif score_b > score_a:
            rec = f"{b.product_name} scores higher overall on normalized nutrient density."
        else:
            rec = "Both products share very similar aggregate nutritional ratings."

        return ProductComparisonAIResponse(
            overview=f"Comparing {a.product_name} and {b.product_name} per 100g.",
            product_a_advantages=adv_a,
            product_b_advantages=adv_b,
            key_differences=diffs if diffs else ["Balanced macro distribution."],
            recommendation=rec,
            model_used="deterministic-rules-engine (Gemini fallback)"
        )

    @staticmethod
    def _build_fallback_chat(req: AIChatRequest) -> AIChatResponse:
        q = (req.question or "").strip().lower()
        n = req.nutrients_per_100g or {}
        is_general = not req.product_name or req.product_name.strip().lower() in ("general product", "unknown", "")
        name = "this food" if is_general else req.product_name

        def _val(*keys: str) -> Optional[float]:
            for key in keys:
                v = n.get(key)
                if v is not None:
                    return float(v)
            return None

        energy = _val("energy_kcal")
        protein = _val("protein_g", "proteins")
        sugars = _val("sugars_g", "sugars")
        added_sugar = _val("added_sugar_g", "added_sugars")
        sodium_mg = _val("sodium_mg", "sodium")
        if sodium_mg is not None and 0 < sodium_mg < 10:
            sodium_mg = round(sodium_mg * 1000, 1)
        fiber = _val("fiber_g", "fiber")
        fat = _val("fat_g", "fat")
        sat_fat = _val("saturated_fat_g", "saturated_fat")

        # 1. Greetings / conversational openers
        if any(w == q or q.startswith(w + " ") or q.startswith(w + "!") for w in ("hi", "hello", "hey", "hii", "namaste", "yo", "hola")):
            if is_general:
                answer = (
                    "Hey there! I'm NutriLens AI — your nutrition & food-label assistant.\n\n"
                    "You can ask me about:\n"
                    "• Protein, sugar, calories, or sodium targets (ICMR-NIN)\n"
                    "• Ingredient & INS additive codes (like INS 322, INS 415)\n"
                    "• How to read a packaged food label or compare two products\n\n"
                    "What are you checking today?"
                )
            else:
                answer = (
                    f"Hi! Let's look at **{name}** together. "
                    f"Ask me about its sugar, protein, calories, ingredients, or whether it fits your daily diet!"
                )
        # 2. Sugar / diabetes / sweet
        elif any(k in q for k in ("sugar", "sweet", "diabet", "glycemic", "carb")):
            if is_general or sugars is None:
                answer = (
                    "Under ICMR-NIN guidelines, aim to keep **added sugar under 25g/day** (and ideally <5% of daily calories). "
                    "When checking packaged foods:\n"
                    "• **Low sugar:** ≤ 5g per 100g\n"
                    "• **High sugar:** ≥ 15g per 100g\n"
                    "Watch for hidden aliases on labels like *liquid glucose, invert syrup, maltodextrin, or dextrose*."
                )
            else:
                verdict = "low (≤5g)" if sugars <= 5 else ("moderate" if sugars < 15 else "high (≥15g)")
                added_note = f" Added sugar is **{added_sugar}g/100g**." if added_sugar is not None else " Added sugar is not separately reported on this label."
                answer = f"**{name}** has **{sugars}g total sugar per 100g/ml**, which is **{verdict}** by ICMR-NIN benchmarks.{added_note}"
        # 3. Protein / gym / muscle
        elif any(k in q for k in ("protein", "gym", "muscle", "workout", "whey")):
            if is_general or protein is None:
                answer = (
                    "For general health, ICMR-NIN recommends **~0.83g of protein per kg body weight/day** (and **1.2–1.6g/kg** if you're training or building muscle).\n\n"
                    "On packaged foods, **≥10g protein per 100g** is a solid high-protein benchmark — just pair it with moderate sugar and saturated fat."
                )
            else:
                tier = "high-protein (≥10g)" if protein >= 10 else ("moderate" if protein >= 5 else "low-protein")
                cal_note = f" ({energy} kcal/100g)" if energy is not None else ""
                answer = f"**{name}** provides **{protein}g protein per 100g/ml**{cal_note}, which is **{tier}** for your fitness goals."
        # 4. Calories / weight / fat
        elif any(k in q for k in ("calor", "kcal", "energy", "weight", "fat", "keto", "oil")):
            if is_general or (energy is None and fat is None):
                answer = (
                    "For weight management, check **calories per 100g** AND **serving size** — a 'low-calorie' snack can still add up quickly if the pack has 3–4 servings. "
                    "Also look for **saturated fat < 5g/100g** and **0g trans fat**."
                )
            else:
                parts = []
                if energy is not None:
                    parts.append(f"**{energy} kcal**")
                if fat is not None:
                    parts.append(f"**{fat}g total fat**")
                if sat_fat is not None:
                    parts.append(f"**{sat_fat}g saturated fat**")
                answer = f"Per 100g/ml, **{name}** has {', '.join(parts)}."
        # 5. Sodium / salt / bp
        elif any(k in q for k in ("sodium", "salt", "bp", "blood pressure", "hypertension")):
            if is_general or sodium_mg is None:
                answer = (
                    "ICMR-NIN recommends keeping daily sodium under **2,000 mg/day** (~5g salt). "
                    "In packaged foods, **≤120 mg/100g** is low sodium, whereas **≥600 mg/100g** is high."
                )
            else:
                level = "low" if sodium_mg <= 120 else ("moderate" if sodium_mg < 600 else "high")
                answer = f"**{name}** contains **{sodium_mg} mg sodium per 100g/ml** ({level} sodium relative to the 2,000 mg/day ICMR-NIN limit)."
        # 6. Ingredients / INS / additives / safe / palm oil / allergens
        elif any(k in q for k in ("ingred", "ins ", "additive", "preserv", "palm", "allergen", "safe", "healthy", "good", "bad", "daily", "kid")):
            if is_general:
                answer = (
                    "A quick rule for reading any Indian food label:\n"
                    "1. **First 3 ingredients** make up most of the product — avoid items where sugar, refined flour (maida), or palm oil is #1 or #2.\n"
                    "2. **INS codes** (e.g., INS 322 Soy Lecithin, INS 211 Sodium Benzoate) indicate emulsifiers or preservatives.\n"
                    "3. Check **allergens** in bold at the bottom.\n\n"
                    "Scan a product or tell me an INS code/ingredient to break it down!"
                )
            else:
                summary_bits = []
                if req.score is not None:
                    summary_bits.append(f"NutriLens Score: **{req.score}/5.0** ({req.grade or 'N/A'})")
                if sugars is not None:
                    summary_bits.append(f"Sugar: **{sugars}g/100g**")
                if protein is not None:
                    summary_bits.append(f"Protein: **{protein}g/100g**")
                if fiber is not None:
                    summary_bits.append(f"Fibre: **{fiber}g/100g**")
                ing_preview = (req.ingredients_text[:180] + "...") if req.ingredients_text and len(req.ingredients_text) > 180 else (req.ingredients_text or "Not listed")
                allergen_note = f"\n**Allergens:** {req.allergens_text}" if req.allergens_text else ""
                answer = (
                    f"Here's the breakdown for **{name}**:\n"
                    f"• {' | '.join(summary_bits) if summary_bits else 'Check per-100g nutrition values'}\n"
                    f"• **Ingredients:** {ing_preview}{allergen_note}"
                )
        # 7. Default conversational fallback
        else:
            if is_general:
                answer = (
                    f"Got it — you asked: *\"{req.question.strip()}\"*\n\n"
                    "I can give you exact, personalized answers if you **scan a product** first or ask me about specific nutrients (protein, sugar, calories, sodium, fibre) or INS additive codes!"
                )
            else:
                facts = []
                if energy is not None:
                    facts.append(f"{energy} kcal")
                if protein is not None:
                    facts.append(f"{protein}g protein")
                if sugars is not None:
                    facts.append(f"{sugars}g sugar")
                if sodium_mg is not None:
                    facts.append(f"{sodium_mg}mg sodium")
                fact_line = f" Key numbers per 100g: {', '.join(facts)}." if facts else ""
                answer = (
                    f"Looking at **{name}** (Rating: {req.score or 'N/A'}/5.0):{fact_line} "
                    f"Feel free to ask specifically about its sugar, protein, calories, ingredients, or daily suitability!"
                )

        return AIChatResponse(
            answer=answer,
            is_grounded=True,
            model_used="nutrilens-assistant"
        )

