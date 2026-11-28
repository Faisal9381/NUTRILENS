import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Keyboard,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Colors, Spacing } from '../src/constants/theme';
import { Product } from '../src/types/product';
import { fetchAIChat } from '../src/services/apiClient';
import { NutriAIIcon, SparkleIcon } from '../src/components/NutriIcons';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  modelUsed?: string;
  isGrounded?: boolean;
}

const SUGGESTED_QUESTIONS = [
  'Is this suitable for daily consumption?',
  'What are the key ingredients to watch out for?',
  'Is the sugar level high for an Indian diet?',
  'Are the food additives/INS numbers safe?',
];

const INS_LOOKUP: Record<string, string> = {
  '322': 'INS 322 (Lecithin / Soy Lecithin) — common natural emulsifier, generally safe unless you have a soy allergy.',
  '415': 'INS 415 (Xanthan Gum) — plant-derived thickener/stabilizer, generally well-tolerated.',
  '211': 'INS 211 (Sodium Benzoate) — synthetic preservative common in drinks/sauces; limit frequent intake.',
  '330': 'INS 330 (Citric Acid) — natural acidity regulator, generally safe.',
  '500': 'INS 500 (Sodium Bicarbonate / Baking Soda) — leavening agent, safe in normal food amounts.',
  '471': 'INS 471 (Mono- and Diglycerides of Fatty Acids) — emulsifier, may be plant or animal derived.',
  '621': 'INS 621 (MSG / Monosodium Glutamate) — flavour enhancer; safe for most people in moderation.',
  '955': 'INS 955 (Sucralose) — zero-calorie artificial sweetener; fine occasionally, watch gut sensitivity.',
  '950': 'INS 950 (Acesulfame Potassium) — artificial sweetener often paired with sucralose.',
};

