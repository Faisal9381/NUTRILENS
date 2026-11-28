import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Modal,
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Alert,
} from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { Colors, Typography, Spacing, Radius, Shadows } from '../../src/constants/theme';
import { CompareIcon, SparkleIcon, CameraIcon, GalleryIcon } from '../../src/components/NutriIcons';
import { Product } from '../../src/types/product';
import { ProductAIComparison } from '../../src/types/ai';
import {
  searchProducts,
  fetchProductByBarcode,
  calculateNutritionScore,
  fetchAIComparison,
  fetchNutritionProfile,
  uploadLabelImage,
  NutritionProfilePayload,
} from '../../src/services/apiClient';
import { calculatePersonalizedMatchScore } from '../../src/services/personalizationEngine';
import { useAuth } from '../../src/context/AuthContextProvider';

interface ScoredProduct {
  product: Product;
  score: number | null;
  grade: string | null;
}

interface NutrientRowDef {
  key: string;
  label: string;
  unit: string;
  better: 'higher' | 'lower' | 'neutral';
  isSodium?: boolean;
}

const NUTRIENT_ROWS: NutrientRowDef[] = [
  { key: 'energy_kcal', label: 'Calories', unit: 'kcal', better: 'lower' },
  { key: 'proteins', label: 'Protein', unit: 'g', better: 'higher' },
  { key: 'carbohydrates', label: 'Carbs', unit: 'g', better: 'neutral' },
  { key: 'sugars', label: 'Total Sugar', unit: 'g', better: 'lower' },
  { key: 'added_sugars', label: 'Added Sugar', unit: 'g', better: 'lower' },
  { key: 'fat', label: 'Total Fat', unit: 'g', better: 'lower' },
  { key: 'saturated_fat', label: 'Sat. Fat', unit: 'g', better: 'lower' },
  { key: 'fiber', label: 'Dietary Fibre', unit: 'g', better: 'higher' },
  { key: 'sodium', label: 'Sodium', unit: 'mg', better: 'lower', isSodium: true },
];

const QUICK_BARCODES = [
  { label: 'Amul Taaza Milk', barcode: '8901262010023' },
  { label: 'Yoga Bar Oats', barcode: '8906097750014' },
  { label: 'Diet Coke', barcode: '5449000131805' },
];

function normalizeValue(product: Product, row: NutrientRowDef): number | null {
  const raw = product.nutrients_per_100g?.[row.key];
  if (raw === null || raw === undefined || Number.isNaN(Number(raw))) return null;
  const num = Number(raw);
  if (row.isSodium && num > 0 && num < 10) {
    return Math.round(num * 1000);
  }
  return Math.round(num * 10) / 10;
}

