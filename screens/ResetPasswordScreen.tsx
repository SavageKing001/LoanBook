import React, { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { COLORS } from '../constants/colors';
import { supabase } from '../lib/supabase';

export default function ResetPasswordScreen({ navigation }: any) {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);

  const sendResetEmail = async () => {
    if (!email.trim()) {
      setError('Enter your account email.');
      return;
    }
    setLoading(true);
    setError('');
    setMessage('');
    try {
      const { error: err } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase());
      if (err) throw err;
      setSent(true);
      setMessage('Reset email sent! Check your inbox and click the link to set a new password.');
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Unable to send reset email.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.container}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Text style={styles.backText}>← Back</Text>
        </TouchableOpacity>

        <Text style={styles.title}>Forgot Password?</Text>
        <Text style={styles.sub}>
          Enter your email and we'll send you a link to reset your password.
        </Text>

        {!sent ? (
          <>
            <Text style={styles.label}>Email</Text>
            <TextInput
              style={styles.input}
              placeholder="you@example.com"
              placeholderTextColor={COLORS.muted}
              autoCapitalize="none"
              keyboardType="email-address"
              value={email}
              onChangeText={(t) => { setEmail(t); setError(''); }}
            />
            <TouchableOpacity style={styles.primaryBtn} onPress={sendResetEmail} disabled={loading}>
              {loading ? <ActivityIndicator color="#000" /> : <Text style={styles.primaryBtnText}>Send Reset Link</Text>}
            </TouchableOpacity>
          </>
        ) : (
          <View style={styles.successBox}>
            <Text style={styles.successIcon}>📧</Text>
            <Text style={styles.successTitle}>Check your email</Text>
            <Text style={styles.successText}>
              We sent a password reset link to{'\n'}<Text style={styles.successEmail}>{email}</Text>
            </Text>
            <Text style={styles.successHint}>
              Click the link in the email to set a new password, then come back here to log in.
            </Text>
          </View>
        )}

        {error ? <Text style={styles.error}>{error}</Text> : null}
        {message && !sent ? <Text style={styles.message}>{message}</Text> : null}

        <TouchableOpacity style={styles.backToLoginBtn} onPress={() => navigation.replace('Login')}>
          <Text style={styles.backToLoginText}>Back to Login</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#000000' },
  container: { flex: 1, padding: 24 },
  backBtn: { alignSelf: 'flex-start', marginBottom: 20 },
  backText: { color: COLORS.gold, fontSize: 14, fontWeight: '700' },
  title: { color: COLORS.white, fontSize: 28, fontWeight: '800', marginBottom: 8 },
  sub: { color: COLORS.muted, fontSize: 13, lineHeight: 20, marginBottom: 22 },
  label: { color: COLORS.muted, fontSize: 11, fontWeight: '600', letterSpacing: 0.5, marginBottom: 8, marginTop: 4 },
  input: { backgroundColor: '#0D0D0D', borderRadius: 12, padding: 14, color: COLORS.white, fontSize: 15, borderWidth: 1, borderColor: COLORS.cardBorder, marginBottom: 12 },
  primaryBtn: { backgroundColor: COLORS.gold, borderRadius: 12, paddingVertical: 14, alignItems: 'center', marginBottom: 8 },
  primaryBtnText: { color: '#000', fontSize: 15, fontWeight: '800' },
  error: { color: COLORS.red, marginTop: 14, fontSize: 13 },
  message: { color: COLORS.green, marginTop: 14, fontSize: 13 },
  successBox: { backgroundColor: COLORS.card, borderRadius: 20, padding: 28, alignItems: 'center', borderWidth: 1, borderColor: COLORS.cardBorder, marginBottom: 24 },
  successIcon: { fontSize: 48, marginBottom: 12 },
  successTitle: { color: COLORS.white, fontSize: 20, fontWeight: '800', marginBottom: 8 },
  successText: { color: COLORS.muted, fontSize: 14, textAlign: 'center', lineHeight: 22, marginBottom: 12 },
  successEmail: { color: COLORS.gold, fontWeight: '700' },
  successHint: { color: COLORS.muted, fontSize: 12, textAlign: 'center', lineHeight: 18 },
  backToLoginBtn: { marginTop: 'auto', paddingVertical: 14, alignItems: 'center' },
  backToLoginText: { color: COLORS.gold, fontSize: 14, fontWeight: '700' },
});