function buildInteractiveReply(question: string, product: Product | null): string {
  const q = question.trim().toLowerCase();
  const n = product?.nutrients_per_100g || {};
  const isGeneral = !product || !product.product_name || product.product_name === 'General Product';
  const name = isGeneral ? 'this product' : product.product_name;

  const num = (...keys: string[]): number | null => {
    for (const k of keys) {
      const v = n[k];
      if (v !== null && v !== undefined && !Number.isNaN(Number(v))) return Number(v);
    }
    return null;
  };

  const kcal = num('energy_kcal');
  const protein = num('proteins', 'protein_g');
  const sugar = num('sugars', 'sugars_g');
  const addedSugar = num('added_sugars', 'added_sugar_g');
  const fiber = num('fiber', 'fiber_g');
  const fat = num('fat', 'fat_g');
  const satFat = num('saturated_fat', 'saturated_fat_g');
  const rawSodium = num('sodium', 'sodium_mg');
  const sodiumMg = rawSodium !== null ? (rawSodium > 0 && rawSodium < 10 ? Math.round(rawSodium * 1000) : Math.round(rawSodium)) : null;

  // 1. Greetings
  if (/^(hi|hello|hey|hii+|namaste|yo|hola|good\s*(morning|afternoon|evening))\b/.test(q)) {
    if (isGeneral) {
      return (
        "Hey! I'm NutriLens AI — your personal nutrition & food-label assistant.\n\n" +
        "Ask me anything! For example:\n" +
        "• \"How much protein do I need daily?\"\n" +
        "• \"Is INS 322 or palm oil safe?\"\n" +
        "• \"What counts as high sugar on Indian labels?\"\n\n" +
        "Or scan any product first and I'll break it down for you!"
      );
    }
    return `Hi! I'm looking at **${name}** with you. Ask me about its sugar, protein, calories, ingredients, or whether it fits your daily routine!`;
  }

  // 2. Identity / Help / Thanks
  if (/(who are you|what can you do|help|capabilities)/.test(q)) {
    return (
      "I'm **NutriLens AI**, built around ICMR-NIN & FSSAI nutrition guidelines.\n\n" +
      "I can help you:\n" +
      "1. Decode nutrition labels & hidden sugars\n" +
      "2. Explain INS additive codes & ingredients\n" +
      "3. Check if a scanned product fits your protein, weight, or low-sugar goals."
    );
  }
  if (/^(thanks|thank you|thx|cool|great|awesome|ok|okay)\b/.test(q)) {
    return "You're welcome! Let me know if you want to check another nutrient, ingredient, or compare two products.";
  }

  // 3. Specific INS code lookup
  const insMatch = q.match(/\bins\s*[-]?\s*(\d{3})\b/);
  if (insMatch && INS_LOOKUP[insMatch[1]]) {
    return INS_LOOKUP[insMatch[1]];
  }

  // 4. Sugar / Diabetes / Sweet
  if (/(sugar|sweet|diabet|glycemic|glucose|jaggery|carb)/.test(q)) {
    if (isGeneral || sugar === null) {
      return (
        "Under **ICMR-NIN** guidelines, try to keep **added sugar under 25g/day** (<5% of total calories).\n\n" +
        "On packaged food labels (per 100g):\n" +
        "• **Low sugar:** ≤ 5g\n" +
        "• **High sugar:** ≥ 15g\n\n" +
        "Watch out for aliases like *liquid glucose, invert syrup, maltodextrin, or dextrose* in the first 3 ingredients."
      );
    }
    const level = sugar <= 5 ? 'low (≤5g)' : sugar < 15 ? 'moderate' : 'high (≥15g)';
    const addedTxt = addedSugar !== null ? ` Added sugar is **${addedSugar}g/100g**.` : ' Added sugar is not separately listed on this label.';
    return `**${name}** has **${sugar}g total sugar per 100g/ml**, which is **${level}** by ICMR-NIN benchmarks.${addedTxt}`;
  }

  // 5. Protein / Gym / Muscle
  if (/(protein|gym|muscle|workout|whey|amino)/.test(q)) {
    if (isGeneral || protein === null) {
      return (
        "For general health, **ICMR-NIN** recommends **~0.83g protein per kg body weight/day** (and **1.2–1.6g/kg** if you're lifting or building muscle).\n\n" +
        "On packaged foods, **≥10g protein per 100g** is a strong high-protein pick — just check that sugar and saturated fat stay reasonable."
      );
    }
    const tier = protein >= 10 ? 'high-protein (≥10g)' : protein >= 5 ? 'moderate protein' : 'low in protein';
    const calNote = kcal !== null ? ` (${kcal} kcal/100g)` : '';
    return `**${name}** gives **${protein}g protein per 100g/ml**${calNote} — that's **${tier}**.`;
  }

  // 6. Calories / Fat / Weight
  if (/(calor|kcal|energy|weight|fat|keto|oil|palm)/.test(q)) {
    if (q.includes('palm')) {
      return (
        "**Palm oil** is high in saturated fat (~50%). Occasional intake in small amounts is fine for most people, " +
        "but if it's among the **top 3 ingredients**, frequent daily eating isn't ideal for heart health."
      );
    }
    if (isGeneral || (kcal === null && fat === null)) {
      return (
        "For weight management, always check **calories per 100g** AND **serving size** — a '90 kcal' snack can mean 300+ kcal if the pack has multiple servings.\n" +
        "Aim for **saturated fat < 5g/100g** and **0g trans fat**."
      );
    }
    const bits: string[] = [];
    if (kcal !== null) bits.push(`**${kcal} kcal**`);
    if (fat !== null) bits.push(`**${fat}g total fat**`);
    if (satFat !== null) bits.push(`**${satFat}g saturated fat**`);
    return `Per 100g/ml, **${name}** contains ${bits.join(', ')}.`;
  }

  // 7. Sodium / Salt
  if (/(sodium|salt|bp|blood pressure|hypertension)/.test(q)) {
    if (isGeneral || sodiumMg === null) {
      return (
        "**ICMR-NIN** recommends under **2,000 mg sodium/day** (~5g salt).\n" +
        "On labels: **≤120 mg/100g** is low sodium, while **≥600 mg/100g** is high."
      );
    }
    const level = sodiumMg <= 120 ? 'low' : sodiumMg < 600 ? 'moderate' : 'high';
    return `**${name}** has **${sodiumMg} mg sodium per 100g/ml** (${level} sodium compared to the 2,000 mg/day limit).`;
  }

  // 8. Fibre / Digestion
  if (/(fibre|fiber|digest|gut|constipat)/.test(q)) {
    if (isGeneral || fiber === null) {
      return "**ICMR-NIN** recommends **25–40g dietary fibre/day**. On packaged foods, **≥6g fibre per 100g** is a great high-fibre choice!";
    }
    return `**${name}** provides **${fiber}g dietary fibre per 100g/ml** (${fiber >= 6 ? 'high-fibre' : fiber >= 3 ? 'good source' : 'low-fibre'}).`;
  }

  // 9. Ingredients / Daily suitability / Additives
  if (/(ingred|additive|ins|preserv|allergen|safe|healthy|daily|kid|good|bad)/.test(q)) {
    if (isGeneral) {
      return (
        "Here's a quick 3-step label check:\n" +
        "1. **First 3 ingredients** make up most of the food — avoid sugar, maida, or palm oil in the top 3.\n" +
        "2. **INS codes** (like INS 211 or INS 322) are preservatives/emulsifiers — ask me any specific 3-digit INS code!\n" +
        "3. **Per 100g vs Serving:** always compare products per 100g."
      );
    }
    const stats: string[] = [];
    if (kcal !== null) stats.push(`${kcal} kcal`);
    if (protein !== null) stats.push(`${protein}g protein`);
    if (sugar !== null) stats.push(`${sugar}g sugar`);
    if (sodiumMg !== null) stats.push(`${sodiumMg}mg sodium`);
    return (
      `Here's what stands out for **${name}**:\n` +
      (stats.length ? `• **Per 100g/ml:** ${stats.join(' | ')}\n` : '') +
      `• **Ingredients:** ${product?.ingredients_text || 'Not listed on this record'}\n` +
      (product?.allergens_text ? `• **Allergens:** ${product.allergens_text}` : '')
    );
  }

  // 10. Conversational fallback
  if (isGeneral) {
    return (
      `I heard you ask: *"${question.trim()}"*\n\n` +
      "I can answer questions on **protein, sugar, calories, sodium, fibre, palm oil, or any INS additive code (e.g. INS 322)** — or scan a product and ask me about it directly!"
    );
  }
  return `For **${name}**, ask me specifically about its **sugar, protein, calories, sodium, ingredients, or daily suitability** and I'll break down the numbers for you!`;
}