export default function CompareProductsScreen() {
  const { barcodeA, barcodeB } = useLocalSearchParams<{
    barcodeA?: string;
    barcodeB?: string;
  }>();
  const { token } = useAuth();

  const [profile, setProfile] = useState<NutritionProfilePayload | null>(null);
  const [slotA, setSlotA] = useState<ScoredProduct | null>(null);
  const [slotB, setSlotB] = useState<ScoredProduct | null>(null);
  const [loadingSlot, setLoadingSlot] = useState<'A' | 'B' | null>(null);

  const [aiComparison, setAiComparison] = useState<ProductAIComparison | null>(null);
  const [aiLoading, setAiLoading] = useState(false);

  // Picker modal state
  const [pickerSlot, setPickerSlot] = useState<'A' | 'B' | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Product[]>([]);
  const [searching, setSearching] = useState(false);
  const [pickerError, setPickerError] = useState<string | null>(null);

  // Scan & Upload state for comparison
  const [scanSlot, setScanSlot] = useState<'A' | 'B' | null>(null);
  const [scanLocked, setScanLocked] = useState(false);
  const [galleryBusy, setGalleryBusy] = useState(false);
  const [permission, requestPermission] = useCameraPermissions();

  useEffect(() => {
    if (token) {
      fetchNutritionProfile(token).then((res) => {
        if (res.success && res.data) setProfile(res.data);
      });
    }
  }, [token]);

  const assignProductToSlot = useCallback(async (slot: 'A' | 'B', product: Product) => {
    setLoadingSlot(slot);
    setAiComparison(null);
    const isBeverage = (product.categories || '').toLowerCase().includes('beverage') ||
      (product.categories || '').toLowerCase().includes('drink') ||
      (product.categories || '').toLowerCase().includes('milk');

    const scoreRes = await calculateNutritionScore(product.nutrients_per_100g || {}, isBeverage);
    const scored: ScoredProduct = {
      product,
      score: scoreRes.success && scoreRes.data ? scoreRes.data.score : null,
      grade: scoreRes.success && scoreRes.data ? scoreRes.data.grade : null,
    };

    if (slot === 'A') setSlotA(scored);
    else setSlotB(scored);
    setLoadingSlot(null);
  }, []);

  const loadByBarcode = useCallback(async (slot: 'A' | 'B', code: string) => {
    setLoadingSlot(slot);
    setPickerError(null);
    const res = await fetchProductByBarcode(code.trim());
    if (res.success && res.product) {
      await assignProductToSlot(slot, res.product);
      setPickerSlot(null);
    } else {
      setLoadingSlot(null);
      setPickerError(res.error || 'Product not found for this barcode.');
    }
  }, [assignProductToSlot]);

  useEffect(() => {
    if (barcodeA) loadByBarcode('A', String(barcodeA));
    if (barcodeB) loadByBarcode('B', String(barcodeB));
  }, [barcodeA, barcodeB, loadByBarcode]);

  // Trigger AI comparison automatically when both products are chosen
  useEffect(() => {
    if (!slotA || !slotB) return;
    let cancelled = false;
    setAiLoading(true);
    fetchAIComparison(
      slotA.product,
      slotA.score,
      slotA.grade,
      slotB.product,
      slotB.score,
      slotB.grade
    ).then((res) => {
      if (cancelled) return;
      if (res.success && res.data) setAiComparison(res.data);
      setAiLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [slotA, slotB]);

  const openPicker = async (slot: 'A' | 'B') => {
    setPickerSlot(slot);
    setSearchQuery('');
    setPickerError(null);
    setSearching(true);
    const res = await searchProducts('');
    setSearching(false);
    if (res.success && res.data) {
      setSearchResults(res.data.slice(0, 20));
    } else {
      setSearchResults([]);
    }
  };

  const handleSearch = async () => {
    const q = searchQuery.trim();
    setPickerError(null);
    // If numeric barcode (8-14 digits), support direct lookup
    if (/^\d{8,14}$/.test(q) && pickerSlot) {
      await loadByBarcode(pickerSlot, q);
      return;
    }
    setSearching(true);
    const res = await searchProducts(q);
    setSearching(false);
    if (res.success && res.data) {
      setSearchResults(res.data.slice(0, 25));
      if (res.data.length === 0) {
        setPickerError('No matching products found. Try another name or barcode.');
      }
    } else {
      setPickerError(res.error || 'Search failed.');
    }
  };

  const handleSwap = () => {
    const prevA = slotA;
    setSlotA(slotB);
    setSlotB(prevA);
  };

  const openScannerForSlot = async (slot: 'A' | 'B') => {
    if (!permission?.granted) {
      const perm = await requestPermission();
      if (!perm.granted) {
        Alert.alert('Camera Permission', 'Please allow camera access to scan barcodes.');
        return;
      }
    }
    setPickerSlot(null);
    setScanLocked(false);
    setScanSlot(slot);
  };

  const handleCompareBarcodeScanned = async ({ data }: { data: string }) => {
    if (scanLocked || !scanSlot) return;
    setScanLocked(true);
    const targetSlot = scanSlot;
    const res = await fetchProductByBarcode(data.trim());
    if (res.success && res.product) {
      setScanSlot(null);
      await assignProductToSlot(targetSlot, res.product);
    } else {
      Alert.alert(
        'Product Not Found',
        res.error || `No product found for barcode ${data}.`,
        [{ text: 'Retry Scan', onPress: () => setScanLocked(false) }, { text: 'Close', onPress: () => setScanSlot(null) }]
      );
    }
  };

  const handleUploadLabelForSlot = async (slot: 'A' | 'B') => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Permission Needed', 'Please allow photo library access to upload a label.');
        return;
      }
      const picked = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: false,
        quality: 0.85,
      });
      if (picked.canceled || !picked.assets?.[0]?.uri) return;

      setGalleryBusy(true);
      const ocrRes = await uploadLabelImage(picked.assets[0].uri);
      setGalleryBusy(false);

      if (ocrRes.success && ocrRes.data?.nutrients_per_100g) {
        const parsedProduct: Product = {
          barcode: `ocr-${Date.now()}`,
          product_name: `Uploaded Label (${slot})`,
          brand: 'Gallery OCR',
          categories: 'Packaged Food',
          nutrients_per_100g: ocrRes.data.nutrients_per_100g,
          source: 'gallery_ocr',
          cached: false,
        };
        setPickerSlot(null);
        await assignProductToSlot(slot, parsedProduct);
      } else {
        Alert.alert(
          'Could Not Read Label',
          ocrRes.error || 'No clear nutrition values detected. Try a sharper photo of the nutrition table.'
        );
      }
    } catch (err: any) {
      setGalleryBusy(false);
      Alert.alert('Upload Failed', err?.message || 'Unable to process image.');
    }
  };

  const matchA = slotA
    ? calculatePersonalizedMatchScore(slotA.product.nutrients_per_100g, profile)
    : null;
  const matchB = slotB
    ? calculatePersonalizedMatchScore(slotB.product.nutrients_per_100g, profile)
    : null;

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.subtitle}>
        Pick any two products to compare nutrients per 100g/ml, ratings, and personalized fit.
      </Text>

      {/* Product Selector Row */}
      <View style={styles.selectorRow}>
        <TouchableOpacity
          style={[styles.slotCard, slotA && styles.slotCardFilled]}
          onPress={() => openPicker('A')}
          activeOpacity={0.85}
        >
          <Text style={styles.slotBadge}>PRODUCT A</Text>
          {loadingSlot === 'A' ? (
            <ActivityIndicator color={Colors.primary} style={{ marginVertical: 12 }} />
          ) : slotA ? (
            <>
              <Text style={styles.slotName} numberOfLines={2}>
                {slotA.product.product_name}
              </Text>
              <Text style={styles.slotBrand} numberOfLines={1}>
                {slotA.product.brand || 'Verified Product'}
              </Text>
              <Text style={styles.changeText}>Tap to change</Text>
            </>
          ) : (
            <Text style={styles.slotPlaceholder}>+ Select Product A</Text>
          )}
        </TouchableOpacity>

        <TouchableOpacity style={styles.swapBtn} onPress={handleSwap} activeOpacity={0.7}>
          <Text style={styles.swapBtnText}>⇄</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.slotCard, slotB && styles.slotCardFilled]}
          onPress={() => openPicker('B')}
          activeOpacity={0.85}
        >
          <Text style={[styles.slotBadge, { color: '#69359C' }]}>PRODUCT B</Text>
          {loadingSlot === 'B' ? (
            <ActivityIndicator color={Colors.primary} style={{ marginVertical: 12 }} />
          ) : slotB ? (
            <>
              <Text style={styles.slotName} numberOfLines={2}>
                {slotB.product.product_name}
              </Text>
              <Text style={styles.slotBrand} numberOfLines={1}>
                {slotB.product.brand || 'Verified Product'}
              </Text>
              <Text style={styles.changeText}>Tap to change</Text>
            </>
          ) : (
            <Text style={styles.slotPlaceholder}>+ Select Product B</Text>
          )}
        </TouchableOpacity>
      </View>

      {/* Empty prompt if either slot missing */}
      {(!slotA || !slotB) && (
        <View style={styles.emptyCard}>
          <View style={{ marginBottom: 10 }}>
            <CompareIcon size={36} color="#5E359B" />
          </View>
          <Text style={styles.emptyTitle}>Select Both Products to Compare</Text>
          <Text style={styles.emptyDesc}>
            Search by product name or enter a barcode to compare calories, protein, sugar, sodium,
            and your personalized goal match side by side.
          </Text>
        </View>
      )}

      {/* Comparison Results */}
      {slotA && slotB && (
        <>
          {/* Score Comparison Card */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Ratings Overview</Text>
            <View style={styles.scoreGrid}>
              <View style={styles.scoreCol}>
                <Text style={styles.scoreColLabel} numberOfLines={1}>
                  {slotA.product.product_name}
                </Text>
                <View style={styles.scoreBadgeRow}>
                  <View style={styles.scoreBox}>
                    <Text style={styles.scoreBig}>
                      {slotA.score !== null ? slotA.score.toFixed(1) : 'NR'}
                    </Text>
                    <Text style={styles.scoreCaption}>Objective /5</Text>
                  </View>
                  {matchA && (
                    <View style={[styles.scoreBox, { backgroundColor: '#F3EEFA' }]}>
                      <Text style={[styles.scoreBig, { color: '#5E359B' }]}>
                        {matchA.score.toFixed(1)}
                      </Text>
                      <Text style={styles.scoreCaption}>Match /10</Text>
                    </View>
                  )}
                </View>
              </View>

              <View style={styles.scoreDivider} />

              <View style={styles.scoreCol}>
                <Text style={styles.scoreColLabel} numberOfLines={1}>
                  {slotB.product.product_name}
                </Text>
                <View style={styles.scoreBadgeRow}>
                  <View style={styles.scoreBox}>
                    <Text style={styles.scoreBig}>
                      {slotB.score !== null ? slotB.score.toFixed(1) : 'NR'}
                    </Text>
                    <Text style={styles.scoreCaption}>Objective /5</Text>
                  </View>
                  {matchB && (
                    <View style={[styles.scoreBox, { backgroundColor: '#F3EEFA' }]}>
                      <Text style={[styles.scoreBig, { color: '#5E359B' }]}>
                        {matchB.score.toFixed(1)}
                      </Text>
                      <Text style={styles.scoreCaption}>Match /10</Text>
                    </View>
                  )}
                </View>
              </View>
            </View>
          </View>

          {/* Nutrient-by-Nutrient Side-by-Side Table */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Nutrition Per 100g / 100ml</Text>
            <View style={styles.tableHeader}>
              <Text style={[styles.tableHeaderText, { flex: 1.2 }]}>Nutrient</Text>
              <Text style={[styles.tableHeaderText, { flex: 1, textAlign: 'center' }]} numberOfLines={1}>
                Product A
              </Text>
              <Text style={[styles.tableHeaderText, { flex: 1, textAlign: 'center' }]} numberOfLines={1}>
                Product B
              </Text>
            </View>

            {NUTRIENT_ROWS.map((row, idx) => {
              const valA = normalizeValue(slotA.product, row);
              const valB = normalizeValue(slotB.product, row);

              let winA = false;
              let winB = false;
              if (valA !== null && valB !== null && valA !== valB && row.better !== 'neutral') {
                if (row.better === 'higher') {
                  winA = valA > valB;
                  winB = valB > valA;
                } else {
                  winA = valA < valB;
                  winB = valB < valA;
                }
              }

              return (
                <View
                  key={row.key}
                  style={[styles.tableRow, idx % 2 === 1 && styles.tableRowAlt]}
                >
                  <Text style={[styles.nutrientLabel, { flex: 1.2 }]}>{row.label}</Text>
                  <View style={[styles.valCell, winA && styles.valCellWin]}>
                    <Text style={[styles.valText, winA && styles.valTextWin]}>
                      {valA !== null ? `${valA} ${row.unit}` : '—'}
                    </Text>
                  </View>
                  <View style={[styles.valCell, winB && styles.valCellWin]}>
                    <Text style={[styles.valText, winB && styles.valTextWin]}>
                      {valB !== null ? `${valB} ${row.unit}` : '—'}
                    </Text>
                  </View>
                </View>
              );
            })}
            <Text style={styles.legendText}>Green highlight indicates the healthier value for that nutrient.</Text>
          </View>

          {/* AI Comparison Summary */}
          <View style={styles.card}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: Spacing.sm }}>
              <SparkleIcon size={18} color="#5E359B" />
              <Text style={[styles.cardTitle, { marginBottom: 0 }]}>NutriLens AI Comparison</Text>
            </View>
            {aiLoading ? (
              <View style={styles.aiLoadingRow}>
                <ActivityIndicator color={Colors.primary} size="small" />
                <Text style={styles.aiLoadingText}>Comparing nutrition & ingredients...</Text>
              </View>
            ) : aiComparison ? (
              <View style={{ gap: 10 }}>
                <Text style={styles.aiOverview}>{aiComparison.overview}</Text>
                {aiComparison.product_a_advantages.length > 0 && (
                  <View>
                    <Text style={styles.aiSubhead}>{slotA.product.product_name} Advantages</Text>
                    {aiComparison.product_a_advantages.map((item, i) => (
                      <Text key={i} style={styles.aiBullet}>• {item}</Text>
                    ))}
                  </View>
                )}
                {aiComparison.product_b_advantages.length > 0 && (
                  <View>
                    <Text style={styles.aiSubhead}>{slotB.product.product_name} Advantages</Text>
                    {aiComparison.product_b_advantages.map((item, i) => (
                      <Text key={i} style={styles.aiBullet}>• {item}</Text>
                    ))}
                  </View>
                )}
                <View style={styles.recBox}>
                  <Text style={styles.recTitle}>Recommendation</Text>
                  <Text style={styles.recText}>{aiComparison.recommendation}</Text>
                </View>
              </View>
            ) : (
              <Text style={styles.legendText}>AI summary unavailable right now.</Text>
            )}
          </View>
        </>
      )}

      {/* Product Picker Modal */}
      <Modal
        visible={pickerSlot !== null}
        animationType="slide"
        transparent
        onRequestClose={() => setPickerSlot(null)}
      >
        <KeyboardAvoidingView behavior="padding" style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Select Product {pickerSlot}</Text>
              <TouchableOpacity onPress={() => setPickerSlot(null)}>
                <Text style={styles.modalClose}>✕</Text>
              </TouchableOpacity>
            </View>

            {/* Scan & Upload Actions for Compare */}
            <View style={styles.modalActionRow}>
              <TouchableOpacity
                style={styles.modalActionBtn}
                onPress={() => pickerSlot && openScannerForSlot(pickerSlot)}
                activeOpacity={0.85}
              >
                <CameraIcon size={17} color={Colors.primaryDark} />
                <Text style={styles.modalActionText}>Scan Barcode</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalActionBtn, styles.modalActionBtnAlt]}
                onPress={() => pickerSlot && handleUploadLabelForSlot(pickerSlot)}
                disabled={galleryBusy}
                activeOpacity={0.85}
              >
                {galleryBusy ? (
                  <ActivityIndicator size="small" color="#5E359B" />
                ) : (
                  <>
                    <GalleryIcon size={17} color="#5E359B" />
                    <Text style={[styles.modalActionText, { color: '#5E359B' }]}>Upload Label</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>

            <View style={styles.searchBarRow}>
              <TextInput
                style={styles.searchInput}
                placeholder="Search name or enter barcode..."
                placeholderTextColor={Colors.textMuted}
                value={searchQuery}
                onChangeText={setSearchQuery}
                onSubmitEditing={handleSearch}
                returnKeyType="search"
              />
              <TouchableOpacity style={styles.searchBtn} onPress={handleSearch}>
                <Text style={styles.searchBtnText}>Go</Text>
              </TouchableOpacity>
            </View>

            {/* Quick Verified Samples */}
            <View style={styles.quickRow}>
              {QUICK_BARCODES.map((item) => (
                <TouchableOpacity
                  key={item.barcode}
                  style={styles.quickChip}
                  onPress={() => pickerSlot && loadByBarcode(pickerSlot, item.barcode)}
                >
                  <Text style={styles.quickChipText}>{item.label}</Text>
                </TouchableOpacity>
              ))}
            </View>

            {pickerError && <Text style={styles.pickerError}>{pickerError}</Text>}

            {searching ? (
              <ActivityIndicator color={Colors.primary} style={{ marginVertical: 24 }} />
            ) : (
              <FlatList
                data={searchResults}
                keyExtractor={(item, index) => `${item.barcode}-${index}`}
                style={{ maxHeight: 300 }}
                keyboardShouldPersistTaps="handled"
                renderItem={({ item }) => (
                  <TouchableOpacity
                    style={styles.resultRow}
                    onPress={() => {
                      if (pickerSlot) {
                        assignProductToSlot(pickerSlot, item);
                        setPickerSlot(null);
                      }
                    }}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={styles.resultName} numberOfLines={1}>
                        {item.product_name}
                      </Text>
                      <Text style={styles.resultSub} numberOfLines={1}>
                        {item.brand || 'Verified'} • {item.barcode}
                      </Text>
                    </View>
                    <Text style={styles.resultAction}>Select →</Text>
                  </TouchableOpacity>
                )}
                ListEmptyComponent={
                  <Text style={styles.emptyListText}>
                    Type a product name or barcode and tap Go.
                  </Text>
                }
              />
            )}
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Barcode Scanner Modal for Comparison */}
      <Modal
        visible={scanSlot !== null}
        animationType="slide"
        onRequestClose={() => setScanSlot(null)}
      >
        <View style={styles.scannerModalRoot}>
          <View style={styles.scannerModalHeader}>
            <Text style={styles.scannerModalTitle}>Scan Barcode for Product {scanSlot}</Text>
            <TouchableOpacity onPress={() => setScanSlot(null)}>
              <Text style={styles.scannerModalClose}>✕ Close</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.scannerCameraWrap}>
            <CameraView
              style={{ flex: 1 }}
              facing="back"
              onBarcodeScanned={scanLocked ? undefined : handleCompareBarcodeScanned}
            />
            <View style={styles.scannerTargetBox} />
          </View>
          <Text style={styles.scannerHint}>
            Align the product barcode inside the frame to add it to comparison.
          </Text>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  content: {
    padding: Spacing.md,
    paddingBottom: Spacing.xxl,
  },
  subtitle: {
    ...Typography.caption,
    color: Colors.textSecondary,
    marginBottom: Spacing.md,
  },
  selectorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: Spacing.md,
  },
  slotCard: {
    flex: 1,
    backgroundColor: Colors.surface,
    borderRadius: Radius.lg,
    padding: Spacing.sm,
    minHeight: 112,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: Colors.border,
    justifyContent: 'center',
    ...Shadows.small,
  },
  slotCardFilled: {
    borderStyle: 'solid',
    borderColor: Colors.primary,
  },
  slotBadge: {
    fontSize: 10,
    fontWeight: '800',
    color: Colors.primary,
    marginBottom: 4,
    letterSpacing: 0.6,
  },
  slotName: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  slotBrand: {
    fontSize: 11,
    color: Colors.textMuted,
    marginTop: 2,
  },
  changeText: {
    fontSize: 11,
    color: Colors.primary,
    fontWeight: '600',
    marginTop: 6,
  },
  slotPlaceholder: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textSecondary,
    textAlign: 'center',
    marginTop: 8,
  },
  swapBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#F3EEFA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  swapBtnText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#5E359B',
  },
  emptyCard: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.lg,
    padding: Spacing.xl,
    alignItems: 'center',
    marginTop: Spacing.sm,
    ...Shadows.small,
  },
  emptyIcon: {
    fontSize: 36,
    marginBottom: 8,
  },
  emptyTitle: {
    ...Typography.subtitle,
    textAlign: 'center',
    marginBottom: 6,
  },
  emptyDesc: {
    ...Typography.caption,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 18,
  },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.lg,
    padding: Spacing.md,
    marginBottom: Spacing.md,
    ...Shadows.small,
  },
  cardTitle: {
    ...Typography.subtitle,
    marginBottom: Spacing.sm,
  },
  scoreGrid: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  scoreCol: {
    flex: 1,
    alignItems: 'center',
  },
  scoreColLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginBottom: 8,
    textAlign: 'center',
  },
  scoreBadgeRow: {
    flexDirection: 'row',
    gap: 8,
  },
  scoreBox: {
    backgroundColor: '#EAF7ED',
    borderRadius: Radius.md,
    paddingVertical: 8,
    paddingHorizontal: 10,
    alignItems: 'center',
    minWidth: 66,
  },
  scoreBig: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.primaryDark,
  },
  scoreCaption: {
    fontSize: 10,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  scoreDivider: {
    width: 1,
    backgroundColor: Colors.border,
    marginHorizontal: 8,
  },
  tableHeader: {
    flexDirection: 'row',
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  tableHeaderText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  tableRowAlt: {
    backgroundColor: '#FAFAFC',
  },
  nutrientLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  valCell: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 4,
    paddingHorizontal: 4,
    borderRadius: 8,
    marginHorizontal: 2,
  },
  valCellWin: {
    backgroundColor: '#E8F7EE',
  },
  valText: {
    fontSize: 13,
    color: Colors.textSecondary,
    fontWeight: '500',
  },
  valTextWin: {
    color: '#18794E',
    fontWeight: '700',
  },
  legendText: {
    fontSize: 11,
    color: Colors.textMuted,
    marginTop: 8,
  },
  aiLoadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
  },
  aiLoadingText: {
    ...Typography.caption,
    color: Colors.textSecondary,
  },
  aiOverview: {
    fontSize: 13,
    color: Colors.textPrimary,
    lineHeight: 19,
  },
  aiSubhead: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.primaryDark,
    marginBottom: 4,
  },
  aiBullet: {
    fontSize: 13,
    color: Colors.textSecondary,
    lineHeight: 18,
  },
  recBox: {
    backgroundColor: '#F3EEFA',
    borderRadius: Radius.md,
    padding: Spacing.sm,
  },
  recTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#5E359B',
    marginBottom: 2,
  },
  recText: {
    fontSize: 13,
    color: Colors.textPrimary,
    lineHeight: 18,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: Colors.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: Spacing.md,
    paddingBottom: Spacing.xl,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.sm,
  },
  modalTitle: {
    ...Typography.subtitle,
  },
  modalClose: {
    fontSize: 18,
    color: Colors.textMuted,
    padding: 4,
  },
  searchBarRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: Spacing.sm,
  },
  searchInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: Colors.textPrimary,
  },
  searchBtn: {
    backgroundColor: Colors.primary,
    borderRadius: Radius.md,
    paddingHorizontal: 16,
    justifyContent: 'center',
  },
  searchBtnText: {
    color: '#fff',
    fontWeight: '700',
  },
  quickRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: Spacing.sm,
  },
  quickChip: {
    backgroundColor: '#F3EEFA',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  quickChipText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#5E359B',
  },
  pickerError: {
    fontSize: 12,
    color: Colors.error,
    marginBottom: 8,
  },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  resultName: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  resultSub: {
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 2,
  },
  resultAction: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.primary,
    marginLeft: 8,
  },
  emptyListText: {
    textAlign: 'center',
    color: Colors.textMuted,
    paddingVertical: 24,
  },
  modalActionRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: Spacing.sm,
  },
  modalActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: Colors.primaryLight,
    borderRadius: Radius.md,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: Colors.primary,
  },
  modalActionBtnAlt: {
    backgroundColor: '#F3EEFA',
    borderColor: '#5E359B',
  },
  modalActionIcon: {
    fontSize: 15,
  },
  modalActionText: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.primaryDark,
  },
  scannerModalRoot: {
    flex: 1,
    backgroundColor: '#0E1210',
    paddingTop: 48,
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.xl,
  },
  scannerModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  scannerModalTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  scannerModalClose: {
    fontSize: 15,
    fontWeight: '700',
    color: '#A5E8BD',
  },
  scannerCameraWrap: {
    flex: 1,
    borderRadius: Radius.lg,
    overflow: 'hidden',
    position: 'relative',
    justifyContent: 'center',
    alignItems: 'center',
  },
  scannerTargetBox: {
    position: 'absolute',
    width: 240,
    height: 150,
    borderWidth: 2.5,
    borderColor: '#4ADE80',
    borderRadius: 16,
  },
  scannerHint: {
    color: '#D1D5DB',
    textAlign: 'center',
    marginTop: Spacing.md,
    fontSize: 13,
  },
});
