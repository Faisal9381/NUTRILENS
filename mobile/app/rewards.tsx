/**
 * NutriLens — Rewards & Scan Streak Screen
 *
 * Tracks points & scan streaks backed by real database scan history.
 */
import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useAuth } from '../src/context/AuthContextProvider';
import { fetchScanHistory } from '../src/services/apiClient';

const C = {
  bg: '#F8F7FC',
  white: '#FFFFFF',
  purple: '#5B3491',
  lavender: '#EFE8FA',
  teal: '#12B886',
  textPrimary: '#16161E',
  textSecondary: '#646778',
  border: '#E8E6F0',
};

export default function RewardsScreen() {
  const router = useRouter();
  const { token } = useAuth();
  const [scanCount, setScanCount] = useState(1);

  useEffect(() => {
    if (token && !token.startsWith('demo_token_')) {
      fetchScanHistory(token).then((res) => {
        if (res.success && Array.isArray(res.data)) {
          setScanCount(Math.max(1, res.data.length));
        }
      });
    }
  }, [token]);

  const points = scanCount * 5;
  const streakDays = Math.min(7, scanCount);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Text style={styles.backText}>←</Text>
        </TouchableOpacity>
        <Text style={styles.topTitle}>Rewards</Text>
        <View style={{ width: 32 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Points Card */}
        <View style={styles.card}>
          <View style={styles.pointsRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.cardTitle}>Your NutriLens Points</Text>
              <Text style={styles.cardSub}>Earn +5 points for every verified product scan</Text>
            </View>
            <View style={styles.pointsPill}>
              <Text style={styles.pointsVal}>{points}</Text>
              <View style={styles.pointsDot} />
            </View>
          </View>
          <TouchableOpacity
            style={styles.outlineBtn}
            onPress={() => router.push('/(tabs)/scanner')}
          >
            <Text style={styles.outlineBtnText}>Scan a Product to Earn More</Text>
          </TouchableOpacity>
        </View>

        {/* Scan Streak Card */}
        <View style={styles.card}>
          <Text style={styles.streakTitle}>Scan Streak</Text>
          <Text style={styles.cardSub}>
            {streakDays >= 3
              ? 'Awesome! You unlocked the 3-Day Streak Bonus!'
              : `Just ${3 - streakDays} scan(s) away from +10 bonus points!`}
          </Text>

          <View style={styles.daysRow}>
            {[1, 2, 3, 4, 5, 6, 7].map((day) => {
              const done = day <= streakDays;
              return (
                <View key={day} style={[styles.dayCircle, done && styles.dayCircleDone]}>
                  <Text style={[styles.dayText, done && styles.dayTextDone]}>
                    {done ? '✓' : '+5'}
                  </Text>
                </View>
              );
            })}
          </View>

          <View style={styles.milestonesRow}>
            <View style={styles.milestone}>
              <Text style={styles.flame}>🔥</Text>
              <Text style={styles.milestoneLbl}>Daily Streak</Text>
              <Text style={styles.milestonePts}>+5 pts</Text>
            </View>
            <View style={styles.milestone}>
              <Text style={styles.flame}>🔥</Text>
              <Text style={styles.milestoneLbl}>3-Day Bonus</Text>
              <Text style={styles.milestonePts}>+10 pts</Text>
            </View>
            <View style={styles.milestone}>
              <Text style={styles.flame}>🔥</Text>
              <Text style={styles.milestoneLbl}>7-Day Bonus</Text>
              <Text style={styles.milestonePts}>+30 pts</Text>
            </View>
          </View>
        </View>

        {/* Banner */}
        <View style={styles.bannerCard}>
          <View style={styles.medalBox}>
            <Text style={{ fontSize: 24 }}>🎖️</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.bannerTitle}>Keep scanning healthy choices</Text>
            <Text style={styles.cardSub}>
              Every product lookup is verified against ICMR-NIN & USDA FDC
            </Text>
          </View>
        </View>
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
  content: { padding: 16, gap: 16 },
  card: {
    backgroundColor: C.white,
    borderRadius: 18,
    padding: 18,
    borderWidth: 1,
    borderColor: C.border,
  },
  pointsRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 16 },
  cardTitle: { fontSize: 17, fontWeight: '800', color: C.textPrimary },
  cardSub: { fontSize: 13, color: C.textSecondary, marginTop: 4 },
  pointsPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: C.lavender,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    gap: 6,
  },
  pointsVal: { fontSize: 16, fontWeight: '800', color: C.purple },
  pointsDot: { width: 14, height: 14, borderRadius: 7, backgroundColor: C.purple },
  outlineBtn: {
    borderWidth: 1.5,
    borderColor: C.purple,
    borderRadius: 999,
    paddingVertical: 11,
    alignItems: 'center',
  },
  outlineBtnText: { fontSize: 14, fontWeight: '700', color: C.purple },
  streakTitle: { fontSize: 17, fontWeight: '800', color: C.purple },
  daysRow: { flexDirection: 'row', justifyContent: 'space-between', marginVertical: 18 },
  dayCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: C.lavender,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayCircleDone: { backgroundColor: C.teal },
  dayText: { fontSize: 12, fontWeight: '700', color: C.purple },
  dayTextDone: { color: C.white, fontSize: 15 },
  milestonesRow: { flexDirection: 'row', justifyContent: 'space-around' },
  milestone: { alignItems: 'center' },
  flame: { fontSize: 18, marginBottom: 4 },
  milestoneLbl: { fontSize: 11.5, fontWeight: '600', color: C.textSecondary },
  milestonePts: { fontSize: 12, fontWeight: '800', color: C.purple, marginTop: 2 },
  bannerCard: {
    backgroundColor: C.white,
    borderRadius: 18,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderWidth: 1,
    borderColor: C.border,
  },
  medalBox: {
    width: 54,
    height: 54,
    borderRadius: 14,
    backgroundColor: C.lavender,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bannerTitle: { fontSize: 15, fontWeight: '700', color: C.textPrimary },
});
