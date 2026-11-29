/**
 * NutriLens — Home Screen (Main Dashboard)
 *
 * Styled after the reference dashboard:
 *   - Soft lavender top header with greeting, subtitle, and badged user avatar
 *   - Curved purple gradient search banner with pill search bar
 *   - 2-column pastel bento cards (Scan a Product, Ask NutriLens AI)
 *   - 3-column pastel quick category pills (Food, Nutrition Score, Recent Scans)
 *   - Horizontal product carousels with floating score badges ("Top Scanned Food")
 */
import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  StatusBar,
  Image,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter, useFocusEffect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { useAuth } from '../../src/context/AuthContextProvider';
import {
  checkBackendHealth,
  fetchNutritionProfile,
  fetchProductByBarcode,
  HealthCheckResponse,
  NutritionProfilePayload,
} from '../../src/services/apiClient';
import {
  SearchIcon,
  SparkleIcon,
  FoodIcon,
  RewardsTrophyIcon,
  CompareIcon,
  LeafIcon,
} from '../../src/components/NutriIcons';

function getPersonalizedSubtitle(profile: NutritionProfilePayload | null): string {
  if (!profile) return 'Ready to make a smart choice?';
  switch (profile.primary_goal) {
    case 'Muscle building / Gym':
      return 'Fueling your muscle-building & high-protein goals.';
    case 'Weight management':
      return 'Smart, calorie-conscious choices every day.';
    case 'Sugar-conscious eating':
      return 'Keeping added sugars in check today.';
    case 'Healthy lifestyle':
      return 'Balanced nutrition for everyday wellness.';
    case 'General fitness':
      return 'Powering your daily fitness routine.';
    default:
      return 'Ready to make a smart choice?';
  }
}

const C = {
  headerBg: '#F3EEFA',
  pageBg: '#FFFFFF',
  purpleDark: '#69359C',
  purpleLight: '#844BC7',
  purpleText: '#5E359B',
  textPrimary: '#16161E',
  textSecondary: '#5B5E6D',
  textMuted: '#8B8E9C',
  bentoPurple: '#F5ECFF',
  bentoCream: '#FDF3D7',
  catPeach: '#FCECE8',
  catPink: '#F7EBFA',
  catBlue: '#EAF3FF',
  badgeGreen: '#32B744',
  badgeAmber: '#E59A1A',
  badgeGray: '#6B7280',
  border: '#ECECF2',
  white: '#FFFFFF',
};

interface FeaturedProduct {
  id: string;
  name: string;
  size: string;
  score: string;
  badgeColor: string;
  tint: string;
  barcode: string;
  fallbackImageUrl?: string;
}

const FEATURED_IMAGE_CACHE_KEY = '@nutrilens_featured_images_v1';

const TOP_SCANNED_FOOD: FeaturedProduct[] = [
  {
    id: '1',
    name: 'Coca-Cola Zero Sugar',
    size: '330.0ml',
    score: 'NR',
    badgeColor: C.badgeGray,
    tint: '#FDECEC',
    barcode: '5449000131805',
    fallbackImageUrl: 'https://images.openfoodfacts.org/images/products/544/900/013/1805/front_en.810.400.jpg',
  },
  {
    id: '2',
    name: 'Amul Pasteurised Butter',
    size: '100.0g',
    score: '3.3',
    badgeColor: C.badgeGreen,
    tint: '#EAF4FF',
    barcode: '8901262010023',
    fallbackImageUrl: 'https://images.openfoodfacts.org/images/products/890/126/201/0023/front_en.7.400.jpg',
  },
  {
    id: '3',
    name: 'Yoga Bar High Protein Muesli+',
    size: '400.0g',
    score: '3.6',
    badgeColor: C.badgeGreen,
    tint: '#F3ECFF',
    barcode: '8904335601890',
    fallbackImageUrl: 'https://images.openfoodfacts.org/images/products/890/433/560/1890/front_en.22.400.jpg',
  },
  {
    id: '4',
    name: 'Cadbury Dairy Milk',
    size: '50.0g',
    score: '2.1',
    badgeColor: C.badgeAmber,
    tint: '#FEF5E4',
    barcode: '8901233030548',
    fallbackImageUrl: 'https://images.openfoodfacts.org/images/products/890/123/303/0548/front_en.16.400.jpg',
  },
];

