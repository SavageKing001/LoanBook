import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useTheme } from '../contexts/ThemeContext';
import { t } from '../utils/i18nUtils';

const GOLD = '#D4A843';

const TAB_ICONS: Record<string, string> = {
  HomeTab:      '⌂',
  BorrowersTab: '◎',
  ReportsTab:   '▦',
  SettingsTab:  '•••',
};

const TAB_LABEL_KEYS: Record<string, string> = {
  HomeTab:      'nav.home',
  BorrowersTab: 'nav.borrowers',
  ReportsTab:   'nav.reports',
  SettingsTab:  'nav.more',
};

function FABButton() {
  const navigation = useNavigation<any>();
  return (
    <TouchableOpacity
      style={styles.fab}
      onPress={() => navigation.navigate('AddLoan')}
      activeOpacity={0.85}
    >
      <View style={styles.plusH} />
      <View style={styles.plusV} />
    </TouchableOpacity>
  );
}

export default function CustomBottomTabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const { bottom } = useSafeAreaInsets();
  const { theme } = useTheme();

  return (
    <View style={[styles.container, { paddingBottom: bottom || 10, backgroundColor: theme.tabBar }]}>
      <View style={[styles.topBorder, { backgroundColor: theme.tabBorder }]} />
      <View style={styles.row}>
        {state.routes.map((route, index) => {
          const isFocused = state.index === index;

          if (route.name === 'AddLoanTab') {
            return (
              <View key={route.key} style={styles.fabSlot}>
                <FABButton />
              </View>
            );
          }

          const onPress = () => {
            const event = navigation.emit({
              type: 'tabPress',
              target: route.key,
              canPreventDefault: true,
            });
            if (!isFocused && !event.defaultPrevented) {
              navigation.navigate(route.name as never);
            }
          };

          const icon  = TAB_ICONS[route.name] || '○';
          const label = TAB_LABEL_KEYS[route.name] ? t(TAB_LABEL_KEYS[route.name]) : route.name.replace('Tab', '');

          return (
            <TouchableOpacity
              key={route.key}
              onPress={onPress}
              activeOpacity={0.75}
              style={styles.tabItem}
              accessibilityRole="button"
              accessibilityState={isFocused ? { selected: true } : {}}
            >
              {isFocused ? (
                <View style={styles.activePill}>
                  <Text style={styles.activePillIcon}>{icon}</Text>
                  <Text style={styles.activePillLabel}>{label}</Text>
                </View>
              ) : (
                <Text style={[styles.inactiveIcon, { color: theme.textMuted }]}>{icon}</Text>
              )}
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderTopWidth: 0,
  },
  topBorder: {
    height: 1,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 10,
    paddingHorizontal: 8,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 2,
  },

  // Active pill
  activePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: GOLD,
    borderRadius: 22,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  activePillIcon: {
    color: '#000',
    fontSize: 15,
    fontWeight: '700',
    lineHeight: 18,
  },
  activePillLabel: {
    color: '#000',
    fontSize: 13,
    fontWeight: '800',
  },

  // Inactive icon
  inactiveIcon: {
    fontSize: 20,
    lineHeight: 24,
  },

  // FAB
  fabSlot: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fab: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: GOLD,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -18,
    shadowColor: GOLD,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.40,
    shadowRadius: 10,
    elevation: 8,
  },
  plusH: {
    position: 'absolute',
    width: 22,
    height: 2.5,
    backgroundColor: '#000',
    borderRadius: 2,
  },
  plusV: {
    position: 'absolute',
    width: 2.5,
    height: 22,
    backgroundColor: '#000',
    borderRadius: 2,
  },
});
