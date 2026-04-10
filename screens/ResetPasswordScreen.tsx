import React, { useState } from 'react';
import { ActivityIndicator, SafeAreaView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { COLORS } from '../constants/colors';
import { supabase } from '../lib/supabase';

export default function ResetPasswordScreen({ navigation }: any) {
  const [email, setEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loadingSend, setLoadingSend] = useState(false);
  const [loadingUpdate, setLoadingUpdate] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const sendResetEmail = async () => {
    if (!email.trim()) {
      setError('Enter your account email.');
      return;
    }
    setLoadingSend(true);
    setError('');
    setMessage('');
    try {
      const { error: err } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase());
      if (err) throw err;
      setMessage('Password reset email sent. Please check your inbox.');
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Unable to send reset email.');
    } finally {
      setLoadingSend(false);
    }
  };

  const updatePassword = async () => {
    if (newPassword.length < 6) {
      setError('New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setLoadingUpdate(true);
    setError('');
    setMessage('');
    try {
      const { error: err } = await supabase.auth.updateUser({ password: newPassword });
      if (err) throw err;
      setMessage('Password updated successfully. You can now log in.');
      setTimeout(() => navigation.replace('Login'), 900);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Unable to update password.');
    } finally {
      setLoadingUpdate(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.container}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Text style={styles.backText}>← Back</Text>
        </TouchableOpacity>

        <Text style={styles.title}>Reset Password</Text>
        <Text style={styles.sub}>
          Send a reset email, then return here from your recovery link to set a new password.
        </Text>

        <Text style={styles.label}>Email</Text>
        <TextInput
          style={styles.input}
          placeholder="you@example.com"
          placeholderTextColor={COLORS.muted}
          autoCapitalize="none"
          keyboardType="email-address"
          value={email}
          onChangeText={(t) => {
            setEmail(t);
            setError('');
            setMessage('');
          }}
        />
        <TouchableOpacity style={styles.primaryBtn} onPress={sendResetEmail} disabled={loadingSend}>
          {loadingSend ? <ActivityIndicator color="#000" /> : <Text style={styles.primaryBtnText}>Send Reset Email</Text>}
        </TouchableOpacity>

        <View style={styles.divider} />

        <Text style={styles.label}>New Password</Text>
        <TextInput
          style={styles.input}
          placeholder="At least 6 characters"
          placeholderTextColor={COLORS.muted}
          autoCapitalize="none"
          secureTextEntry
          value={newPassword}
          onChangeText={setNewPassword}
        />

        <Text style={styles.label}>Confirm New Password</Text>
        <TextInput
          style={styles.input}
          placeholder="Repeat new password"
          placeholderTextColor={COLORS.muted}
          autoCapitalize="none"
          secureTextEntry
          value={confirmPassword}
          onChangeText={setConfirmPassword}
        />

        <TouchableOpacity style={styles.secondaryBtn} onPress={updatePassword} disabled={loadingUpdate}>
          {loadingUpdate ? <ActivityIndicator color={COLORS.white} /> : <Text style={styles.secondaryBtnText}>Update Password</Text>}
        </TouchableOpacity>

        {error ? <Text style={styles.error}>{error}</Text> : null}
        {message ? <Text style={styles.message}>{message}</Text> : null}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  container: { flex: 1, padding: 24 },
  backBtn: { alignSelf: 'flex-start', marginBottom: 20 },
  backText: { color: COLORS.gold, fontSize: 14, fontWeight: '700' },
  title: { color: COLORS.white, fontSize: 28, fontWeight: '800', marginBottom: 8 },
  sub: { color: COLORS.muted, fontSize: 13, lineHeight: 20, marginBottom: 22 },
  label: { color: COLORS.muted, fontSize: 11, fontWeight: '600', letterSpacing: 0.5, marginBottom: 8, marginTop: 4 },
  input: { backgroundColor: '#0D0D0D', borderRadius: 12, padding: 14, color: COLORS.white, fontSize: 15, borderWidth: 1, borderColor: COLORS.cardBorder, marginBottom: 12 },
  primaryBtn: { backgroundColor: COLORS.gold, borderRadius: 12, paddingVertical: 14, alignItems: 'center', marginBottom: 8 },
  primaryBtnText: { color: '#000', fontSize: 15, fontWeight: '800' },
  divider: { height: 1, backgroundColor: COLORS.cardBorder, marginVertical: 18 },
  secondaryBtn: { backgroundColor: '#1A1A1A', borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  secondaryBtnText: { color: COLORS.white, fontSize: 15, fontWeight: '700' },
  error: { color: COLORS.red, marginTop: 14, fontSize: 13 },
  message: { color: COLORS.green, marginTop: 14, fontSize: 13 },
});