const POPULAR_SNACKS: FeaturedProduct[] = [
  {
    id: '5',
    name: 'MyFitness Peanut Butter',
    size: '510.0g',
    score: '4.2',
    badgeColor: C.badgeGreen,
    tint: '#ECFDF3',
    barcode: '8904327600924',
    fallbackImageUrl: 'https://images.openfoodfacts.org/images/products/890/432/760/0924/front_fr.3.400.jpg',
  },
  {
    id: '6',
    name: 'Sundrop Peanut Butter',
    size: '462.0g',
    score: '3.9',
    badgeColor: C.badgeGreen,
    tint: '#F0F9FF',
    barcode: '8901512141804',
    fallbackImageUrl: 'https://images.openfoodfacts.org/images/products/890/151/214/1804/front_en.3.400.jpg',
  },
  {
    id: '7',
    name: 'Maggi 2-Minute Masala Noodles',
    size: '70.0g',
    score: '1.9',
    badgeColor: C.badgeAmber,
    tint: '#FFF7ED',
    barcode: '8901058851298',
    fallbackImageUrl: 'https://images.openfoodfacts.org/images/products/890/105/885/1298/front_en.31.400.jpg',
  },
];

export default function HomeScreen() {
  const router = useRouter();
  const { user, token } = useAuth();

  const [health, setHealth] = useState<HealthCheckResponse | null>(null);
  const [healthLoading, setHealthLoading] = useState(true);
  const [showStatus, setShowStatus] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [nutritionProfile, setNutritionProfile] = useState<NutritionProfilePayload | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [productImages, setProductImages] = useState<Record<string, string>>({});
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  useEffect(() => {
    (async () => {
      const r = await checkBackendHealth();
      if (r.success && r.data) setHealth(r.data);
      setHealthLoading(false);
    })();
  }, []);

  // Load cached featured product photos immediately, then refresh from backend/Neon DB
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const cachedJson = await AsyncStorage.getItem(FEATURED_IMAGE_CACHE_KEY);
        if (cachedJson && !cancelled) {
          setProductImages(JSON.parse(cachedJson));
        }
      } catch {
        // Ignore cache read error
      }

      const allFeatured = [...TOP_SCANNED_FOOD, ...POPULAR_SNACKS];
      const results = await Promise.allSettled(
        allFeatured.map((item) => fetchProductByBarcode(item.barcode))
      );

      if (cancelled) return;
      const nextImages: Record<string, string> = {};
      results.forEach((res, idx) => {
        const item = allFeatured[idx];
        const dbImg =
          res.status === 'fulfilled' && res.value.success && res.value.product?.image_url
            ? res.value.product.image_url
            : null;
        if (dbImg) {
          nextImages[item.barcode] = dbImg;
        } else if (item.fallbackImageUrl) {
          nextImages[item.barcode] = item.fallbackImageUrl;
        }
      });

      setProductImages((prev) => {
        const merged = { ...prev, ...nextImages };
        AsyncStorage.setItem(FEATURED_IMAGE_CACHE_KEY, JSON.stringify(merged)).catch(() => {});
        return merged;
      });
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const loadUserNutritionProfile = useCallback(async () => {
    const fallback = (user?.nutritional_preferences as any)?.survey_answers;
    if (token && !token.startsWith('demo_token_')) {
      setProfileLoading(true);
      const res = await fetchNutritionProfile(token);
      setProfileLoading(false);
      if (res.success && res.data) {
        setNutritionProfile({
          primary_goal: res.data.primary_goal,
          food_priority: res.data.food_priority,
          nutritional_focus: res.data.nutritional_focus,
          sugar_importance: res.data.sugar_importance,
          activity_level: res.data.activity_level,
        });
        return;
      }
    }
    if (fallback) {
      setNutritionProfile(fallback);
    }
  }, [token, user]);

  useFocusEffect(
    useCallback(() => {
      loadUserNutritionProfile();
    }, [loadUserNutritionProfile])
  );

  const prefName = (user?.nutritional_preferences as any)?.preferred_name?.trim();
  const rawName = prefName || user?.email?.split('@')[0] || 'There';
  const displayName = prefName ? rawName : rawName.charAt(0).toUpperCase() + rawName.slice(1);
  const apiOnline = !!health;
  const dbOk = health?.database?.status === 'connected';

  const handleSearchSubmit = () => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      router.push('/categories');
      return;
    }
    if (/^\d{6,14}$/.test(trimmed)) {
      router.push({ pathname: '/product/analysis', params: { barcode: trimmed } });
    } else {
      router.push({ pathname: '/categories', params: { q: trimmed } });
    }
  };

  const openFeaturedProduct = (item: FeaturedProduct) => {
    router.push({
      pathname: '/product/analysis',
      params: { barcode: item.barcode },
    });
  };

  return (
    <View style={styles.root}>
      <StatusBar barStyle="dark-content" />
      <SafeAreaView style={styles.safeTop} edges={['top']}>
        {/* ── Top Lavender Header ─────────────────────────────────── */}
        <View style={styles.header}>
          <View style={styles.headerTextCol}>
            <Text style={styles.greetingText} numberOfLines={1}>
              Hi {displayName},
            </Text>
            <Text style={styles.subtitleText}>
              {getPersonalizedSubtitle(nutritionProfile)}
            </Text>
          </View>

          {/* Badged Avatar */}
          <TouchableOpacity
            onPress={() => router.push('/(tabs)/profile')}
            onLongPress={() => setShowStatus(!showStatus)}
            activeOpacity={0.85}
            style={styles.avatarWrap}
          >
            <View style={styles.tierPill}>
              <Text style={styles.tierPillText}>Basic</Text>
            </View>
            <View style={styles.avatarCircle}>
              <Text style={styles.avatarLetter}>
                {displayName.charAt(0).toUpperCase()}
              </Text>
            </View>
            <View style={styles.countPill}>
              <Text style={styles.countNumber}>5</Text>
              <View
                style={[
                  styles.countDot,
                  { backgroundColor: apiOnline ? C.purpleText : '#D95C52' },
                ]}
              />
            </View>
          </TouchableOpacity>
        </View>
      </SafeAreaView>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* ── Curved Purple Search Banner ─────────────────────────── */}
        <LinearGradient
          colors={[C.purpleDark, C.purpleLight]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.searchBanner}
        >
          <View style={styles.searchPill}>
            <View style={{ marginRight: 10 }}>
              <SearchIcon size={18} color={C.purpleText} />
            </View>
            <TextInput
              style={styles.searchInput}
              value={searchQuery}
              onChangeText={setSearchQuery}
              onSubmitEditing={handleSearchSubmit}
              placeholder="Search to find what fits you"
              placeholderTextColor={C.textMuted}
              returnKeyType="search"
            />
          </View>
        </LinearGradient>

        {/* Optional Status Drawer (long-press avatar to inspect) */}
        {showStatus && (
          <View style={styles.statusCard}>
            {healthLoading ? (
              <ActivityIndicator color={C.purpleText} size="small" />
            ) : (
              <View style={styles.statusRow}>
                <View style={[styles.statusPill, { backgroundColor: apiOnline ? '#E6F4EA' : '#FCEAE8' }]}>
                  <Text style={[styles.statusPillText, { color: apiOnline ? '#1E7E34' : '#C62828' }]}>
                    {apiOnline ? '● API Online' : '● API Offline'}
                  </Text>
                </View>
                <View style={[styles.statusPill, { backgroundColor: dbOk ? '#E6F4EA' : '#FFF4DD' }]}>
                  <Text style={[styles.statusPillText, { color: dbOk ? '#1E7E34' : '#B7791F' }]}>
                    {dbOk ? '● DB Connected' : '● File Store Mode'}
                  </Text>
                </View>
              </View>
            )}
          </View>
        )}

        {/* ── 2-Column Bento Feature Cards ────────────────────────── */}
        <View style={styles.bentoRow}>
          <TouchableOpacity
            style={[styles.bentoCard, { backgroundColor: C.bentoPurple }]}
            onPress={() => router.push('/(tabs)/scanner')}
            activeOpacity={0.85}
          >
            <View>
              <Text style={styles.bentoTitle}>Scan a Product</Text>
              <Text style={styles.bentoSub}>Know what you're buying.</Text>
            </View>
            <View style={styles.bentoGraphicWrap}>
              <View style={styles.miniScanFrame}>
                <View style={[styles.mCorner, styles.mTL]} />
                <View style={[styles.mCorner, styles.mTR]} />
                <View style={[styles.mCorner, styles.mBL]} />
                <View style={[styles.mCorner, styles.mBR]} />
                <View style={styles.miniBars}>
                  <View style={styles.mBar} />
                  <View style={[styles.mBar, { width: 3 }]} />
                  <View style={styles.mBar} />
                  <View style={[styles.mBar, { width: 2.5 }]} />
                  <View style={styles.mBar} />
                </View>
              </View>
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.bentoCard, { backgroundColor: C.bentoCream }]}
            onPress={() => router.push('/ai-chat')}
            activeOpacity={0.85}
          >
            <View>
              <Text style={styles.bentoTitle}>Ask NutriLens AI</Text>
              <Text style={styles.bentoSub}>Scan, Ask, Understand.</Text>
            </View>
            <View style={styles.bentoGraphicWrap}>
              <View style={styles.aiGiftBadge}>
                <SparkleIcon size={22} color={C.purpleText} />
              </View>
            </View>
          </TouchableOpacity>
        </View>

        {/* ── Personalized Nutrition Overview Card ────────────────── */}
        <View style={styles.profileOverviewCard}>
          <View style={styles.profileOverviewHeader}>
            <View>
              <Text style={styles.profileOverviewTitle}>Your Nutrition Profile</Text>
              <Text style={styles.profileOverviewSub}>
                {nutritionProfile
                  ? 'Product scans adapt to your saved goals'
                  : 'Personalise your scan highlights'}
              </Text>
            </View>
            <TouchableOpacity
              style={styles.editPrefsBtn}
              onPress={() => router.push({ pathname: '/onboarding/survey', params: { mode: 'edit' } })}
            >
              <Text style={styles.editPrefsBtnText}>
                {nutritionProfile ? 'Edit' : 'Set Up'}
              </Text>
            </TouchableOpacity>
          </View>

          {profileLoading ? (
            <ActivityIndicator color={C.purpleText} size="small" style={{ marginVertical: 10 }} />
          ) : nutritionProfile ? (
            <View style={styles.prefGrid}>
              <View style={styles.prefPill}>
                <Text style={styles.prefPillLabel}>Goal</Text>
                <Text style={styles.prefPillValue}>{nutritionProfile.primary_goal}</Text>
              </View>
              <View style={styles.prefPill}>
                <Text style={styles.prefPillLabel}>Priority</Text>
                <Text style={styles.prefPillValue}>{nutritionProfile.food_priority}</Text>
              </View>
              <View style={styles.prefPill}>
                <Text style={styles.prefPillLabel}>Focus</Text>
                <Text style={styles.prefPillValue}>{nutritionProfile.nutritional_focus}</Text>
              </View>
              <View style={styles.prefPill}>
                <Text style={styles.prefPillLabel}>Activity</Text>
                <Text style={styles.prefPillValue}>{nutritionProfile.activity_level}</Text>
              </View>
            </View>
          ) : (
            <TouchableOpacity
              style={styles.setupBannerBtn}
              onPress={() => router.push('/onboarding/survey')}
            >
              <Text style={styles.setupBannerBtnText}>
                Complete 1-Minute Nutrition Survey →
              </Text>
            </TouchableOpacity>
          )}
        </View>

        {/* ── 3-Column Quick Category Tiles ───────────────────────── */}
        <View style={styles.catRow}>
          <TouchableOpacity
            style={[styles.catTile, { backgroundColor: C.catPeach }]}
            onPress={() => router.push('/categories')}
            activeOpacity={0.85}
          >
            <View style={styles.catIconWrap}>
              <FoodIcon size={22} color="#B8563E" />
            </View>
            <Text style={styles.catLabel}>Food</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.catTile, { backgroundColor: C.catPink }]}
            onPress={() => router.push('/rewards')}
            activeOpacity={0.85}
          >
            <View style={styles.catIconWrap}>
              <RewardsTrophyIcon size={22} color={C.purpleText} />
            </View>
            <Text style={styles.catLabel}>My Rewards</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.catTile, { backgroundColor: C.catBlue }]}
            onPress={() => router.push('/product/compare')}
            activeOpacity={0.85}
          >
            <View style={styles.catIconWrap}>
              <CompareIcon size={22} color="#3B5EC2" />
            </View>
            <Text style={styles.catLabel}>Compare</Text>
          </TouchableOpacity>
        </View>

        {/* ── Top Scanned Food Carousel ───────────────────────────── */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Top Scanned Food</Text>
          <TouchableOpacity onPress={() => router.push('/categories')}>
            <Text style={styles.viewAll}>View All</Text>
          </TouchableOpacity>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.carouselContainer}
        >
          {TOP_SCANNED_FOOD.map((item) => {
            const imgUri = productImages[item.barcode] || item.fallbackImageUrl;
            const showImage = Boolean(imgUri) && !failedImages[item.barcode];
            return (
              <TouchableOpacity
                key={item.id}
                style={styles.productCard}
                onPress={() => openFeaturedProduct(item)}
                activeOpacity={0.85}
              >
                <View style={styles.productImageBox}>
                  {showImage ? (
                    <Image
                      source={{ uri: imgUri }}
                      style={styles.productRealImage}
                      resizeMode="contain"
                      onError={() =>
                        setFailedImages((prev) => ({ ...prev, [item.barcode]: true }))
                      }
                    />
                  ) : (
                    <View style={[styles.productArtCircle, { backgroundColor: item.tint }]}>
                      <LeafIcon size={26} color={C.purpleText} />
                    </View>
                  )}
                  <View style={[styles.scoreBadge, { backgroundColor: item.badgeColor }]}>
                    <Text style={styles.scoreBadgeText}>{item.score}</Text>
                  </View>
                </View>
                <Text style={styles.productName} numberOfLines={2}>
                  {item.name}
                </Text>
                <Text style={styles.productSize}>{item.size}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* ── Popular Healthy Picks Carousel ──────────────────────── */}
        <View style={[styles.sectionHeader, { marginTop: 22 }]}>
          <Text style={styles.sectionTitle}>Healthy Picks</Text>
          <TouchableOpacity onPress={() => router.push('/ai-chat')}>
            <Text style={styles.viewAll}>Ask AI</Text>
          </TouchableOpacity>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.carouselContainer}
        >
          {POPULAR_SNACKS.map((item) => {
            const imgUri = productImages[item.barcode] || item.fallbackImageUrl;
            const showImage = Boolean(imgUri) && !failedImages[item.barcode];
            return (
              <TouchableOpacity
                key={item.id}
                style={styles.productCard}
                onPress={() => openFeaturedProduct(item)}
                activeOpacity={0.85}
              >
                <View style={styles.productImageBox}>
                  {showImage ? (
                    <Image
                      source={{ uri: imgUri }}
                      style={styles.productRealImage}
                      resizeMode="contain"
                      onError={() =>
                        setFailedImages((prev) => ({ ...prev, [item.barcode]: true }))
                      }
                    />
                  ) : (
                    <View style={[styles.productArtCircle, { backgroundColor: item.tint }]}>
                      <LeafIcon size={26} color={C.purpleText} />
                    </View>
                  )}
                  <View style={[styles.scoreBadge, { backgroundColor: item.badgeColor }]}>
                    <Text style={styles.scoreBadgeText}>{item.score}</Text>
                  </View>
                </View>
                <Text style={styles.productName} numberOfLines={2}>
                  {item.name}
                </Text>
                <Text style={styles.productSize}>{item.size}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        <View style={{ height: 32 }} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: C.pageBg,
  },
  safeTop: {
    backgroundColor: C.headerBg,
  },
  header: {
    backgroundColor: C.headerBg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 16,
  },
  headerTextCol: {
    flex: 1,
    paddingRight: 12,
  },
  greetingText: {
    fontSize: 24,
    fontWeight: '800',
    color: C.textPrimary,
    letterSpacing: -0.4,
  },
  subtitleText: {
    fontSize: 15,
    fontWeight: '500',
    color: '#2A2A35',
    marginTop: 4,
  },
  avatarWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  tierPill: {
    backgroundColor: '#E5D8F8',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    marginBottom: -8,
    zIndex: 2,
  },
  tierPillText: {
    fontSize: 10,
    fontWeight: '700',
    color: C.purpleText,
  },
  avatarCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#D6C4F2',
    borderWidth: 2,
    borderColor: C.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarLetter: {
    fontSize: 22,
    fontWeight: '800',
    color: C.purpleText,
  },
  countPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: C.white,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    marginTop: -10,
    gap: 4,
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.12,
    shadowRadius: 3,
  },
  countNumber: {
    fontSize: 11,
    fontWeight: '700',
    color: C.textPrimary,
  },
  countDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 24,
  },
  searchBanner: {
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 22,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
  },
  searchPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: C.white,
    borderRadius: 999,
    height: 50,
    paddingHorizontal: 18,
    elevation: 3,
    shadowColor: '#2D1458',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.12,
    shadowRadius: 6,
  },
  searchIcon: {
    fontSize: 17,
    marginRight: 10,
  },
  searchInput: {
    flex: 1,
    fontSize: 14.5,
    color: C.textPrimary,
    paddingVertical: 0,
  },
  statusCard: {
    marginHorizontal: 16,
    marginTop: 12,
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#F8F7FC',
    borderWidth: 1,
    borderColor: C.border,
  },
  statusRow: {
    flexDirection: 'row',
    gap: 8,
  },
  statusPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  statusPillText: {
    fontSize: 12,
    fontWeight: '600',
  },
  bentoRow: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    marginTop: 18,
    gap: 12,
  },
  bentoCard: {
    flex: 1,
    borderRadius: 16,
    padding: 16,
    minHeight: 132,
    justifyContent: 'space-between',
  },
  bentoTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: C.textPrimary,
  },
  bentoSub: {
    fontSize: 12,
    color: C.textSecondary,
    marginTop: 4,
    lineHeight: 16,
  },
  bentoGraphicWrap: {
    alignItems: 'flex-end',
    marginTop: 10,
  },
  miniScanFrame: {
    width: 44,
    height: 36,
    justifyContent: 'center',
    alignItems: 'center',
  },
  mCorner: {
    position: 'absolute',
    width: 10,
    height: 10,
    borderColor: '#7B46C1',
  },
  mTL: { top: 0, left: 0, borderTopWidth: 2.5, borderLeftWidth: 2.5, borderTopLeftRadius: 3 },
  mTR: { top: 0, right: 0, borderTopWidth: 2.5, borderRightWidth: 2.5, borderTopRightRadius: 3 },
  mBL: { bottom: 0, left: 0, borderBottomWidth: 2.5, borderLeftWidth: 2.5, borderBottomLeftRadius: 3 },
  mBR: { bottom: 0, right: 0, borderBottomWidth: 2.5, borderRightWidth: 2.5, borderBottomRightRadius: 3 },
  miniBars: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2.5,
  },
  mBar: {
    width: 1.8,
    height: 18,
    backgroundColor: '#7B46C1',
    borderRadius: 1,
  },
  aiGiftBadge: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: '#EFE4FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  catIconWrap: {
    marginBottom: 6,
  },
  aiGiftEmoji: {
    fontSize: 22,
  },
  catRow: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    marginTop: 14,
    gap: 10,
  },
  catTile: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  catEmoji: {
    fontSize: 22,
    marginBottom: 4,
  },
  catLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: C.textPrimary,
    textAlign: 'center',
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    marginTop: 24,
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: C.textPrimary,
    letterSpacing: -0.3,
  },
  viewAll: {
    fontSize: 14,
    fontWeight: '700',
    color: C.purpleText,
  },
  carouselContainer: {
    paddingHorizontal: 16,
    gap: 12,
  },
  productCard: {
    width: 128,
  },
  productImageBox: {
    width: 128,
    height: 128,
    borderRadius: 16,
    backgroundColor: C.white,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 5,
    marginBottom: 8,
  },
  productArtCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  productRealImage: {
    width: 102,
    height: 102,
    borderRadius: 10,
  },
  productEmoji: {
    fontSize: 36,
  },
  scoreBadge: {
    position: 'absolute',
    top: 8,
    right: 8,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
  },
  scoreBadgeText: {
    color: C.white,
    fontSize: 12,
    fontWeight: '700',
  },
  productName: {
    fontSize: 13,
    fontWeight: '600',
    color: C.textPrimary,
    lineHeight: 17,
  },
  productSize: {
    fontSize: 12,
    color: C.textMuted,
    marginTop: 3,
  },
  profileOverviewCard: {
    marginHorizontal: 16,
    marginTop: 16,
    backgroundColor: '#F8F6FC',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E8E2F4',
  },
  profileOverviewHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  profileOverviewTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: C.textPrimary,
  },
  profileOverviewSub: {
    fontSize: 12,
    color: C.textSecondary,
    marginTop: 2,
  },
  editPrefsBtn: {
    backgroundColor: '#EFE8FA',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  editPrefsBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: C.purpleText,
  },
  prefGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  prefPill: {
    width: '48%',
    backgroundColor: C.white,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: C.border,
  },
  prefPillLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    color: C.textMuted,
    textTransform: 'uppercase',
  },
  prefPillValue: {
    fontSize: 12.5,
    fontWeight: '700',
    color: C.textPrimary,
    marginTop: 2,
  },
  setupBannerBtn: {
    backgroundColor: C.purpleDark,
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: 'center',
  },
  setupBannerBtnText: {
    color: C.white,
    fontSize: 13,
    fontWeight: '700',
  },
});
