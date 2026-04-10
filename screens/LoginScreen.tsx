import React, { useState } from 'react';
import {
  StyleSheet, Text, View, TouchableOpacity, SafeAreaView,
  TextInput, ActivityIndicator, ScrollView
} from 'react-native';
import { COLORS } from '../constants/colors';
import { supabase } from '../lib/supabase';

type Mode = 'login' | 'signup';

export default function LoginScreen({ navigation }: any) {
  const [mode, setMode] = useState<Mode>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const doLogin = async () => {
    if (!email.trim()) { setError('Enter your email'); return; }
    if (!password) { setError('Enter your password'); return; }
    setLoading(true);
    setError('');
    try {
      const { error: err } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });
      if (err) throw err;
      navigation.replace('App');
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : 'Login failed. Please try again.';
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  const doSignup = async () => {
    if (!name.trim()) { setError('Enter your full name'); return; }
    if (!email.trim()) { setError('Enter your email'); return; }
    if (password.length < 6) { setError('Password must be at least 6 characters'); return; }
    if (password !== confirmPassword) { setError('Passwords do not match'); return; }
    setLoading(true);
    setError('');
    try {
      const { data, error: err } = await supabase.auth.signUp({
        email: email.trim().toLowerCase(),
        password,
        options: {
          data: { full_name: name.trim() },
        },
      });
      if (err) throw err;
      // If email confirmations are enabled, session may be null until verified.
      if (data.session) {
        navigation.replace('App');
      } else {
        setError('Check your email to confirm your account, then come back and log in.');
        setMode('login');
      }
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : 'Registration failed';
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">

        {/* Logo */}
        <View style={styles.logoArea}>
          <Text style={styles.logoIcon}>📒</Text>
          <Text style={styles.logoTitle}>LoanBook</Text>
          <Text style={styles.logoSub}>Your personal lending tracker</Text>
        </View>

        {/* Card */}
        <View style={styles.card}>
          <View style={styles.modeTabs}>
            <TouchableOpacity
              style={[styles.modeTab, mode === 'login' && styles.modeTabActive]}
              onPress={() => { setMode('login'); setError(''); }}
            >
              <Text style={[styles.modeTabText, mode === 'login' && styles.modeTabTextActive]}>Login</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.modeTab, mode === 'signup' && styles.modeTabActive]}
              onPress={() => { setMode('signup'); setError(''); }}
            >
              <Text style={[styles.modeTabText, mode === 'signup' && styles.modeTabTextActive]}>Sign Up</Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.cardTitle}>{mode === 'login' ? 'Welcome back' : 'Create your account'}</Text>
          <Text style={styles.cardSub}>
            {mode === 'login' ? 'Sign in with your email and password' : 'Use an email you can access for verification'}
          </Text>

          {mode === 'signup' && (
            <>
              <Text style={styles.fieldLabel}>Full Name</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. Sai Vaibhav"
                placeholderTextColor={COLORS.muted}
                value={name}
                onChangeText={(t) => { setName(t); setError(''); }}
                autoCapitalize="words"
              />
            </>
          )}

          <Text style={styles.fieldLabel}>Email</Text>
          <TextInput
            style={styles.input}
            placeholder="you@example.com"
            placeholderTextColor={COLORS.muted}
            value={email}
            onChangeText={(t) => { setEmail(t); setError(''); }}
            autoCapitalize="none"
            keyboardType="email-address"
          />

          <Text style={styles.fieldLabel}>Password</Text>
          <View style={styles.passwordRow}>
            <TextInput
              style={styles.passwordInput}
              placeholder={mode === 'signup' ? 'At least 6 characters' : 'Your password'}
              placeholderTextColor={COLORS.muted}
              value={password}
              onChangeText={(t) => { setPassword(t); setError(''); }}
              secureTextEntry={!showPassword}
              autoCapitalize="none"
            />
            <TouchableOpacity onPress={() => setShowPassword(!showPassword)} style={styles.eyeBtn}>
              <Text style={styles.eyeIcon}>{showPassword ? '🙈' : '👁️'}</Text>
            </TouchableOpacity>
          </View>

          {mode === 'signup' && (
            <>
              <Text style={styles.fieldLabel}>Confirm Password</Text>
              <TextInput
                style={styles.input}
                placeholder="Repeat your password"
                placeholderTextColor={COLORS.muted}
                value={confirmPassword}
                onChangeText={(t) => { setConfirmPassword(t); setError(''); }}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
              />
            </>
          )}

          {error ? <Text style={styles.error}>{error}</Text> : null}

          <TouchableOpacity
            style={styles.primaryBtn}
            onPress={mode === 'login' ? doLogin : doSignup}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color="#000" />
            ) : (
              <Text style={styles.primaryBtnText}>{mode === 'login' ? 'Login →' : 'Create Account →'}</Text>
            )}
          </TouchableOpacity>

          {mode === 'login' && (
            <TouchableOpacity style={styles.forgotBtn} onPress={() => navigation.navigate('ResetPassword')}>
              <Text style={styles.forgotBtnText}>Forgot password?</Text>
            </TouchableOpacity>
          )}
        </View>

        <Text style={styles.footer}>Your data is private and secure 🔒</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  container: { flexGrow: 1, padding: 24, justifyContent: 'center' },
  logoArea: { alignItems: 'center', marginBottom: 32 },
  logoIcon: { fontSize: 56, marginBottom: 12 },
  logoTitle: { color: COLORS.white, fontSize: 32, fontWeight: '800', letterSpacing: 1 },
  logoSub: { color: COLORS.muted, fontSize: 14, marginTop: 6 },
  card: { backgroundColor: COLORS.card, borderRadius: 24, padding: 24, borderWidth: 1, borderColor: COLORS.cardBorder },
  cardTitle: { color: COLORS.white, fontSize: 22, fontWeight: '800', marginBottom: 6 },
  cardSub: { color: COLORS.muted, fontSize: 13, marginBottom: 24, lineHeight: 20 },
  modeTabs: { flexDirection: 'row', backgroundColor: '#0D0D0D', borderRadius: 12, overflow: 'hidden', borderWidth: 1, borderColor: COLORS.cardBorder, marginBottom: 18 },
  modeTab: { flex: 1, paddingVertical: 12, alignItems: 'center' },
  modeTabActive: { backgroundColor: COLORS.gold },
  modeTabText: { color: COLORS.muted, fontSize: 13, fontWeight: '700' },
  modeTabTextActive: { color: '#000' },
  fieldLabel: { color: COLORS.muted, fontSize: 11, fontWeight: '600', letterSpacing: 0.5, marginBottom: 8 },
  input: { backgroundColor: '#0D0D0D', borderRadius: 12, padding: 14, color: COLORS.white, fontSize: 15, borderWidth: 1, borderColor: COLORS.cardBorder, marginBottom: 16 },
  passwordRow: { flexDirection: 'row', backgroundColor: '#0D0D0D', borderRadius: 12, borderWidth: 1, borderColor: COLORS.cardBorder, marginBottom: 16, overflow: 'hidden', alignItems: 'center' },
  passwordInput: { flex: 1, color: COLORS.white, fontSize: 15, padding: 14 },
  eyeBtn: { paddingHorizontal: 14 },
  eyeIcon: { fontSize: 18 },
  error: { color: COLORS.red, fontSize: 13, marginBottom: 14, backgroundColor: COLORS.redBg, padding: 10, borderRadius: 8 },
  primaryBtn: { backgroundColor: COLORS.gold, borderRadius: 14, paddingVertical: 16, alignItems: 'center', marginTop: 4 },
  primaryBtnText: { color: '#000', fontWeight: '800', fontSize: 16 },
  forgotBtn: { alignItems: 'center', marginTop: 14 },
  forgotBtnText: { color: COLORS.muted, fontSize: 13 },
  footer: { color: COLORS.muted, fontSize: 12, textAlign: 'center', marginTop: 24 },
});