/**
 * NutriLens — First-Time Onboarding: Nutrition Survey + Profile Setup
 *
 * Flow:
 *   Steps 1–5: Nutrition Survey questions (one question per screen)
 *   Step 6:    Profile Setup Details (Gender, Age, Height, Weight, Health Condition)
 *   Finish:    Saves survey to /nutrition-profile (with /auth/me fallback),
 *              saves profile details to /auth/me, marks onboarding completed,
 *              shows confirmation, and directs user to /(tabs) dashboard.
 */
import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  TextInput,
  ActivityIndicator,
  StatusBar,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuth } from '../../src/context/AuthContextProvider';
import {
  createNutritionProfile,
  updateNutritionProfile,
  fetchNutritionProfile,
  NutritionProfilePayload,
} from '../../src/services/apiClient';
import {
  FitnessIcon,
  CompareIcon,
  LeafIcon,
  DropletIcon,
  PulseIcon,
  SparkleIcon,
  AlertIcon,
  CheckCircleIcon,
  FoodIcon,
} from '../../src/components/NutriIcons';

const C = {
  bg: '#F8F7FC',
  headerBg: '#F3EEFA',
  white: '#FFFFFF',
  purple: '#5B3491',
  purpleLight: '#EFE8FA',
  green: '#237A45',
  greenLight: '#E7F4EB',
  textPrimary: '#16161E',
  textSecondary: '#646778',
  border: '#E5E2EE',
  error: '#D94B45',
};

type QuestionKey = keyof NutritionProfilePayload;

type SurveyIconKey =
  | 'fitness'
  | 'scale'
  | 'leaf'
  | 'droplet'
  | 'pulse'
  | 'food'
  | 'sparkle'
  | 'alert'
  | 'check';

function renderSurveyIcon(key: SurveyIconKey, color: string) {
  switch (key) {
    case 'fitness':
      return <FitnessIcon size={20} color={color} />;
    case 'scale':
      return <CompareIcon size={20} color={color} />;
    case 'leaf':
      return <LeafIcon size={20} color={color} />;
    case 'droplet':
      return <DropletIcon size={20} color={color} />;
    case 'pulse':
      return <PulseIcon size={20} color={color} />;
    case 'food':
      return <FoodIcon size={20} color={color} />;
    case 'alert':
      return <AlertIcon size={20} color={color} />;
    case 'check':
      return <CheckCircleIcon size={20} color={color} />;
    case 'sparkle':
    default:
      return <SparkleIcon size={20} color={color} />;
  }
}

interface SurveyQuestion {
  key: QuestionKey;
  title: string;
  subtitle: string;
  options: { label: string; icon: SurveyIconKey }[];
}

const QUESTIONS: SurveyQuestion[] = [
  {
    key: 'primary_goal',
    title: 'What is your primary nutrition goal?',
    subtitle: 'We will tailor your nutrition insights around this goal.',
    options: [
      { label: 'Muscle building / Gym', icon: 'fitness' },
      { label: 'Weight management', icon: 'scale' },
      { label: 'Healthy lifestyle', icon: 'leaf' },
      { label: 'Sugar-conscious eating', icon: 'droplet' },
      { label: 'General fitness', icon: 'pulse' },
    ],
  },
  {
    key: 'food_priority',
    title: 'What matters most when choosing food?',
    subtitle: 'Select the factor you prioritise most on labels.',
    options: [
      { label: 'High protein', icon: 'fitness' },
      { label: 'Low sugar', icon: 'droplet' },
      { label: 'Low calories', icon: 'pulse' },
      { label: 'Balanced nutrition', icon: 'leaf' },
      { label: 'Taste and enjoyment', icon: 'food' },
    ],
  },
  {
    key: 'nutritional_focus',
    title: 'What is your preferred nutritional focus?',
    subtitle: 'Choose the dietary profile you follow most closely.',
    options: [
      { label: 'Protein-rich foods', icon: 'fitness' },
      { label: 'Low-fat foods', icon: 'droplet' },
      { label: 'Low-carb foods', icon: 'leaf' },
      { label: 'High-fibre foods', icon: 'food' },
      { label: 'No specific preference', icon: 'sparkle' },
    ],
  },
  {
    key: 'sugar_importance',
    title: 'How important is sugar content?',
    subtitle: 'Helps us highlight added sugars when you scan a product.',
    options: [
      { label: 'Very important', icon: 'alert' },
      { label: 'Moderately important', icon: 'scale' },
      { label: 'Not a priority', icon: 'check' },
    ],
  },
  {
    key: 'activity_level',
    title: 'What is your activity level?',
    subtitle: 'Used to personalise your daily recommended intake.',
    options: [
      { label: 'Highly active', icon: 'fitness' },
      { label: 'Moderately active', icon: 'pulse' },
      { label: 'Mostly sedentary', icon: 'leaf' },
    ],
  },
];

