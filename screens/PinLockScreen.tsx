import React, { useState, useEffect, useCallback } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, Modal,
  Vibration, Animated, Dimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { COLORS } from '../constants/colors';
import {
  verifyPIN,
  isBiometricAvailable,
  isBiometricEnabled,
  authenticateBiometric,
  clearPIN,
  setLockEnabled,
  setBiometricEnabled,
} from '../utils/lockUtils';
import { supabase } from '../lib/supabase';

const { width: W } = Dimensions.get('window');
const PAD_SIZE = Math.min(W * 0.22, 80);

interface Props {
  onUnlock: () => void;
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'];

export default function PinLockScreen({ onUnlock }: Props) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [biometricAvail, setBiometricAvail] = useState(false);
  const [biometricEnabled, setBiometricEnabledState] = useState(false);
  const shakeAnim = React.useRef(new Animated.Value(0)).current;

  useEffect(() => {
    checkBiometric();
  }, []);

  // Auto-trigger biometric on mount if enabled
  useEffect(() => {
    if (biometricAvail && biometricEnabled) {
      handleBiometric();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [biometricAvail, biometricEnabled]);

  const checkBiometric = async () => {
    const avail = await isBiometricAvailable();
    const enabled = await isBiometricEnabled();
    setBiometricAvail(avail);
    setBiometricEnabledState(enabled);
  };

  const shakeError = () => {
    Vibration.vibrate(300);
    Animated.sequence([
      Animated.timing(shakeAnim, { toValue: 10, duration: 60, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: -10, duration: 60, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 8, duration: 50, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: -8, duration: 50, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 0, duration: 40, useNativeDriver: true }),
    ]).start();
  };

  const handleKey = useCallback(async (key: string) => {
    if (key === '⌫') {
      setPin(p => p.slice(0, -1));
      setError('');
      return;
    }
    if (key === '') return;

    const newPin = pin + key;
    setPin(newPin);
    setError('');

    if (newPin.length === 6) {
      const ok = await verifyPIN(newPin);
      if (ok) {
        onUnlock();
      } else {
        shakeError();
        setError('Incorrect PIN. Try again.');
        setTimeout(() => setPin(''), 400);
      }
    }
  }, [pin, onUnlock]);

  const handleBiometric = async () => {
    const ok = await authenticateBiometric();
    if (ok) {
      onUnlock();
    } else {
      setError('Biometric failed. Enter PIN.');
    }
  };

  const handleForgotConfirm = async () => {
    setShowForgotModal(false);
    await clearPIN();
    await setLockEnabled(false);
    await setBiometricEnabled(false);
    await supabase.auth.signOut();
    // onUnlock is called so App.tsx resets naturally via auth state change
    onUnlock();
  };

  return (
    <View style={styles.root}>
      {/* Background gradient dots */}
      <View style={styles.bgOrb1} />
      <View style={styles.bgOrb2} />

      <SafeAreaView style={styles.safe}>
        {/* ── Header ── */}
        <View style={styles.header}>
          <Text style={styles.logo}>📒</Text>
          <Text style={styles.appName}>LoanBook</Text>
          <Text style={styles.subtitle}>Enter your PIN to continue</Text>
        </View>

        {/* ── 6-dot PIN indicator ── */}
        <Animated.View style={[styles.dotsRow, { transform: [{ translateX: shakeAnim }] }]}>
          {Array.from({ length: 6 }).map((_, i) => (
            <View
              key={i}
              style={[
                styles.dot,
                i < pin.length ? styles.dotFilled : styles.dotEmpty,
              ]}
            />
          ))}
        </Animated.View>

        {/* ── Error text ── */}
        <Text style={styles.errorText}>{error}</Text>

        {/* ── Number pad ── */}
        <View style={styles.pad}>
          {KEYS.map((key, idx) => {
            if (key === '') {
              return <View key={idx} style={styles.padEmpty} />;
            }
            const isBackspace = key === '⌫';
            return (
              <TouchableOpacity
                key={idx}
                style={[styles.padBtn, isBackspace && styles.padBtnBackspace]}
                onPress={() => handleKey(key)}
                activeOpacity={0.6}
              >
                <Text style={[styles.padBtnText, isBackspace && styles.padBtnBackspaceText]}>
                  {key}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* ── Biometric button ── */}
        {biometricAvail && biometricEnabled && (
          <TouchableOpacity style={styles.biometricBtn} onPress={handleBiometric} activeOpacity={0.7}>
            <Text style={styles.biometricIcon}>👆</Text>
            <Text style={styles.biometricText}>Use Fingerprint / Face ID</Text>
          </TouchableOpacity>
        )}

        {/* ── Forgot PIN ── */}
        <TouchableOpacity style={styles.forgotBtn} onPress={() => setShowForgotModal(true)}>
          <Text style={styles.forgotText}>Forgot PIN?</Text>
        </TouchableOpacity>
      </SafeAreaView>

      {/* ── Forgot PIN Confirmation Modal ── */}
      <Modal visible={showForgotModal} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalIcon}>⚠️</Text>
            <Text style={styles.modalTitle}>Reset PIN</Text>
            <Text style={styles.modalMessage}>
              This will disable App Lock and log you out of your account.{'\n\n'}
              You'll need to log in again to set a new PIN.
            </Text>
            <View style={styles.modalBtns}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setShowForgotModal(false)}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.modalConfirmBtn} onPress={handleForgotConfirm}>
                <Text style={styles.modalConfirmText}>Log Out & Reset</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  bgOrb1: {
    position: 'absolute',
    top: -80,
    left: W * 0.1,
    width: W * 0.8,
    height: W * 0.8,
    borderRadius: W * 0.4,
    backgroundColor: COLORS.gold,
    opacity: 0.06,
  },
  bgOrb2: {
    position: 'absolute',
    bottom: 60,
    right: -60,
    width: W * 0.6,
    height: W * 0.6,
    borderRadius: W * 0.3,
    backgroundColor: COLORS.gold,
    opacity: 0.04,
  },
  safe: { flex: 1, alignItems: 'center', justifyContent: 'center' },

  // Header
  header: { alignItems: 'center', marginBottom: 48 },
  logo: { fontSize: 56, marginBottom: 10 },
  appName: {
    fontSize: 30,
    fontWeight: '800',
    color: COLORS.white,
    letterSpacing: 1,
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 14,
    color: COLORS.muted,
    fontWeight: '500',
  },

  // Dots
  dotsRow: {
    flexDirection: 'row',
    gap: 16,
    marginBottom: 12,
  },
  dot: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
  },
  dotFilled: {
    backgroundColor: COLORS.gold,
    borderColor: COLORS.gold,
  },
  dotEmpty: {
    backgroundColor: 'transparent',
    borderColor: '#444444',
  },

  // Error
  errorText: {
    color: COLORS.red,
    fontSize: 13,
    fontWeight: '600',
    height: 18,
    marginBottom: 32,
    textAlign: 'center',
  },

  // Number pad
  pad: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 16,
    width: PAD_SIZE * 3 + 16 * 2 + 4,
  },
  padBtn: {
    width: PAD_SIZE,
    height: PAD_SIZE,
    borderRadius: PAD_SIZE / 2,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: '#2A2A2A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  padBtnBackspace: {
    backgroundColor: 'transparent',
    borderColor: 'transparent',
  },
  padBtnText: {
    fontSize: 24,
    fontWeight: '600',
    color: COLORS.white,
  },
  padBtnBackspaceText: {
    fontSize: 22,
    color: COLORS.muted,
  },
  padEmpty: {
    width: PAD_SIZE,
    height: PAD_SIZE,
  },

  // Biometric
  biometricBtn: {
    marginTop: 32,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: COLORS.gold + '55',
    backgroundColor: COLORS.gold + '12',
  },
  biometricIcon: { fontSize: 20 },
  biometricText: { color: COLORS.gold, fontSize: 14, fontWeight: '600' },

  // Forgot
  forgotBtn: { marginTop: 24 },
  forgotText: {
    color: COLORS.muted,
    fontSize: 13,
    textDecorationLine: 'underline',
  },

  // Modal
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.85)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  modalBox: {
    backgroundColor: '#0F0F0F',
    borderRadius: 24,
    padding: 28,
    width: '100%',
    borderWidth: 1,
    borderColor: '#2A2A2A',
    alignItems: 'center',
  },
  modalIcon: { fontSize: 36, marginBottom: 12 },
  modalTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: COLORS.white,
    marginBottom: 12,
    textAlign: 'center',
  },
  modalMessage: {
    fontSize: 14,
    color: COLORS.muted,
    lineHeight: 22,
    textAlign: 'center',
    marginBottom: 28,
  },
  modalBtns: { flexDirection: 'row', gap: 12, width: '100%' },
  modalCancelBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#333',
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
  },
  modalCancelText: { color: COLORS.muted, fontSize: 15, fontWeight: '600' },
  modalConfirmBtn: {
    flex: 1,
    backgroundColor: COLORS.red,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
  },
  modalConfirmText: { color: '#fff', fontSize: 15, fontWeight: '800' },
});
