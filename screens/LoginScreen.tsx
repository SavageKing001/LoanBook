import React, { useState } from 'react';
import {
  StyleSheet, Text, View, TouchableOpacity,
  TextInput, ActivityIndicator, ScrollView, Dimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRoute } from '@react-navigation/native';
import Svg, { Defs, LinearGradient as SvgGradient, Stop, Rect, Ellipse } from 'react-native-svg';
import { supabase } from '../lib/supabase';
import type { RootStackRoute } from '../types/navigation';

const { width: W, height: H } = Dimensions.get('window');

const G = {
  bg: '#060E08',
  card: 'rgba(255,255,255,0.06)',
  cardBorder: 'rgba(255,255,255,0.10)',
  input: 'rgba(0,0,0,0.30)',
  inputBorder: 'rgba(255,255,255,0.12)',
  green: '#22C55E',
  gold: '#D4A843',
  white: '#FFFFFF',
  muted: 'rgba(255,255,255,0.50)',
  dim: 'rgba(255,255,255,0.22)',
  red: '#EF4444',
  redBg: 'rgba(239,68,68,0.12)',
};

type Mode = 'login' | 'signup';

function GradientBg() {
  return (
    <Svg width={W} height={H} style={StyleSheet.absoluteFill} pointerEvents="none">
      <Defs>
        <SvgGradient id="bg" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#173D22" stopOpacity="1" />
          <Stop offset="0.4" stopColor="#0C1B0E" stopOpacity="1" />
          <Stop offset="1" stopColor="#060E08" stopOpacity="1" />
        </SvgGradient>
        <SvgGradient id="glow" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#2E6E45" stopOpacity="0.45" />
          <Stop offset="1" stopColor="#0C1B0E" stopOpacity="0" />
        </SvgGradient>
      </Defs>
      <Rect width={W} height={H} fill="url(#bg)" />
      <Ellipse cx={W * 0.8} cy={H * 0.08} rx={W * 0.5} ry={H * 0.14} fill="url(#glow)" />
    </Svg>
  );
}