export default function AIChatScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ productJson?: string }>();
  const [product, setProduct] = useState<Product | null>(null);
  const [question, setQuestion] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const scrollViewRef = useRef<any>(null);

  useEffect(() => {
    const sub = Keyboard.addListener('keyboardDidShow', () => {
      setTimeout(() => scrollViewRef.current?.scrollToEnd?.({ animated: true }), 100);
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (params.productJson) {
      try {
        const parsed: Product = JSON.parse(params.productJson);
        setProduct(parsed);
        setMessages([
          {
            id: 'welcome',
            role: 'assistant',
            text: `Hello! I am your NutriLens AI assistant. Ask me anything about ${parsed.product_name} (${parsed.brand || 'Brand unspecified'}). I will answer strictly based on verified nutrition facts and ICMR-NIN / FSSAI guidelines.`,
            isGrounded: true,
          },
        ]);
      } catch (e) {
        setMessages([
          {
            id: 'welcome',
            role: 'assistant',
            text: 'Hello! Ask me any nutritional question about packaged foods. I am grounded in verified facts and Indian dietary guidelines.',
            isGrounded: true,
          },
        ]);
      }
    } else {
      setMessages([
        {
          id: 'welcome',
          role: 'assistant',
          text: 'Hello! I am your NutriLens AI assistant. Ask any question about packaged food nutrition, FSSAI regulations, or ICMR-NIN dietary guidelines.',
          isGrounded: true,
        },
      ]);
    }
  }, [params.productJson]);

  const handleSend = async (customText?: string) => {
    const textToSend = customText || question;
    if (!textToSend.trim() || loading) return;

    const userMsg: ChatMessage = {
      id: Date.now().toString(),
      role: 'user',
      text: textToSend.trim(),
    };

    setMessages((prev) => [...prev, userMsg]);
    if (!customText) setQuestion('');
    setLoading(true);

    setTimeout(() => scrollViewRef.current?.scrollToEnd?.({ animated: true }), 100);

    const prodPayload: Product = product || {
      barcode: 'unknown',
      product_name: 'General Product',
      source: 'local',
      cached: false,
      nutrients_per_100g: {},
    };

    const recentHistory = messages.slice(-8).map((m) => ({
      role: m.role,
      text: m.text,
    }));

    const res = await fetchAIChat(prodPayload, textToSend.trim(), null, null, recentHistory);
    setLoading(false);

    const isOldFallback =
      res.success &&
      res.data &&
      (res.data.model_used?.includes('deterministic-rules-engine') ||
        res.data.answer?.startsWith('Regarding General Product:'));

    if (res.success && res.data && !isOldFallback) {
      const assistantMsg: ChatMessage = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        text: res.data.answer,
        modelUsed: res.data.model_used,
        isGrounded: res.data.is_grounded,
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } else {
      const interactiveText = buildInteractiveReply(textToSend.trim(), product);
      const assistantMsg: ChatMessage = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        text: interactiveText,
        modelUsed: 'nutrilens-interactive',
        isGrounded: true,
      };
      setMessages((prev) => [...prev, assistantMsg]);
    }

    setTimeout(() => scrollViewRef.current?.scrollToEnd?.({ animated: true }), 150);
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={styles.keyboardContainer}
        behavior="padding"
        keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 0}
      >
        {/* Header Bar */}
        <View style={styles.header}>
          {router.canGoBack() && (
            <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
              <Text style={styles.backButtonText}>← Back</Text>
            </TouchableOpacity>
          )}
          <View style={styles.headerTitleGroup}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <NutriAIIcon size={18} color="#5E359B" />
              <Text style={styles.headerTitle}>NutriLens AI Assistant</Text>
            </View>
            <Text style={styles.headerSubtitle}>Grounded in ICMR-NIN & FSSAI Context</Text>
          </View>
        </View>

        {/* Product Info Banner */}
        {product && (
          <View style={styles.productBanner}>
            <View style={{ marginRight: 10 }}>
              <SparkleIcon size={18} color="#5E359B" />
            </View>
            <View style={styles.productBannerDetails}>
              <Text style={styles.productBannerTitle} numberOfLines={1}>
                {product.product_name}
              </Text>
              {product.brand && (
                <Text style={styles.productBannerBrand} numberOfLines={1}>
                  {product.brand}
                </Text>
              )}
            </View>
          </View>
        )}

        {/* Chat Messages List */}
        <ScrollView
          ref={scrollViewRef}
          contentContainerStyle={styles.chatScrollContent}
          keyboardShouldPersistTaps="handled"
        >
          {messages.map((msg) => (
            <View
              key={msg.id}
              style={[
                styles.messageBubble,
                msg.role === 'user' ? styles.userBubble : styles.assistantBubble,
              ]}
            >
              <Text
                style={[
                  styles.messageText,
                  msg.role === 'user' ? styles.userText : styles.assistantText,
                ]}
              >
                {msg.text}
              </Text>
              {msg.role === 'assistant' && msg.isGrounded && (
                <View style={styles.groundedPill}>
                  <Text style={styles.groundedPillText}>✓ Verified Fact Grounded</Text>
                </View>
              )}
            </View>
          ))}

          {loading && (
            <View style={[styles.messageBubble, styles.assistantBubble, styles.loadingRow]}>
              <ActivityIndicator size="small" color={Colors.primary} />
              <Text style={styles.loadingText}>Gemini AI is analyzing...</Text>
            </View>
          )}
        </ScrollView>

        {/* Suggested Question Chips */}
        {messages.length <= 2 && (
          <View style={styles.chipsContainer}>
            <Text style={styles.chipsLabel}>Suggested Questions:</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipsScroll}>
              {SUGGESTED_QUESTIONS.map((q, idx) => (
                <TouchableOpacity
                  key={`chip-${idx}`}
                  style={styles.chipButton}
                  onPress={() => handleSend(q)}
                >
                  <Text style={styles.chipText}>{q}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        )}

        {/* Input Bar */}
        <View style={styles.inputContainer}>
          <TextInput
            style={styles.textInput}
            value={question}
            onChangeText={setQuestion}
            placeholder="Ask AI a question about this product..."
            placeholderTextColor={Colors.textMuted}
            multiline={false}
            returnKeyType="send"
            onSubmitEditing={() => handleSend()}
          />
          <TouchableOpacity
            style={[styles.sendButton, (!question.trim() || loading) && styles.sendButtonDisabled]}
            onPress={() => handleSend()}
            disabled={!question.trim() || loading}
          >
            <Text style={styles.sendButtonText}>Send</Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  keyboardContainer: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    backgroundColor: Colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.cardBorder,
  },
  backButton: {
    paddingRight: Spacing.sm,
    paddingVertical: 4,
  },
  backButtonText: {
    fontSize: 14,
    color: Colors.primary,
    fontWeight: '600',
  },
  headerTitleGroup: {
    flex: 1,
    marginLeft: 4,
  },
  headerTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.primaryDark,
  },
  headerSubtitle: {
    fontSize: 11,
    color: Colors.textSecondary,
  },
  productBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F0FDF4',
    paddingHorizontal: Spacing.md,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#BBF7D0',
    gap: 10,
  },
  productBannerEmoji: {
    fontSize: 22,
  },
  productBannerDetails: {
    flex: 1,
  },
  productBannerTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  productBannerBrand: {
    fontSize: 11,
    color: Colors.primaryDark,
  },
  chatScrollContent: {
    padding: Spacing.md,
    gap: 12,
  },
  messageBubble: {
    maxWidth: '85%',
    padding: 12,
    borderRadius: 16,
    marginVertical: 2,
  },
  userBubble: {
    alignSelf: 'flex-end',
    backgroundColor: Colors.primary,
    borderBottomRightRadius: 2,
  },
  assistantBubble: {
    alignSelf: 'flex-start',
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
    borderBottomLeftRadius: 2,
  },
  messageText: {
    fontSize: 14,
    lineHeight: 20,
  },
  userText: {
    color: '#FFFFFF',
  },
  assistantText: {
    color: Colors.textPrimary,
  },
  groundedPill: {
    marginTop: 6,
    alignSelf: 'flex-start',
  },
  groundedPillText: {
    fontSize: 10,
    color: Colors.primaryDark,
    fontWeight: '600',
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  loadingText: {
    fontSize: 13,
    color: Colors.textSecondary,
  },
  chipsContainer: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    backgroundColor: Colors.surface,
    borderTopWidth: 1,
    borderTopColor: Colors.cardBorder,
  },
  chipsLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.textSecondary,
    marginBottom: 4,
  },
  chipsScroll: {
    flexDirection: 'row',
  },
  chipButton: {
    backgroundColor: Colors.primaryLight,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    marginRight: 8,
    borderWidth: 1,
    borderColor: '#C8E6C9',
  },
  chipText: {
    fontSize: 12,
    color: Colors.primaryDark,
    fontWeight: '500',
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Spacing.sm,
    backgroundColor: Colors.surface,
    borderTopWidth: 1,
    borderTopColor: Colors.cardBorder,
    gap: 8,
  },
  textInput: {
    flex: 1,
    backgroundColor: Colors.background,
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 10,
    fontSize: 14,
    color: Colors.textPrimary,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
  },
  sendButton: {
    backgroundColor: Colors.primary,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
  },
  sendButtonDisabled: {
    backgroundColor: Colors.textMuted,
    opacity: 0.6,
  },
  sendButtonText: {
    color: '#FFFFFF',
    fontWeight: '600',
    fontSize: 14,
  },
});
