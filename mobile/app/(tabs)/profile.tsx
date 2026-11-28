/**
 * NutriLens — Production User Profile & Personalised Dietary Allowance
 *
 * Connected to FastAPI `/api/v1/auth/me` and `/api/v1/history`:
 *   - Displays user identity, tier badge, and quick actions
 *   - Collapsible "My Details" (Gender, Age, Height, Weight, Activity Level, Health Condition)
 *   - Collapsible "My Dietary Allowance" calculated via Mifflin-St Jeor & ICMR-NIN 2020 RDA
 *   - Real Scan History & Logout
 */
import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Modal,
  Alert,
  ActivityIndicator,
  StatusBar,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useAuth } from '../../src/context/AuthContextProvider';
import { fetchScanHistory } from '../../src/services/apiClient';
import {
  ScansDocIcon,
  CatalogFolderIcon,
  RewardsTrophyIcon,
  SignOutIcon,
  LeafIcon,
} from '../../src/components/NutriIcons';

const C = {
  lavenderBg: '#EFE8FA',
  pageBg: '#F9F8FC',
  white: '#FFFFFF',
  purple: '#5B3491',
  purpleLight: '#F3EEFA',
  textPrimary: '#16161E',
  textSecondary: '#646778',
  textMuted: '#8E92A4',
  tileBg: '#F2F3F7',
  border: '#E8E6F0',
  danger: '#D94B45',
};

interface PersonalDetails {
  gender: string;
  age: string;
  height_cm: string;
  weight_kg: string;
  activity_level: string;
  health_condition: string;
}

interface DietaryAllowance {
  energy_kcal: number;
  carbs_g: number;
  fat_g: number;
  protein_g: number;
  added_sugar_g: number;
  saturated_fat_g: number;
  sodium_mg: number;
}

function computeRecommendedIntake(d: PersonalDetails): DietaryAllowance {
  const age = Math.max(10, Math.min(100, parseFloat(d.age) || 28));
  const height = Math.max(100, Math.min(230, parseFloat(d.height_cm) || 170));
  const weight = Math.max(30, Math.min(200, parseFloat(d.weight_kg) || 68));
  const isFemale = d.gender.toLowerCase().includes('female');

  // Mifflin-St Jeor BMR
  const bmr = 10 * weight + 6.25 * height - 5 * age + (isFemale ? -161 : 5);
  const actMap: Record<string, number> = {
    Sedentary: 1.2,
    Moderate: 1.45,
    Active: 1.65,
    Athlete: 1.85,
  };
  const multiplier = actMap[d.activity_level] || 1.4;
  let kcal = Math.round(bmr * multiplier);

  const cond = d.health_condition.toLowerCase();
  if (cond.includes('weight loss')) kcal = Math.max(1200, kcal - 400);

  // ICMR-NIN / WHO macro distribution
  const protein_g = Math.round(weight * (cond.includes('athlete') ? 1.4 : 1.0));
  const fat_g = Math.round((kcal * 0.25) / 9);
  const carbs_g = Math.round((kcal - protein_g * 4 - fat_g * 9) / 4);
  const added_sugar_g = cond.includes('diabet') ? 15 : 25;
  const saturated_fat_g = Math.round((kcal * 0.08) / 9);
  const sodium_mg = cond.includes('hypertens') || cond.includes('bp') ? 1500 : 2000;

  return {
    energy_kcal: kcal,
    carbs_g: Math.max(50, carbs_g),
    fat_g,
    protein_g,
    added_sugar_g,
    saturated_fat_g,
    sodium_mg,
  };
}