export default function LoginScreen({ navigation }: any) {
  const route = useRoute<RootStackRoute<'Login'>>();
  const initMode: Mode = route.params?.initialMode ?? 'login';

  const [mode, setMode] = useState<Mode>(initMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const { top, bottom } = useSafeAreaInsets();

  const clearErr = () => setError('');

  const doLogin = async () => {
    if (!email.trim()) { setError('Enter your email'); return; }
    if (!password)     { setError('Enter your password'); return; }
    setLoading(true); clearErr();
    try {
      const { error: err } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });
      if (err) throw err;
      navigation.replace('App');
    } catch (e: unknown) {
      const raw   = e instanceof Error ? e.message : 'Login failed. Please try again.';
      const lower = raw.toLowerCase();
      if (lower.includes('email not confirmed') || lower.includes('not confirmed')) {
        setError('Email not confirmed yet. Check your inbox and click the confirmation link, then try again.');
      } else if (lower.includes('invalid login credentials') || lower.includes('invalid credentials')) {
        setError('Wrong email or password. New here? Switch to Sign Up below.');
      } else {
        setError(raw);
      }
    } finally {
      setLoading(false);
    }
  };

  const doSignup = async () => {
    if (!name.trim())                    { setError('Enter your full name'); return; }
    if (!email.trim())                   { setError('Enter your email'); return; }
    if (password.length < 6)             { setError('Password must be at least 6 characters'); return; }
    if (password !== confirmPassword)    { setError('Passwords do not match'); return; }
    setLoading(true); clearErr();
    try {
      const { data, error: err } = await supabase.auth.signUp({
        email: email.trim().toLowerCase(),
        password,
        options: { data: { full_name: name.trim() } },
      });
      if (err) throw err;
      if (data.session) {
        navigation.replace('App');
      } else {
        setError('Check your email to confirm your account, then come back and log in.');
        setMode('login');
      }
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  const isLogin = mode === 'login';

  return (
    <View style={styles.root}>
      <GradientBg />

      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingTop: top + 12, paddingBottom: bottom + 24 }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Back / Logo row */}
        <View style={styles.topBar}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
            <Text style={styles.backIcon}>←</Text>
          </TouchableOpacity>
          <View style={styles.logoRow}>
            <Text style={styles.logoIcon}>📒</Text>
            <Text style={styles.logoText}>LoanBook</Text>
          </View>
          <View style={{ width: 40 }} />
        </View>

        {/* Title */}
        <Text style={styles.screenTitle}>{isLogin ? 'Welcome back' : 'Create account'}</Text>
        <Text style={styles.screenSub}>
          {isLogin
            ? 'Sign in to manage your loans'
            : 'Get started with smart loan tracking'}
        </Text>

        {/* Mode switcher */}
        <View style={styles.switcher}>
          <TouchableOpacity
            style={[styles.switchBtn, isLogin && styles.switchBtnActive]}
            onPress={() => { setMode('login'); clearErr(); }}
          >
            <Text style={[styles.switchBtnText, isLogin && styles.switchBtnTextActive]}>Log In</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.switchBtn, !isLogin && styles.switchBtnActive]}
            onPress={() => { setMode('signup'); clearErr(); }}
          >
            <Text style={[styles.switchBtnText, !isLogin && styles.switchBtnTextActive]}>Sign Up</Text>
          </TouchableOpacity>
        </View>

        {/* Form card */}
        <View style={styles.formCard}>
          {!isLogin && (
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>Full Name</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. Sai Vaibhav"
                placeholderTextColor={G.muted}
                value={name}
                onChangeText={t => { setName(t); clearErr(); }}
                autoCapitalize="words"
              />
            </View>
          )}

          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>Email Address</Text>
            <TextInput
              style={styles.input}
              placeholder="you@example.com"
              placeholderTextColor={G.muted}
              value={email}
              onChangeText={t => { setEmail(t); clearErr(); }}
              autoCapitalize="none"
              keyboardType="email-address"
            />
          </View>

          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>Password</Text>
            <View style={styles.passwordRow}>
              <TextInput
                style={styles.passwordInput}
                placeholder={isLogin ? 'Your password' : 'At least 6 characters'}
                placeholderTextColor={G.muted}
                value={password}
                onChangeText={t => { setPassword(t); clearErr(); }}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
              />
              <TouchableOpacity onPress={() => setShowPassword(v => !v)} style={styles.eyeBtn}>
                <Text style={styles.eyeIcon}>{showPassword ? '🙈' : '👁️'}</Text>
              </TouchableOpacity>
            </View>
          </View>

          {!isLogin && (
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>Confirm Password</Text>
              <TextInput
                style={styles.input}
                placeholder="Repeat your password"
                placeholderTextColor={G.muted}
                value={confirmPassword}
                onChangeText={t => { setConfirmPassword(t); clearErr(); }}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
              />
            </View>
          )}

          {error ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}
        </View>

        {/* Primary CTA */}
        <TouchableOpacity
          style={styles.ctaBtn}
          onPress={isLogin ? doLogin : doSignup}
          disabled={loading}
          activeOpacity={0.88}
        >
          {loading
            ? <ActivityIndicator color="#000" />
            : <Text style={styles.ctaBtnText}>{isLogin ? 'Log In' : 'Create Account'}</Text>
          }
        </TouchableOpacity>

        {isLogin && (
          <TouchableOpacity
            style={styles.forgotBtn}
            onPress={() => navigation.navigate('ResetPassword')}
          >
            <Text style={styles.forgotText}>Forgot your password?</Text>
          </TouchableOpacity>
        )}

        <Text style={styles.footer}>Your data is private and encrypted 🔒</Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: G.bg },
  scroll: { paddingHorizontal: 24 },

  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 32,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: G.card,
    borderWidth: 1,
    borderColor: G.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backIcon: { color: G.white, fontSize: 20, lineHeight: 24 },
  logoRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  logoIcon: { fontSize: 20 },
  logoText: { color: G.white, fontSize: 16, fontWeight: '800' },

  screenTitle: { color: G.white, fontSize: 28, fontWeight: '800', marginBottom: 6 },
  screenSub: { color: G.muted, fontSize: 14, lineHeight: 20, marginBottom: 24 },

  // Mode switcher (pill toggle)
  switcher: {
    flexDirection: 'row',
    backgroundColor: 'rgba(0,0,0,0.30)',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: G.cardBorder,
    overflow: 'hidden',
    marginBottom: 20,
  },
  switchBtn: { flex: 1, paddingVertical: 13, alignItems: 'center' },
  switchBtnActive: { backgroundColor: G.white },
  switchBtnText: { color: G.muted, fontSize: 14, fontWeight: '700' },
  switchBtnTextActive: { color: '#000' },

  // Form
  formCard: {
    backgroundColor: G.card,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: G.cardBorder,
    padding: 20,
    marginBottom: 16,
    gap: 0,
  },
  fieldGroup: { marginBottom: 16 },
  fieldLabel: {
    color: G.muted,
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.5,
    marginBottom: 8,
    textTransform: 'uppercase',
  },
  input: {
    backgroundColor: G.input,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
    color: G.white,
    fontSize: 15,
    borderWidth: 1,
    borderColor: G.inputBorder,
  },
  passwordRow: {
    flexDirection: 'row',
    backgroundColor: G.input,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: G.inputBorder,
    alignItems: 'center',
    overflow: 'hidden',
  },
  passwordInput: { flex: 1, color: G.white, fontSize: 15, paddingHorizontal: 14, paddingVertical: 14 },
  eyeBtn: { paddingHorizontal: 14 },
  eyeIcon: { fontSize: 18 },

  errorBox: {
    backgroundColor: G.redBg,
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: G.red + '40',
    marginTop: 4,
  },
  errorText: { color: G.red, fontSize: 13, lineHeight: 18 },

  // CTA
  ctaBtn: {
    backgroundColor: G.white,
    borderRadius: 16,
    paddingVertical: 17,
    alignItems: 'center',
    marginBottom: 14,
  },
  ctaBtnText: { color: '#000', fontSize: 16, fontWeight: '800' },

  forgotBtn: { alignItems: 'center', marginBottom: 24 },
  forgotText: { color: G.muted, fontSize: 13 },

  footer: { color: G.dim, fontSize: 12, textAlign: 'center' },
});