const TOTAL_STEPS = QUESTIONS.length + 1; // 5 survey questions + 1 profile setup step
const GENDERS = ['Male', 'Female', 'Other'];
const CONDITIONS = ['None', 'Diabetes', 'Hypertension', 'Weight Loss', 'High Cholesterol'];

function computeIntake(
  gender: string,
  ageNum: number,
  heightNum: number,
  weightNum: number,
  activity: string,
  condition: string
) {
  const isFemale = gender.toLowerCase().includes('female');
  const bmr = 10 * weightNum + 6.25 * heightNum - 5 * ageNum + (isFemale ? -161 : 5);
  const mult =
    activity === 'Highly active' ? 1.65 : activity === 'Moderately active' ? 1.45 : 1.2;
  let kcal = Math.round(bmr * mult);
  const cond = condition.toLowerCase();
  if (cond.includes('weight loss')) kcal = Math.max(1200, kcal - 400);

  const protein_g = Math.round(weightNum * (activity === 'Highly active' ? 1.3 : 1.0));
  const fat_g = Math.round((kcal * 0.25) / 9);
  const carbs_g = Math.max(50, Math.round((kcal - protein_g * 4 - fat_g * 9) / 4));
  return {
    energy_kcal: kcal,
    carbs_g,
    fat_g,
    protein_g,
    added_sugar_g: cond.includes('diabet') ? 15 : 25,
    saturated_fat_g: Math.round((kcal * 0.08) / 9),
    sodium_mg: cond.includes('hypertens') ? 1500 : 2000,
  };
}

