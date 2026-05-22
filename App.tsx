import React, { useEffect, useState, useRef, useCallback } from 'react';
import { NavigationContainer, NavigationContainerRef, DefaultTheme } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createStackNavigator } from '@react-navigation/stack';
import {
  Text, View, ActivityIndicator, Platform, StatusBar,
  StyleSheet, Dimensions, AppState, AppStateStatus,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { enableScreens } from 'react-native-screens';
import Svg, {
  Defs, RadialGradient, LinearGradient as SvgGradient,
  Stop, Rect, Ellipse, Circle,
} from 'react-native-svg';
import { COLORS } from './constants/colors';
import type { RootStackParamList, AppStackParamList, TabsParamList } from './types/navigation';
import { supabase } from './lib/supabase';
import CustomBottomTabBar from './components/CustomBottomTabBar';
import { ThemeProvider, useTheme } from './contexts/ThemeContext';
import { ProProvider } from './contexts/ProContext';
import { LanguageProvider } from './contexts/LanguageContext';
import { initLanguage, t } from './utils/i18nUtils';
import { isLockEnabled } from './utils/lockUtils';
import PinLockScreen from './screens/PinLockScreen';

enableScreens();

import LoginScreen from './screens/LoginScreen';
import OnboardingScreen from './screens/OnboardingScreen';
import DashboardScreen from './screens/DashboardScreen';
import BorrowersScreen from './screens/BorrowersScreen';
import AddLoanScreen from './screens/AddLoanScreen';
import LoanDetailScreen from './screens/LoanDetailScreen';
import EditLoanScreen from './screens/EditLoanScreen';
import SettingsScreen from './screens/SettingsScreen';
import ReportsScreen from './screens/ReportsScreen';
import PaymentHistoryScreen from './screens/PaymentHistoryScreen';
import PaymentScheduleScreen from './screens/PaymentScheduleScreen';
import ResetPasswordScreen from './screens/ResetPasswordScreen';
import BorrowerDetailScreen from './screens/BorrowerDetailScreen';
import { syncOverdueStatuses } from './utils/scheduleUtils';
import * as Notifications from 'expo-notifications';
import {
  registerForPushNotifications,
  savePushToken,
  scheduleOverdueNotifications,
} from './utils/notificationUtils';

const navigationRef = React.createRef<NavigationContainerRef<any>>();

async function refreshNotifications(userId: string): Promise<void> {
  try {
    const notifEnabled = await AsyncStorage.getItem('notif_overdue');
    if (notifEnabled === 'false') return;
    const { data: loans } = await supabase
      .from('loans').select('*').eq('user_id', userId).eq('is_deleted', false);
    const { data: schedules } = await supabase
      .from('payment_schedule').select('*').eq('user_id', userId);
    if (loans && schedules) await scheduleOverdueNotifications(loans, schedules);
  } catch (e) {
    console.error('[App] refreshNotifications error:', e);
  }
}

const { width: W, height: H } = Dimensions.get('screen');

/** Premium multi-orb gradient background — adapts to dark / light theme */
function AppGradient() {
  const { isDark } = useTheme();

  if (!isDark) {
    return (
      <Svg width={W} height={H} style={StyleSheet.absoluteFill} pointerEvents="none">
        <Defs>
          <SvgGradient id="bgL" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0"    stopColor="#D4EDDA" stopOpacity="1" />
            <Stop offset="0.45" stopColor="#F0F9F1" stopOpacity="1" />
            <Stop offset="1"    stopColor="#FAFFFE" stopOpacity="1" />
          </SvgGradient>
          <RadialGradient id="orb1L" cx="0.5" cy="0.5" r="0.5">
            <Stop offset="0" stopColor="#4ADE80" stopOpacity="0.28" />
            <Stop offset="1" stopColor="#4ADE80" stopOpacity="0" />
          </RadialGradient>
          <RadialGradient id="orb2L" cx="0.5" cy="0.5" r="0.5">
            <Stop offset="0" stopColor="#A7F3D0" stopOpacity="0.22" />
            <Stop offset="1" stopColor="#A7F3D0" stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Rect width={W} height={H} fill="url(#bgL)" />
        {/* Top-right green orb */}
        <Ellipse cx={W * 0.82} cy={H * 0.08} rx={W * 0.55} ry={H * 0.18} fill="url(#orb1L)" />
        {/* Bottom-left soft orb */}
        <Ellipse cx={W * 0.18} cy={H * 0.88} rx={W * 0.48} ry={H * 0.16} fill="url(#orb2L)" />
      </Svg>
    );
  }

  /* ── DARK MODE: vivid black + green gradient ── */
  return (
    <Svg width={W} height={H} style={StyleSheet.absoluteFill} pointerEvents="none">
      <Defs>
        {/* Pure black base, green wash at very top */}
        <SvgGradient id="bgD" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0"    stopColor="#071A0D" stopOpacity="1" />
          <Stop offset="0.28" stopColor="#020A04" stopOpacity="1" />
          <Stop offset="1"    stopColor="#000000" stopOpacity="1" />
        </SvgGradient>
        {/* Large vivid green — top centre bloom */}
        <RadialGradient id="orb1" cx="0.5" cy="0.5" r="0.5">
          <Stop offset="0" stopColor="#16A34A" stopOpacity="0.80" />
          <Stop offset="0.5" stopColor="#16A34A" stopOpacity="0.30" />
          <Stop offset="1" stopColor="#16A34A" stopOpacity="0" />
        </RadialGradient>
        {/* Secondary green — upper-left */}
        <RadialGradient id="orb2" cx="0.5" cy="0.5" r="0.5">
          <Stop offset="0" stopColor="#22C55E" stopOpacity="0.50" />
          <Stop offset="1" stopColor="#22C55E" stopOpacity="0" />
        </RadialGradient>
        {/* Soft emerald — bottom-left counter-glow */}
        <RadialGradient id="orb3" cx="0.5" cy="0.5" r="0.5">
          <Stop offset="0" stopColor="#10B981" stopOpacity="0.28" />
          <Stop offset="1" stopColor="#10B981" stopOpacity="0" />
        </RadialGradient>
        {/* Tiny gold spark — bottom-right */}
        <RadialGradient id="orb4" cx="0.5" cy="0.5" r="0.5">
          <Stop offset="0" stopColor="#D4A843" stopOpacity="0.18" />
          <Stop offset="1" stopColor="#D4A843" stopOpacity="0" />
        </RadialGradient>
      </Defs>

      {/* Pure black base */}
      <Rect width={W} height={H} fill="url(#bgD)" />

      {/* Orb 1 — large green bloom, top-centre */}
      <Ellipse cx={W * 0.55} cy={H * -0.04} rx={W * 0.75} ry={H * 0.30} fill="url(#orb1)" />
      {/* Orb 2 — vivid green, upper-left */}
      <Ellipse cx={W * 0.0} cy={H * 0.12} rx={W * 0.52} ry={H * 0.20} fill="url(#orb2)" />
      {/* Orb 3 — soft emerald counter-glow, bottom-left */}
      <Ellipse cx={W * 0.10} cy={H * 0.88} rx={W * 0.50} ry={H * 0.18} fill="url(#orb3)" />
      {/* Orb 4 — gold micro-accent, bottom-right */}
      <Ellipse cx={W * 0.05} cy={H * 0.45} rx={W * 0.30} ry={H * 0.10} fill="url(#orb4)" />
    </Svg>
  );
}

const Tab = createBottomTabNavigator<TabsParamList>();
const RootStack = createStackNavigator<RootStackParamList>();
const AppStack = createStackNavigator<AppStackParamList>();

function EmptyScreen() {
  return <View style={{ flex: 1, backgroundColor: 'transparent' }} />;
}

function TabNavigator() {
  return (
    <Tab.Navigator
      tabBar={(props) => <CustomBottomTabBar {...props} />}
      screenOptions={{ headerShown: false }}
    >
      <Tab.Screen name="HomeTab"      component={DashboardScreen} options={{ tabBarLabel: t('nav.home') }} />
      <Tab.Screen name="BorrowersTab" component={BorrowersScreen} options={{ tabBarLabel: t('nav.borrowers') }} />
      <Tab.Screen name="AddLoanTab"   component={EmptyScreen}     options={{ tabBarLabel: '' }} />
      <Tab.Screen name="ReportsTab"   component={ReportsScreen}   options={{ tabBarLabel: t('nav.reports') }} />
      <Tab.Screen name="SettingsTab"  component={SettingsScreen}  options={{ tabBarLabel: t('nav.more') }} />
    </Tab.Navigator>
  );
}

function AppNavigator() {
  return (
    <AppStack.Navigator screenOptions={{ headerShown: false }}>
      <AppStack.Screen name="Tabs"             component={TabNavigator} />
      <AppStack.Screen name="AddLoan"          component={AddLoanScreen} />
      <AppStack.Screen name="LoanDetail"       component={LoanDetailScreen} />
      <AppStack.Screen name="EditLoan"         component={EditLoanScreen} />
      <AppStack.Screen name="PaymentHistory"   component={PaymentHistoryScreen} />
      <AppStack.Screen name="PaymentSchedule"  component={PaymentScheduleScreen} />
      <AppStack.Screen name="BorrowerDetail"   component={BorrowerDetailScreen} />
    </AppStack.Navigator>
  );
}

function RootApp() {
  const { isDark } = useTheme();
  const navTheme = {
    ...DefaultTheme,
    dark: isDark,
    colors: {
      ...DefaultTheme.colors,
      primary:      '#D4A843',
      background:   isDark ? '#000000' : '#E8F5EA',
      card:         isDark ? '#111111' : '#FFFFFF',
      text:         isDark ? '#FFFFFF' : '#111111',
      border:       isDark ? '#222222' : 'rgba(0,0,0,0.08)',
      notification: '#D4A843',
    },
  };
  const [initialRoute, setInitialRoute] = useState<keyof RootStackParamList | null>(null);
  const userIdRef = useRef<string | null>(null);
  const appStateRef = useRef<AppStateStatus>(AppState.currentState);
  const [requiresUnlock, setRequiresUnlock] = useState(false);

  useEffect(() => {
    StatusBar.setBarStyle(isDark ? 'light-content' : 'dark-content');
    if (Platform.OS === 'android') {
      StatusBar.setBackgroundColor('transparent');
      StatusBar.setTranslucent(true);
    }
    let mounted = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      setInitialRoute(data.session ? 'App' : 'Onboarding');
      if (data.session?.user?.id) {
        const uid = data.session.user.id;
        userIdRef.current = uid;
        syncOverdueStatuses(uid);
        registerForPushNotifications().then(token => {
          if (token) savePushToken(uid, token);
        });
        refreshNotifications(uid);
      }
    }).catch(() => {
      if (!mounted) return;
      setInitialRoute('Onboarding');
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return;
      setInitialRoute(session ? 'App' : 'Onboarding');
      userIdRef.current = session?.user?.id ?? null;
    });
    return () => { mounted = false; sub.subscription.unsubscribe(); };
  }, [isDark]);

  // Re-schedule notifications and trigger lock when app returns to foreground
  useEffect(() => {
    const sub = AppState.addEventListener('change', async (nextState: AppStateStatus) => {
      if (appStateRef.current.match(/inactive|background/) && nextState === 'active') {
        if (userIdRef.current) refreshNotifications(userIdRef.current);
        // Check if lock should be shown
        const lockOn = await isLockEnabled();
        if (lockOn) {
          setRequiresUnlock(true);
        }
      }
      appStateRef.current = nextState;
    });
    return () => sub.remove();
  }, []);

  // Navigate to Dashboard when user taps a notification
  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener(() => {
      navigationRef.current?.navigate('App' as never);
    });
    return () => sub.remove();
  }, []);

  const rootBg = isDark ? '#000000' : '#E8F5EA';

  if (!initialRoute) {
    return (
      <View style={{ flex: 1, backgroundColor: rootBg, alignItems: 'center', justifyContent: 'center' }}>
        <AppGradient />
        <Text style={{ fontSize: 40 }}>📒</Text>
        <Text style={{ color: isDark ? '#FFFFFF' : '#111111', marginTop: 10, fontSize: 16, fontWeight: '700' }}>
          LoanBook
        </Text>
        <Text style={{ color: isDark ? '#888' : '#555', marginTop: 4, fontSize: 12 }}>
          Restoring your session...
        </Text>
        <ActivityIndicator color={COLORS.gold} style={{ marginTop: 16 }} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: rootBg }}>
      <AppGradient />
      <NavigationContainer ref={navigationRef} theme={navTheme}>
        <StatusBar
          barStyle={isDark ? 'light-content' : 'dark-content'}
          backgroundColor="transparent"
          translucent
        />
        <RootStack.Navigator
          screenOptions={{ headerShown: false }}
          initialRouteName={initialRoute}
        >
          <RootStack.Screen name="Onboarding"    component={OnboardingScreen} />
          <RootStack.Screen name="Login"         component={LoginScreen} />
          <RootStack.Screen name="ResetPassword" component={ResetPasswordScreen} />
          <RootStack.Screen name="App"           component={AppNavigator} />
        </RootStack.Navigator>
      </NavigationContainer>
      {/* App Lock overlay — renders on top of everything */}
      {requiresUnlock && (
        <View style={StyleSheet.absoluteFill}>
          <PinLockScreen onUnlock={() => setRequiresUnlock(false)} />
        </View>
      )}
    </View>
  );
}

export default function App() {
  const [langKey, setLangKey] = useState(0);
  const [langReady, setLangReady] = useState(false);

  useEffect(() => {
    initLanguage().then(() => setLangReady(true));
  }, []);

  const handleLanguageChange = useCallback(() => {
    setLangKey(k => k + 1);
  }, []);

  if (!langReady) return null;

  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <ProProvider>
          <LanguageProvider onLanguageChange={handleLanguageChange}>
            <RootApp key={langKey} />
          </LanguageProvider>
        </ProProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
