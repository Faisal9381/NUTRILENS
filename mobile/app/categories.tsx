/**
 * NutriLens — Food Categories & Live Government-Verified Search Screen
 *
 * Queries `/api/v1/products/search` backed by SQL database + USDA FoodData Central.
 */
import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { searchProducts } from '../src/services/apiClient';
import { Product } from '../src/types/product';

const C = {
  bg: '#F8F7FC',
  white: '#FFFFFF',
  purple: '#5B3491',
  lavender: '#EFE8FA',
  textPrimary: '#16161E',
  textSecondary: '#646778',
  border: '#E8E6F0',
  green: '#32B744',
};

const FOOD_CATEGORIES = [
  { id: 'Biscuits', label: 'Biscuits', emoji: '🍪' },
  { id: 'Breakfast & Spreads', label: 'Breakfast &\nSpreads', emoji: '🥣' },
  { id: 'Chocolates & Desserts', label: 'Chocolates &\nDesserts', emoji: '🍫' },
  { id: 'Cold Drinks & Juices', label: 'Cold Drinks\n& Juices', emoji: '🥤' },
  { id: 'Dairy, Bread & Eggs', label: 'Dairy, Bread\n& Eggs', emoji: '🥛' },
  { id: 'Instant Foods', label: 'Instant\nFoods', emoji: '🍜' },
  { id: 'Munchies', label: 'Munchies', emoji: '🍿' },
  { id: 'Cakes & Bakes', label: 'Cakes &\nBakes', emoji: '🧁' },
];

export default function CategoriesScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ q?: string; category?: string }>();

  const [query, setQuery] = useState(params.q || '');
  const [selectedCat, setSelectedCat] = useState<string | null>(params.category || null);
  const [results, setResults] = useState<Product[]>([]);
  const [loading, setLoading] = useState(false);

  const runSearch = async (qStr?: string, catStr?: string | null) => {
    setLoading(true);
    const res = await searchProducts(qStr, catStr || undefined);
    if (res.success && res.data) {
      setResults(res.data);
    }
    setLoading(false);
  };

  useEffect(() => {
    runSearch(params.q, params.category || null);
  }, []);

  const handleCategoryPress = (catId: string) => {
    const next = selectedCat === catId ? null : catId;
    setSelectedCat(next);
    runSearch(query, next);
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Text style={styles.backText}>←</Text>
        </TouchableOpacity>
        <Text style={styles.topTitle}>Categories & Search</Text>
        <View style={{ width: 32 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Live Search Box */}
        <View style={styles.searchBox}>
          <Text style={styles.searchIcon}>🔍</Text>
          <TextInput
            style={styles.searchInput}
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={() => runSearch(query, selectedCat)}
            placeholder="Search verified food or USDA database..."
            placeholderTextColor="#8E92A4"
            returnKeyType="search"
          />
          {query.length > 0 && (
            <TouchableOpacity
              onPress={() => {
                setQuery('');
                runSearch('', selectedCat);
              }}
            >
              <Text style={styles.clearBtn}>✕</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Food Category Grid */}
        <View style={styles.catCard}>
          <Text style={styles.sectionHeading}>Food</Text>
          <View style={styles.grid}>
            {FOOD_CATEGORIES.map((cat) => {
              const active = selectedCat === cat.id;
              return (
                <TouchableOpacity
                  key={cat.id}
                  style={styles.gridItem}
                  onPress={() => handleCategoryPress(cat.id)}
                >
                  <View style={[styles.gridIconBox, active && styles.gridIconBoxActive]}>
                    <Text style={styles.gridEmoji}>{cat.emoji}</Text>
                  </View>
                  <Text style={[styles.gridLabel, active && styles.gridLabelActive]}>
                    {cat.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Verified Database Results */}
        <Text style={styles.resultsTitle}>
          {selectedCat ? `${selectedCat} (Verified)` : 'Verified Products Database'}
        </Text>

        {loading ? (
          <ActivityIndicator color={C.purple} style={{ marginTop: 20 }} />
        ) : results.length === 0 ? (
          <Text style={styles.emptyText}>No matching products found. Try another search term.</Text>
        ) : (
          results.map((item) => (
            <TouchableOpacity
              key={item.barcode}
              style={styles.resultCard}
              onPress={() =>
                router.push({ pathname: '/product/analysis', params: { barcode: item.barcode } })
              }
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.resultName}>{item.product_name || item.barcode}</Text>
                <Text style={styles.resultSub}>
                  {item.brand || 'Verified'} • {item.serving_size || '100g'} •{' '}
                  {item.nutrients_per_100g?.energy_kcal ?? '—'} kcal
                </Text>
                <Text style={styles.sourceTag}>
                  ✓ {item.source?.replace(/_/g, ' ').toUpperCase()}
                </Text>
              </View>
              <Text style={styles.arrow}>›</Text>
            </TouchableOpacity>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.bg },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: C.white,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
  },
  backBtn: { width: 32, height: 32, justifyContent: 'center' },
  backText: { fontSize: 22, color: C.textPrimary },
  topTitle: { fontSize: 18, fontWeight: '800', color: C.textPrimary },
  content: { padding: 16, paddingBottom: 40 },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: C.white,
    borderRadius: 999,
    paddingHorizontal: 16,
    height: 46,
    borderWidth: 1,
    borderColor: C.border,
    marginBottom: 16,
  },
  searchIcon: { fontSize: 16, marginRight: 8 },
  searchInput: { flex: 1, fontSize: 14, color: C.textPrimary },
  clearBtn: { fontSize: 15, color: C.textSecondary, paddingHorizontal: 6 },
  catCard: {
    backgroundColor: C.lavender,
    borderRadius: 18,
    padding: 16,
    marginBottom: 18,
  },
  sectionHeading: { fontSize: 16, fontWeight: '800', color: C.textPrimary, marginBottom: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 10 },
  gridItem: { width: '22%', alignItems: 'center', marginBottom: 8 },
  gridIconBox: {
    width: 66,
    height: 66,
    borderRadius: 16,
    backgroundColor: C.white,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  gridIconBoxActive: { borderWidth: 2, borderColor: C.purple },
  gridEmoji: { fontSize: 28 },
  gridLabel: { fontSize: 11, fontWeight: '600', color: C.textPrimary, textAlign: 'center' },
  gridLabelActive: { color: C.purple, fontWeight: '800' },
  resultsTitle: { fontSize: 16, fontWeight: '800', color: C.textPrimary, marginBottom: 10 },
  emptyText: { textAlign: 'center', color: C.textSecondary, marginTop: 20 },
  resultCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: C.white,
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: C.border,
  },
  resultName: { fontSize: 14.5, fontWeight: '700', color: C.textPrimary },
  resultSub: { fontSize: 12, color: C.textSecondary, marginTop: 3 },
  sourceTag: { fontSize: 10.5, fontWeight: '700', color: C.green, marginTop: 4 },
  arrow: { fontSize: 22, color: C.textSecondary, marginLeft: 8 },
});