export default function NutritionSurveyScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ mode?: string }>();
  const { user, token, updateProfile } = useAuth();

  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<Partial<NutritionProfilePayload>>({});
  const [hasExisting, setHasExisting] = useState(false);

  // Step 6: Profile Setup Details
  const [preferredName, setPreferredName] = useState('');
  const [gender, setGender] = useState('Male');
  const [age, setAge] = useState('25');
  const [heightCm, setHeightCm] = useState('172');
  const [weightKg, setWeightKg] = useState('68');
  const [healthCondition, setHealthCondition] = useState('None');

  const [validationError, setValidationError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [completed, setCompleted] = useState(false);

  useEffect(() => {
    if (user?.nutritional_preferences) {
      const p = user.nutritional_preferences as any;
      if (p.preferred_name) setPreferredName(p.preferred_name);
      if (p.gender) setGender(p.gender);
      if (p.age) setAge(String(p.age));
      if (p.height_cm) setHeightCm(String(p.height_cm));
      if (p.weight_kg) setWeightKg(String(p.weight_kg));
      if (p.health_condition) setHealthCondition(p.health_condition);
      if (p.survey_answers) {
        setAnswers(p.survey_answers);
      }
    }
    if (token && !token.startsWith('demo_token_')) {
      fetchNutritionProfile(token).then((res) => {
        if (res.success && res.data) {
          setHasExisting(true);
          setAnswers({
            primary_goal: res.data.primary_goal,
            food_priority: res.data.food_priority,
            nutritional_focus: res.data.nutritional_focus,
            sugar_importance: res.data.sugar_importance,
            activity_level: res.data.activity_level,
          });
        }
      });
    }
  }, [token]);

  const isProfileStep = step === QUESTIONS.length;
  const currentQuestion = !isProfileStep ? QUESTIONS[step] : null;
  const selectedValue = currentQuestion ? answers[currentQuestion.key] : undefined;
  const progressPct = ((step + 1) / TOTAL_STEPS) * 100;

  const handleSelect = (optionLabel: string) => {
    if (!currentQuestion) return;
    setValidationError(null);
    setAnswers((prev) => ({ ...prev, [currentQuestion.key]: optionLabel }));
  };

  const handlePrevious = () => {
    setValidationError(null);
    if (step > 0) {
      setStep(step - 1);
    } else if (params.mode === 'edit') {
      router.back();
    }
  };

  const handleNext = async () => {
    if (!isProfileStep) {
      if (!selectedValue) {
        setValidationError('Please select an option before continuing.');
        return;
      }
      setValidationError(null);
      setStep(step + 1);
      return;
    }

    // Validate Profile Setup step
    const trimmedName = preferredName.trim();
    const ageNum = parseInt(age, 10);
    const heightNum = parseFloat(heightCm);
    const weightNum = parseFloat(weightKg);

    if (!trimmedName) {
      setValidationError('Please enter your preferred name.');
      return;
    }
    if (!ageNum || ageNum < 10 || ageNum > 110) {
      setValidationError('Please enter a valid age (10–110).');
      return;
    }
    if (!heightNum || heightNum < 80 || heightNum > 250) {
      setValidationError('Please enter a valid height in cm (80–250).');
      return;
    }
    if (!weightNum || weightNum < 20 || weightNum > 300) {
      setValidationError('Please enter a valid weight in kg (20–300).');
      return;
    }

    const payload = answers as NutritionProfilePayload;
    const recommended = computeIntake(
      gender,
      ageNum,
      heightNum,
      weightNum,
      payload.activity_level || 'Moderately active',
      healthCondition
    );

    setSubmitting(true);
    setValidationError(null);

    if (token && !token.startsWith('demo_token_')) {
      // 1. Save to /api/v1/nutrition-profile (if endpoint is available on current backend)
      let res = hasExisting
        ? await updateNutritionProfile(payload, token)
        : await createNutritionProfile(payload, token);

      if (!res.success && !hasExisting && res.error?.toLowerCase().includes('already exists')) {
        res = await updateNutritionProfile(payload, token);
      }

      // 2. Always persist profile setup + survey + onboarding_completed to /api/v1/auth/me
      const mappedActivity =
        payload.activity_level === 'Highly active'
          ? 'Active'
          : payload.activity_level === 'Mostly sedentary'
          ? 'Sedentary'
          : 'Moderate';

      const profileUpdateRes = await updateProfile({
        activity_level: mappedActivity,
        nutritional_preferences: {
          ...(user?.nutritional_preferences || {}),
          preferred_name: trimmedName,
          gender,
          age: ageNum,
          height_cm: heightNum,
          weight_kg: weightNum,
          health_condition: healthCondition,
          recommended_intake: recommended,
          survey_answers: payload,
          onboarding_completed: true,
        } as any,
      });

      // Only fail if BOTH endpoints failed
      if (!res.success && !profileUpdateRes.success) {
        setSubmitting(false);
        setValidationError(
          profileUpdateRes.error || res.error || 'Could not save your setup. Please try again.'
        );
        return;
      }
    }

    if (user?.email) {
      await AsyncStorage.setItem(`@nutrilens_onboarding_done_${user.email.toLowerCase()}`, 'true');
    }

    setSubmitting(false);
    setCompleted(true);
  };

  if (completed) {
    return (
      <SafeAreaView style={styles.safe}>
        <StatusBar barStyle="dark-content" />
        <ScrollView contentContainerStyle={styles.confirmContainer}>
          <View style={styles.confirmBadge}>
            <Text style={styles.confirmCheck}>✓</Text>
          </View>
          <Text style={styles.confirmTitle}>You're All Set!</Text>
          <Text style={styles.confirmSub}>
            Your nutrition survey and health profile are saved. Welcome to NutriLens!
          </Text>

          <View style={styles.summaryCard}>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLbl}>Name</Text>
              <Text style={styles.summaryVal}>{preferredName.trim()}</Text>
            </View>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLbl}>Goal</Text>
              <Text style={styles.summaryVal}>{answers.primary_goal}</Text>
            </View>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLbl}>Priority</Text>
              <Text style={styles.summaryVal}>{answers.food_priority}</Text>
            </View>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLbl}>Focus</Text>
              <Text style={styles.summaryVal}>{answers.nutritional_focus}</Text>
            </View>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLbl}>Sugar</Text>
              <Text style={styles.summaryVal}>{answers.sugar_importance}</Text>
            </View>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLbl}>Activity</Text>
              <Text style={styles.summaryVal}>{answers.activity_level}</Text>
            </View>
            <View style={[styles.summaryRow, { borderBottomWidth: 0 }]}>
              <Text style={styles.summaryLbl}>Profile</Text>
              <Text style={styles.summaryVal}>
                {gender}, {age}y • {heightCm}cm • {weightKg}kg
              </Text>
            </View>
          </View>

          <TouchableOpacity
            style={styles.primaryBtn}
            onPress={() => router.replace('/(tabs)')}
            activeOpacity={0.85}
          >
            <Text style={styles.primaryBtnText}>Go to Dashboard →</Text>
          </TouchableOpacity>
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="dark-content" />

      {/* Header & Progress Bar */}
      <View style={styles.header}>
        <View style={styles.stepRow}>
          <Text style={styles.stepTag}>
            {isProfileStep ? 'PROFILE SETUP' : 'NUTRITION SURVEY'}
          </Text>
          <Text style={styles.stepCount}>
            Step {step + 1} of {TOTAL_STEPS}
          </Text>
        </View>
        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: `${progressPct}%` }]} />
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {!isProfileStep && currentQuestion ? (
          <>
            <Text style={styles.questionTitle}>{currentQuestion.title}</Text>
            <Text style={styles.questionSub}>{currentQuestion.subtitle}</Text>

            <View style={styles.optionsList}>
              {currentQuestion.options.map((opt) => {
                const isSelected = selectedValue === opt.label;
                return (
                  <TouchableOpacity
                    key={opt.label}
                    style={[styles.optionCard, isSelected && styles.optionCardSelected]}
                    onPress={() => handleSelect(opt.label)}
                    activeOpacity={0.8}
                  >
                    <View
                      style={[styles.optionIconWrap, isSelected && styles.optionIconWrapSelected]}
                    >
                      {renderSurveyIcon(opt.icon, isSelected ? C.purple : C.textSecondary)}
                    </View>
                    <Text style={[styles.optionLabel, isSelected && styles.optionLabelSelected]}>
                      {opt.label}
                    </Text>
                    <View style={[styles.radioOuter, isSelected && styles.radioOuterSelected]}>
                      {isSelected && <View style={styles.radioInner} />}
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          </>
        ) : (
          <>
            <Text style={styles.questionTitle}>Set up your profile details</Text>
            <Text style={styles.questionSub}>
              Personalises your greeting, daily calorie, macro, and sugar limits.
            </Text>

            <Text style={styles.fieldLabel}>Preferred Name</Text>
            <TextInput
              style={[styles.input, { marginBottom: 14 }]}
              value={preferredName}
              onChangeText={setPreferredName}
              placeholder="How should we address you?"
              placeholderTextColor="#9CA3AF"
              autoCapitalize="words"
            />

            <Text style={styles.fieldLabel}>Gender</Text>
            <View style={styles.chipRow}>
              {GENDERS.map((g) => (
                <TouchableOpacity
                  key={g}
                  style={[styles.chip, gender === g && styles.chipActive]}
                  onPress={() => setGender(g)}
                >
                  <Text style={[styles.chipText, gender === g && styles.chipTextActive]}>{g}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={styles.metricsRow}>
              <View style={styles.metricCol}>
                <Text style={styles.fieldLabel}>Age</Text>
                <TextInput
                  style={styles.input}
                  keyboardType="numeric"
                  value={age}
                  onChangeText={setAge}
                  placeholder="25"
                />
              </View>
              <View style={styles.metricCol}>
                <Text style={styles.fieldLabel}>Height (cm)</Text>
                <TextInput
                  style={styles.input}
                  keyboardType="numeric"
                  value={heightCm}
                  onChangeText={setHeightCm}
                  placeholder="172"
                />
              </View>
              <View style={styles.metricCol}>
                <Text style={styles.fieldLabel}>Weight (kg)</Text>
                <TextInput
                  style={styles.input}
                  keyboardType="numeric"
                  value={weightKg}
                  onChangeText={setWeightKg}
                  placeholder="68"
                />
              </View>
            </View>

            <Text style={styles.fieldLabel}>Health Condition</Text>
            <View style={styles.chipRowWrap}>
              {CONDITIONS.map((c) => (
                <TouchableOpacity
                  key={c}
                  style={[styles.chip, healthCondition === c && styles.chipActive]}
                  onPress={() => setHealthCondition(c)}
                >
                  <Text style={[styles.chipText, healthCondition === c && styles.chipTextActive]}>
                    {c}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </>
        )}

        {validationError && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>⚠️ {validationError}</Text>
          </View>
        )}
      </ScrollView>

      {/* Bottom Navigation Buttons */}
      <View style={styles.footer}>
        {step > 0 || params.mode === 'edit' ? (
          <TouchableOpacity style={styles.prevBtn} onPress={handlePrevious} disabled={submitting}>
            <Text style={styles.prevBtnText}>Previous</Text>
          </TouchableOpacity>
        ) : (
          <View style={{ flex: 1 }} />
        )}

        <TouchableOpacity
          style={[styles.nextBtn, !isProfileStep && !selectedValue && styles.nextBtnDisabled]}
          onPress={handleNext}
          disabled={submitting}
          activeOpacity={0.85}
        >
          {submitting ? (
            <ActivityIndicator color={C.white} size="small" />
          ) : (
            <Text style={styles.nextBtnText}>
              {isProfileStep ? 'Complete Setup' : 'Next'}
            </Text>
          )}
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.bg },
  header: {
    backgroundColor: C.headerBg,
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 18,
    borderBottomLeftRadius: 22,
    borderBottomRightRadius: 22,
  },
  stepRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  stepTag: { fontSize: 11, fontWeight: '800', color: C.purple, letterSpacing: 1 },
  stepCount: { fontSize: 13, fontWeight: '700', color: C.textSecondary },
  progressTrack: {
    height: 8,
    borderRadius: 999,
    backgroundColor: '#DFD4F2',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: C.purple,
    borderRadius: 999,
  },
  scrollContent: {
    padding: 20,
    paddingBottom: 30,
  },
  questionTitle: {
    fontSize: 23,
    fontWeight: '800',
    color: C.textPrimary,
    lineHeight: 30,
  },
  questionSub: {
    fontSize: 14,
    color: C.textSecondary,
    marginTop: 6,
    marginBottom: 22,
  },
  optionsList: { gap: 12 },
  optionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: C.white,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1.5,
    borderColor: C.border,
  },
  optionCardSelected: {
    borderColor: C.purple,
    backgroundColor: C.purpleLight,
  },
  optionIconWrap: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: '#F3F2F8',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  optionIconWrapSelected: {
    backgroundColor: C.white,
  },
  optionIcon: { fontSize: 20 },
  optionLabel: {
    flex: 1,
    fontSize: 15.5,
    fontWeight: '600',
    color: C.textPrimary,
  },
  optionLabelSelected: {
    fontWeight: '700',
    color: C.purple,
  },
  radioOuter: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: '#C5C2D4',
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOuterSelected: {
    borderColor: C.purple,
  },
  radioInner: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: C.purple,
  },
  fieldLabel: {
    fontSize: 13.5,
    fontWeight: '700',
    color: C.textPrimary,
    marginBottom: 8,
    marginTop: 6,
  },
  chipRow: { flexDirection: 'row', gap: 10, marginBottom: 14 },
  chipRowWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: C.white,
    borderWidth: 1.5,
    borderColor: C.border,
  },
  chipActive: {
    backgroundColor: C.purpleLight,
    borderColor: C.purple,
  },
  chipText: { fontSize: 13.5, fontWeight: '600', color: C.textPrimary },
  chipTextActive: { color: C.purple, fontWeight: '700' },
  metricsRow: { flexDirection: 'row', gap: 10, marginBottom: 14 },
  metricCol: { flex: 1 },
  input: {
    backgroundColor: C.white,
    borderWidth: 1.5,
    borderColor: C.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 12,
    fontSize: 15,
    fontWeight: '700',
    color: C.textPrimary,
  },
  errorBox: {
    marginTop: 16,
    backgroundColor: '#FCEAE8',
    borderRadius: 12,
    padding: 12,
  },
  errorText: { fontSize: 13, fontWeight: '600', color: C.error },
  footer: {
    flexDirection: 'row',
    gap: 12,
    padding: 18,
    backgroundColor: C.white,
    borderTopWidth: 1,
    borderTopColor: C.border,
  },
  prevBtn: {
    flex: 1,
    paddingVertical: 15,
    borderRadius: 14,
    backgroundColor: '#F0EEF6',
    alignItems: 'center',
  },
  prevBtnText: { fontSize: 15, fontWeight: '700', color: C.textSecondary },
  nextBtn: {
    flex: 1.4,
    paddingVertical: 15,
    borderRadius: 14,
    backgroundColor: C.purple,
    alignItems: 'center',
  },
  nextBtnDisabled: { opacity: 0.55 },
  nextBtnText: { fontSize: 15, fontWeight: '700', color: C.white },
  confirmContainer: {
    flexGrow: 1,
    padding: 24,
    justifyContent: 'center',
    alignItems: 'center',
  },
  confirmBadge: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: C.greenLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
  },
  confirmCheck: { fontSize: 34, fontWeight: '800', color: C.green },
  confirmTitle: { fontSize: 24, fontWeight: '800', color: C.textPrimary, textAlign: 'center' },
  confirmSub: {
    fontSize: 14,
    color: C.textSecondary,
    textAlign: 'center',
    marginTop: 8,
    marginBottom: 24,
  },
  summaryCard: {
    width: '100%',
    backgroundColor: C.white,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: C.border,
    marginBottom: 24,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
  },
  summaryLbl: { fontSize: 13, color: C.textSecondary, fontWeight: '600' },
  summaryVal: { fontSize: 13.5, color: C.textPrimary, fontWeight: '700' },
  primaryBtn: {
    width: '100%',
    backgroundColor: C.purple,
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: 'center',
  },
  primaryBtnText: { color: C.white, fontSize: 16, fontWeight: '700' },
});
