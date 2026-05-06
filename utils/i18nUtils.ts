import { I18n } from 'i18n-js';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getLocales } from 'expo-localization';

import en from '../locales/en';
import hi from '../locales/hi';
import te from '../locales/te';
import ta from '../locales/ta';
import kn from '../locales/kn';
import ml from '../locales/ml';

const LANGUAGE_KEY = 'app_language';

export const LANGUAGES = [
  { code: 'en', name: 'English',  native: 'English' },
  { code: 'hi', name: 'Hindi',    native: 'हिन्दी' },
  { code: 'te', name: 'Telugu',   native: 'తెలుగు' },
  { code: 'ta', name: 'Tamil',    native: 'தமிழ்' },
  { code: 'kn', name: 'Kannada',  native: 'ಕನ್ನಡ' },
  { code: 'ml', name: 'Malayalam',native: 'മലയാളം' },
];

const i18n = new I18n({ en, hi, te, ta, kn, ml });
i18n.enableFallback = true;
i18n.defaultLocale = 'en';
i18n.locale = 'en';

export function t(key: string, options?: Record<string, unknown>): string {
  return i18n.t(key, options);
}

export function getLanguage(): string {
  return i18n.locale;
}

export function setLanguage(code: string): void {
  i18n.locale = code;
}

export async function initLanguage(): Promise<string> {
  try {
    const stored = await AsyncStorage.getItem(LANGUAGE_KEY);
    if (stored && LANGUAGES.some(l => l.code === stored)) {
      i18n.locale = stored;
      return stored;
    }
    const deviceLocale = getLocales()[0]?.languageCode ?? 'en';
    const supported = LANGUAGES.some(l => l.code === deviceLocale) ? deviceLocale : 'en';
    i18n.locale = supported;
    return supported;
  } catch {
    return 'en';
  }
}

export async function saveLanguage(code: string): Promise<void> {
  i18n.locale = code;
  await AsyncStorage.setItem(LANGUAGE_KEY, code);
}
