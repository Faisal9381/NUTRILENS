/**
 * NutriLens — Tab Bar Layout
 *
 * Light-themed bottom navigation bar with a floating circular Scan CTA
 * in the center, matching the modern reference dashboard design.
 */
import React from 'react';
import { Tabs } from 'expo-router';
import { View, StyleSheet, Platform, TouchableOpacity } from 'react-native';
import {
  HomeIcon,
  CompareIcon,
  ScanFrameIcon,
  NutriAIIcon,
  ProfileIcon,
} from '../../src/components/NutriIcons';

const C = {
  bg: '#FFFFFF',
  border: '#ECECF2',
  active: '#5E359B',
  inactive: '#6E7180',
  scanBg: '#5B3491',
};

function TabIconWrap({
  focused,
  children,
}: {
  focused: boolean;
  children: React.ReactNode;
}) {
  return (
    <View style={[styles.iconWrap, focused && styles.iconWrapFocused]}>
      {children}
    </View>
  );
}

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: C.active,
        tabBarInactiveTintColor: C.inactive,
        tabBarStyle: {
          backgroundColor: C.bg,
          borderTopColor: C.border,
          borderTopWidth: 1,
          height: Platform.OS === 'ios' ? 84 : 72,
          paddingBottom: Platform.OS === 'ios' ? 24 : 10,
          paddingTop: 6,
          paddingHorizontal: 6,
          elevation: 12,
          shadowColor: '#1A1033',
          shadowOffset: { width: 0, height: -4 },
          shadowOpacity: 0.08,
          shadowRadius: 12,
        },
        tabBarItemStyle: {
          justifyContent: 'center',
          alignItems: 'center',
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '600',
          marginTop: 2,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarIcon: ({ focused }) => (
            <TabIconWrap focused={focused}>
              <HomeIcon size={22} color={focused ? C.active : C.inactive} strokeWidth={focused ? 2.1 : 1.8} />
            </TabIconWrap>
          ),
        }}
      />
      <Tabs.Screen
        name="compare"
        options={{
          title: 'Compare',
          tabBarIcon: ({ focused }) => (
            <TabIconWrap focused={focused}>
              <CompareIcon size={22} color={focused ? C.active : C.inactive} strokeWidth={focused ? 2.1 : 1.8} />
            </TabIconWrap>
          ),
        }}
      />
      <Tabs.Screen
        name="scanner"
        options={{
          title: '',
          tabBarLabel: () => null,
          tabBarButton: (props) => (
            <TouchableOpacity
              onPress={props.onPress}
              onLongPress={props.onLongPress ?? undefined}
              activeOpacity={0.9}
              style={styles.centerBtnWrapper}
              accessibilityRole="button"
              accessibilityLabel="Scan a product"
            >
              <View style={styles.centerScanBtn}>
                <ScanFrameIcon size={26} color="#FFFFFF" strokeWidth={2.1} />
              </View>
            </TouchableOpacity>
          ),
        }}
      />
      <Tabs.Screen
        name="ai"
        options={{
          title: 'Nutri AI',
          tabBarIcon: ({ focused }) => (
            <TabIconWrap focused={focused}>
              <NutriAIIcon size={22} color={focused ? C.active : C.inactive} strokeWidth={focused ? 2.1 : 1.8} />
            </TabIconWrap>
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',
          tabBarIcon: ({ focused }) => (
            <TabIconWrap focused={focused}>
              <ProfileIcon size={22} color={focused ? C.active : C.inactive} strokeWidth={focused ? 2.1 : 1.8} />
            </TabIconWrap>
          ),
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  iconWrap: {
    width: 36,
    height: 30,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconWrapFocused: {
    backgroundColor: '#F3EEFA',
  },
  emoji: {
    fontSize: 20,
  },
  emojiInactive: {
    opacity: 0.65,
  },
  centerBtnWrapper: {
    top: -20,
    justifyContent: 'center',
    alignItems: 'center',
    width: 76,
  },
  centerScanBtn: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: C.scanBg,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 4,
    borderColor: '#FFFFFF',
    elevation: 8,
    shadowColor: '#3E1E6D',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
  },
  scanFrame: {
    width: 26,
    height: 24,
    justifyContent: 'center',
    alignItems: 'center',
  },
  corner: {
    position: 'absolute',
    width: 7,
    height: 7,
    borderColor: '#FFFFFF',
  },
  tl: { top: 0, left: 0, borderTopWidth: 2.2, borderLeftWidth: 2.2, borderTopLeftRadius: 2 },
  tr: { top: 0, right: 0, borderTopWidth: 2.2, borderRightWidth: 2.2, borderTopRightRadius: 2 },
  bl: { bottom: 0, left: 0, borderBottomWidth: 2.2, borderLeftWidth: 2.2, borderBottomLeftRadius: 2 },
  br: { bottom: 0, right: 0, borderBottomWidth: 2.2, borderRightWidth: 2.2, borderBottomRightRadius: 2 },
  scanBars: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  bar: {
    width: 2.2,
    height: 11,
    backgroundColor: '#FFFFFF',
    borderRadius: 1,
  },
  aiSparkle: {
    position: 'absolute',
    top: 1,
    right: 2,
    fontSize: 9,
    color: C.active,
    fontWeight: '800',
  },
});
