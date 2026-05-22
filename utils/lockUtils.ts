import * as SecureStore from 'expo-secure-store';
import * as LocalAuthentication from 'expo-local-authentication';
import AsyncStorage from '@react-native-async-storage/async-storage';

const PIN_KEY = 'loanbook_pin_hash';
const LOCK_ENABLED_KEY = 'lock_enabled';

/** Simple deterministic hash — avoids any native crypto dependency */
function hashPIN(pin: string): string {
  const salt = 'LoanBook$ecure2024';
  const str = salt + pin + salt;
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash |= 0; // Convert to 32-bit integer
  }
  // Second pass for more entropy
  let hash2 = 5381;
  for (let i = 0; i < str.length; i++) {
    hash2 = hash2 * 33 ^ str.charCodeAt(i);
    hash2 |= 0;
  }
  return `${(hash >>> 0).toString(16)}_${(hash2 >>> 0).toString(16)}`;
}

/** Save a hashed PIN to SecureStore */
export async function setPIN(pin: string): Promise<void> {
  const hashed = hashPIN(pin);
  await SecureStore.setItemAsync(PIN_KEY, hashed);
}

/** Verify a PIN candidate against the stored hash */
export async function verifyPIN(pin: string): Promise<boolean> {
  try {
    const stored = await SecureStore.getItemAsync(PIN_KEY);
    if (!stored) return false;
    return stored === hashPIN(pin);
  } catch {
    return false;
  }
}

/** Clear stored PIN (used when disabling lock) */
export async function clearPIN(): Promise<void> {
  await SecureStore.deleteItemAsync(PIN_KEY);
}

/** Check if a PIN has been set */
export async function hasPIN(): Promise<boolean> {
  try {
    const val = await SecureStore.getItemAsync(PIN_KEY);
    return val !== null;
  } catch {
    return false;
  }
}

/** Check if biometric hardware is available and enrolled */
export async function isBiometricAvailable(): Promise<boolean> {
  try {
    const hasHardware = await LocalAuthentication.hasHardwareAsync();
    if (!hasHardware) return false;
    const isEnrolled = await LocalAuthentication.isEnrolledAsync();
    return isEnrolled;
  } catch {
    return false;
  }
}

/** Trigger biometric authentication prompt */
export async function authenticateBiometric(): Promise<boolean> {
  try {
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage: 'Verify your identity',
      fallbackLabel: 'Use PIN',
      cancelLabel: 'Cancel',
      disableDeviceFallback: false,
    });
    return result.success;
  } catch {
    return false;
  }
}

/** Read lock enabled flag from AsyncStorage */
export async function isLockEnabled(): Promise<boolean> {
  try {
    const val = await AsyncStorage.getItem(LOCK_ENABLED_KEY);
    return val === 'true';
  } catch {
    return false;
  }
}

/** Save lock enabled flag to AsyncStorage */
export async function setLockEnabled(enabled: boolean): Promise<void> {
  await AsyncStorage.setItem(LOCK_ENABLED_KEY, String(enabled));
}

/** Read biometric preference from AsyncStorage */
export async function isBiometricEnabled(): Promise<boolean> {
  try {
    const val = await AsyncStorage.getItem('biometric_enabled');
    return val === 'true';
  } catch {
    return false;
  }
}

/** Save biometric preference to AsyncStorage */
export async function setBiometricEnabled(enabled: boolean): Promise<void> {
  await AsyncStorage.setItem('biometric_enabled', String(enabled));
}