export default function ProfileScreen() {
  const router = useRouter();
  const { user, token, updateProfile, logout } = useAuth();

  const [detailsOpen, setDetailsOpen] = useState(true);
  const [allowanceOpen, setAllowanceOpen] = useState(true);
  const [editModal, setEditModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [scans, setScans] = useState<any[]>([]);
  const [scansModal, setScansModal] = useState(false);

  const prefs = (user?.nutritional_preferences as any) || {};
  const [details, setDetails] = useState<PersonalDetails>({
    gender: prefs.gender || 'Male',
    age: prefs.age ? String(prefs.age) : '26',
    height_cm: prefs.height_cm ? String(prefs.height_cm) : '175',
    weight_kg: prefs.weight_kg ? String(prefs.weight_kg) : '70',
    activity_level: user?.activity_level || 'Moderate',
    health_condition: prefs.health_condition || 'None',
  });

  const [preferredName, setPreferredName] = useState(prefs.preferred_name || '');

  const [allowance, setAllowance] = useState<DietaryAllowance | null>(
    prefs.recommended_intake || null
  );

  useEffect(() => {
    if (user) {
      const p = (user.nutritional_preferences as any) || {};
      if (p.preferred_name) setPreferredName(p.preferred_name);
      setDetails({
        gender: p.gender || 'Male',
        age: p.age ? String(p.age) : '26',
        height_cm: p.height_cm ? String(p.height_cm) : '175',
        weight_kg: p.weight_kg ? String(p.weight_kg) : '70',
        activity_level: user.activity_level || 'Moderate',
        health_condition: p.health_condition || 'None',
      });
      if (p.recommended_intake) setAllowance(p.recommended_intake);
    }
  }, [user]);

  useEffect(() => {
    if (token && !token.startsWith('demo_token_')) {
      fetchScanHistory(token).then((res) => {
        if (res.success && Array.isArray(res.data)) setScans(res.data);
      });
    }
  }, [token]);

  const prefName = (user?.nutritional_preferences as any)?.preferred_name?.trim();
  const rawName = prefName || user?.email?.split('@')[0] || 'User';
  const displayName = prefName ? rawName : rawName.charAt(0).toUpperCase() + rawName.slice(1);

  const handleSaveDetails = async () => {
    setSaving(true);
    const computed = computeRecommendedIntake(details);
    setAllowance(computed);
    await updateProfile({
      activity_level: details.activity_level,
      nutritional_preferences: {
        ...(user?.nutritional_preferences || {}),
        preferred_name: preferredName.trim() || undefined,
        gender: details.gender,
        age: parseInt(details.age, 10) || 26,
        height_cm: parseFloat(details.height_cm) || 175,
        weight_kg: parseFloat(details.weight_kg) || 70,
        health_condition: details.health_condition,
        recommended_intake: computed,
      } as any,
    });
    setSaving(false);
    setEditModal(false);
  };

  const handleComputeIntake = async () => {
    const computed = computeRecommendedIntake(details);
    setAllowance(computed);
    await updateProfile({
      activity_level: details.activity_level,
      nutritional_preferences: {
        ...(user?.nutritional_preferences || {}),
        gender: details.gender,
        age: parseInt(details.age, 10) || 26,
        height_cm: parseFloat(details.height_cm) || 175,
        weight_kg: parseFloat(details.weight_kg) || 70,
        health_condition: details.health_condition,
        recommended_intake: computed,
      } as any,
    });
  };

  const handleLogout = () => {
    Alert.alert('Sign Out', 'Are you sure you want to sign out of NutriLens?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign Out',
        style: 'destructive',
        onPress: async () => {
          await logout();
          router.replace('/auth/signin');
        },
      },
    ]);
  };

  return (
    <View style={styles.root}>
      <StatusBar barStyle="dark-content" />
      <SafeAreaView style={styles.safeTop} edges={['top']}>
        <View style={styles.topHeader}>
          <View style={styles.avatarCircle}>
            <Text style={styles.avatarLetter}>{displayName.charAt(0).toUpperCase()}</Text>
          </View>
          <View style={styles.headerInfo}>
            <Text style={styles.profileTitle} numberOfLines={1}>
              {displayName}
            </Text>
            <TouchableOpacity onPress={() => setEditModal(true)}>
              <Text style={styles.editLink}>Edit Profile ✏️</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.basicBadge}>
            <Text style={styles.basicBadgeText}>Basic</Text>
          </View>
        </View>
      </SafeAreaView>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* ── 4 Quick Action Tiles ─────────────────────────────── */}
        <View style={styles.quickRow}>
          <TouchableOpacity style={styles.quickTile} onPress={() => setScansModal(true)}>
            <View style={{ marginBottom: 6 }}>
              <ScansDocIcon size={22} color={C.purple} />
            </View>
            <Text style={styles.quickLabel}>My{'\n'}Scans</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.quickTile} onPress={() => router.push('/categories')}>
            <View style={{ marginBottom: 6 }}>
              <CatalogFolderIcon size={22} color={C.purple} />
            </View>
            <Text style={styles.quickLabel}>Food{'\n'}Catalog</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.quickTile} onPress={() => router.push('/rewards')}>
            <View style={{ marginBottom: 6 }}>
              <RewardsTrophyIcon size={22} color={C.purple} />
            </View>
            <Text style={styles.quickLabel}>My{'\n'}Rewards</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.quickTile} onPress={handleLogout}>
            <View style={{ marginBottom: 6 }}>
              <SignOutIcon size={22} color={C.danger} />
            </View>
            <Text style={[styles.quickLabel, { color: C.danger }]}>Sign{'\n'}Out</Text>
          </TouchableOpacity>
        </View>

        {/* ── Nutrition Survey Card ───────────────────────────── */}
        <TouchableOpacity
          style={styles.sectionCard}
          onPress={() => router.push({ pathname: '/onboarding/survey', params: { mode: 'edit' } })}
          activeOpacity={0.85}
        >
          <View style={[styles.cardHeaderRow, { marginBottom: 4 }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <LeafIcon size={18} color={C.purple} />
              <Text style={styles.cardTitle}>Nutrition Survey</Text>
            </View>
            <Text style={styles.editLink}>Complete / Update →</Text>
          </View>
          <Text style={{ fontSize: 13, color: C.textSecondary }}>
            Set or update your nutrition goal, food priority, sugar preference, and activity level.
          </Text>
        </TouchableOpacity>

        {/* ── My Details Collapsible Card ──────────────────────── */}
        <View style={styles.sectionCard}>
          <TouchableOpacity
            style={styles.cardHeaderRow}
            onPress={() => setDetailsOpen(!detailsOpen)}
          >
            <Text style={styles.cardTitle}>My Details</Text>
            <Text style={styles.chevron}>{detailsOpen ? '⌃' : '⌄'}</Text>
          </TouchableOpacity>

          {detailsOpen && (
            <View style={styles.detailsGrid}>
              <View style={styles.detailRow}>
                <TouchableOpacity style={styles.detailBox} onPress={() => setEditModal(true)}>
                  <Text style={styles.detailVal}>{details.gender || '-'}</Text>
                  <Text style={styles.detailLbl}>Gender</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.detailBox} onPress={() => setEditModal(true)}>
                  <Text style={styles.detailVal}>{details.age || '-'}</Text>
                  <Text style={styles.detailLbl}>Age</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.detailBox} onPress={() => setEditModal(true)}>
                  <Text style={styles.detailVal}>{details.height_cm} Cm</Text>
                  <Text style={styles.detailLbl}>Height</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.detailRow}>
                <TouchableOpacity
                  style={[styles.detailBox, { flex: 1 }]}
                  onPress={() => setEditModal(true)}
                >
                  <Text style={styles.detailVal}>{details.weight_kg} Kg</Text>
                  <Text style={styles.detailLbl}>Weight</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.detailBox, { flex: 1.6 }]}
                  onPress={() => setEditModal(true)}
                >
                  <Text style={styles.detailVal}>{details.activity_level || '-'}</Text>
                  <Text style={styles.detailLbl}>Activity Level</Text>
                </TouchableOpacity>
              </View>

              <TouchableOpacity style={styles.detailBoxFull} onPress={() => setEditModal(true)}>
                <Text style={styles.detailVal}>{details.health_condition || 'None'}</Text>
                <Text style={styles.detailLbl}>Health Condition</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>

        {/* ── My Dietary Allowance Collapsible Card ────────────── */}
        <View style={styles.sectionCard}>
          <TouchableOpacity
            style={styles.cardHeaderRow}
            onPress={() => setAllowanceOpen(!allowanceOpen)}
          >
            <Text style={styles.cardTitle}>My Dietary Allowance ⓘ</Text>
            <Text style={styles.chevron}>{allowanceOpen ? '⌃' : '⌄'}</Text>
          </TouchableOpacity>

          {allowanceOpen && (
            <View>
              <View style={styles.allowanceFullBox}>
                <Text style={styles.allowanceText}>
                  Energy:{' '}
                  <Text style={styles.allowanceBold}>
                    {allowance ? `${allowance.energy_kcal} kcal` : '-'}
                  </Text>
                </Text>
              </View>

              <View style={styles.allowanceRow}>
                <View style={styles.allowanceSmallBox}>
                  <Text style={styles.allowanceSmallLbl}>Carbs:</Text>
                  <Text style={styles.allowanceSmallVal}>
                    {allowance ? `${allowance.carbs_g}g` : '-'}
                  </Text>
                </View>
                <View style={styles.allowanceSmallBox}>
                  <Text style={styles.allowanceSmallLbl}>Fat:</Text>
                  <Text style={styles.allowanceSmallVal}>
                    {allowance ? `${allowance.fat_g}g` : '-'}
                  </Text>
                </View>
                <View style={styles.allowanceSmallBox}>
                  <Text style={styles.allowanceSmallLbl}>Protein:</Text>
                  <Text style={styles.allowanceSmallVal}>
                    {allowance ? `${allowance.protein_g}g` : '-'}
                  </Text>
                </View>
              </View>

              <Text style={styles.allowanceHint}>
                Personalised ICMR-NIN 2020 & WHO Daily Allowance
              </Text>

              <TouchableOpacity style={styles.ctaBtn} onPress={handleComputeIntake}>
                <Text style={styles.ctaBtnText}>See My Recommended Intake</Text>
              </TouchableOpacity>

              <View style={styles.allowanceRow}>
                <View style={styles.allowanceSmallBox}>
                  <Text style={styles.allowanceSmallLbl}>Added Sugar:</Text>
                  <Text style={styles.allowanceSmallVal}>
                    {allowance ? `≤${allowance.added_sugar_g}g` : '-'}
                  </Text>
                </View>
                <View style={styles.allowanceSmallBox}>
                  <Text style={styles.allowanceSmallLbl}>Sat. Fat:</Text>
                  <Text style={styles.allowanceSmallVal}>
                    {allowance ? `≤${allowance.saturated_fat_g}g` : '-'}
                  </Text>
                </View>
                <View style={styles.allowanceSmallBox}>
                  <Text style={styles.allowanceSmallLbl}>Sodium:</Text>
                  <Text style={styles.allowanceSmallVal}>
                    {allowance ? `≤${allowance.sodium_mg}mg` : '-'}
                  </Text>
                </View>
              </View>
            </View>
          )}
        </View>

        <View style={{ height: 30 }} />
      </ScrollView>

      {/* ── Edit Profile Modal ───────────────────────────────────── */}
      <Modal visible={editModal} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Edit Health Profile</Text>

            <Text style={styles.inputLabel}>Preferred Name</Text>
            <TextInput
              style={styles.input}
              value={preferredName}
              onChangeText={setPreferredName}
              placeholder="How should we address you?"
              autoCapitalize="words"
            />

            <Text style={styles.inputLabel}>Gender (Male / Female)</Text>
            <TextInput
              style={styles.input}
              value={details.gender}
              onChangeText={(t) => setDetails({ ...details, gender: t })}
            />

            <View style={styles.inputPair}>
              <View style={{ flex: 1 }}>
                <Text style={styles.inputLabel}>Age</Text>
                <TextInput
                  style={styles.input}
                  keyboardType="numeric"
                  value={details.age}
                  onChangeText={(t) => setDetails({ ...details, age: t })}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.inputLabel}>Height (Cm)</Text>
                <TextInput
                  style={styles.input}
                  keyboardType="numeric"
                  value={details.height_cm}
                  onChangeText={(t) => setDetails({ ...details, height_cm: t })}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.inputLabel}>Weight (Kg)</Text>
                <TextInput
                  style={styles.input}
                  keyboardType="numeric"
                  value={details.weight_kg}
                  onChangeText={(t) => setDetails({ ...details, weight_kg: t })}
                />
              </View>
            </View>

            <Text style={styles.inputLabel}>Activity Level (Sedentary / Moderate / Active)</Text>
            <TextInput
              style={styles.input}
              value={details.activity_level}
              onChangeText={(t) => setDetails({ ...details, activity_level: t })}
            />

            <Text style={styles.inputLabel}>Health Condition (None / Diabetes / Hypertension / Weight Loss)</Text>
            <TextInput
              style={styles.input}
              value={details.health_condition}
              onChangeText={(t) => setDetails({ ...details, health_condition: t })}
            />

            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setEditModal(false)}>
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.saveBtn} onPress={handleSaveDetails} disabled={saving}>
                {saving ? (
                  <ActivityIndicator color="#FFF" size="small" />
                ) : (
                  <Text style={styles.saveBtnText}>Save Profile</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ── Scan History Modal ───────────────────────────────────── */}
      <Modal visible={scansModal} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.cardHeaderRow}>
              <Text style={styles.modalTitle}>Recent Scan History ({scans.length})</Text>
              <TouchableOpacity onPress={() => setScansModal(false)}>
                <Text style={styles.editLink}>Close</Text>
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 340 }}>
              {scans.length === 0 ? (
                <Text style={styles.emptyScans}>
                  No scans recorded yet. Scan a product barcode to see your history here.
                </Text>
              ) : (
                scans.map((s: any, idx: number) => (
                  <TouchableOpacity
                    key={s.id || idx}
                    style={styles.scanHistoryItem}
                    onPress={() => {
                      setScansModal(false);
                      router.push({ pathname: '/product/analysis', params: { barcode: s.barcode } });
                    }}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={styles.scanHistoryName}>{s.product_name || s.barcode}</Text>
                      <Text style={styles.scanHistorySub}>{s.brand || s.barcode}</Text>
                    </View>
                    <Text style={styles.scanHistoryGrade}>{s.nutrition_grade || '—'}</Text>
                  </TouchableOpacity>
                ))
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.pageBg },
  safeTop: { backgroundColor: C.lavenderBg },
  topHeader: {
    backgroundColor: C.lavenderBg,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 18,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
  },
  avatarCircle: {
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: '#D6C4F2',
    borderWidth: 2,
    borderColor: C.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarLetter: { fontSize: 26, fontWeight: '800', color: C.purple },
  headerInfo: { flex: 1, marginLeft: 14 },
  profileTitle: { fontSize: 20, fontWeight: '800', color: C.textPrimary },
  editLink: { fontSize: 13.5, fontWeight: '600', color: C.purple, marginTop: 4 },
  basicBadge: {
    backgroundColor: C.white,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 10,
  },
  basicBadgeText: { fontSize: 13, fontWeight: '700', color: C.purple },
  scroll: { flex: 1 },
  scrollContent: { padding: 16 },
  quickRow: { flexDirection: 'row', gap: 10, marginBottom: 16 },
  quickTile: {
    flex: 1,
    backgroundColor: C.white,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 6,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: C.border,
  },
  quickIcon: { fontSize: 20, marginBottom: 6 },
  quickLabel: { fontSize: 11.5, fontWeight: '600', color: C.textPrimary, textAlign: 'center' },
  sectionCard: {
    backgroundColor: C.white,
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: C.border,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  cardTitle: { fontSize: 17, fontWeight: '800', color: C.textPrimary },
  chevron: { fontSize: 18, fontWeight: '700', color: C.purple },
  detailsGrid: { gap: 10 },
  detailRow: { flexDirection: 'row', gap: 10 },
  detailBox: {
    flex: 1,
    backgroundColor: C.tileBg,
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 8,
    alignItems: 'center',
  },
  detailBoxFull: {
    backgroundColor: C.tileBg,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  detailVal: { fontSize: 15, fontWeight: '700', color: C.textPrimary },
  detailLbl: { fontSize: 12, color: C.textMuted, marginTop: 4 },
  allowanceFullBox: {
    backgroundColor: C.tileBg,
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
  },
  allowanceText: { fontSize: 14, color: C.textSecondary },
  allowanceBold: { fontWeight: '800', color: C.textPrimary },
  allowanceRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  allowanceSmallBox: {
    flex: 1,
    backgroundColor: C.tileBg,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 10,
  },
  allowanceSmallLbl: { fontSize: 12, color: C.textMuted },
  allowanceSmallVal: { fontSize: 14, fontWeight: '700', color: C.textPrimary, marginTop: 2 },
  allowanceHint: {
    fontSize: 13,
    fontWeight: '600',
    color: C.textPrimary,
    textAlign: 'center',
    marginBottom: 10,
  },
  ctaBtn: {
    backgroundColor: C.purple,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginBottom: 14,
  },
  ctaBtnText: { color: C.white, fontSize: 14.5, fontWeight: '700' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 10, 30, 0.5)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: C.white,
    borderRadius: 20,
    padding: 20,
  },
  modalTitle: { fontSize: 18, fontWeight: '800', color: C.textPrimary, marginBottom: 14 },
  inputLabel: { fontSize: 12, fontWeight: '600', color: C.textSecondary, marginBottom: 4 },
  input: {
    backgroundColor: C.tileBg,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: C.textPrimary,
    marginBottom: 12,
  },
  inputPair: { flexDirection: 'row', gap: 8 },
  modalActions: { flexDirection: 'row', gap: 10, marginTop: 6 },
  cancelBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    backgroundColor: C.tileBg,
    alignItems: 'center',
  },
  cancelBtnText: { fontWeight: '700', color: C.textSecondary },
  saveBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    backgroundColor: C.purple,
    alignItems: 'center',
  },
  saveBtnText: { fontWeight: '700', color: C.white },
  emptyScans: { textAlign: 'center', color: C.textMuted, paddingVertical: 20 },
  scanHistoryItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
  },
  scanHistoryName: { fontSize: 14, fontWeight: '700', color: C.textPrimary },
  scanHistorySub: { fontSize: 12, color: C.textMuted, marginTop: 2 },
  scanHistoryGrade: { fontSize: 16, fontWeight: '800', color: C.purple, marginLeft: 10 },
});
