import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

export const darkTheme = {
  isDark: true,
  bg: 'transparent',
  card: 'rgba(18,35,22,0.72)',
  cardBorder: 'rgba(255,255,255,0.10)',
  cardSolid: '#111813',
  text: '#FFFFFF',
  textSub: 'rgba(255,255,255,0.55)',
  textMuted: 'rgba(255,255,255,0.38)',
  gold: '#D4A843',
  green: '#22C55E',
  red: '#EF4444',
  yellow: '#EAB308',
  tabBar: 'rgba(8,16,9,0.94)',
  tabBorder: 'rgba(255,255,255,0.07)',
  inputBg: 'rgba(0,0,0,0.30)',
  inputBorder: 'rgba(255,255,255,0.12)',
  divider: 'rgba(255,255,255,0.07)',
  iconBtnBg: 'rgba(255,255,255,0.08)',
  iconBtnBorder: 'rgba(255,255,255,0.10)',
  pillBg: 'rgba(255,255,255,0.07)',
  pillBorder: 'rgba(255,255,255,0.09)',
};

export const lightTheme = {
  isDark: false,
  bg: 'transparent',
  card: 'rgba(255,255,255,0.82)',
  cardBorder: 'rgba(0,0,0,0.08)',
  cardSolid: '#FFFFFF',
  text: '#111111',
  textSub: 'rgba(0,0,0,0.60)',
  textMuted: 'rgba(0,0,0,0.40)',
  gold: '#B8860B',
  green: '#16A34A',
  red: '#DC2626',
  yellow: '#CA8A04',
  tabBar: 'rgba(240,248,241,0.96)',
  tabBorder: 'rgba(0,0,0,0.08)',
  inputBg: 'rgba(0,0,0,0.05)',
  inputBorder: 'rgba(0,0,0,0.12)',
  divider: 'rgba(0,0,0,0.07)',
  iconBtnBg: 'rgba(0,0,0,0.06)',
  iconBtnBorder: 'rgba(0,0,0,0.08)',
  pillBg: 'rgba(0,0,0,0.06)',
  pillBorder: 'rgba(0,0,0,0.08)',
};

export type Theme = typeof darkTheme;

interface ThemeCtx {
  theme: Theme;
  isDark: boolean;
  toggle: () => void;
}

const Ctx = createContext<ThemeCtx>({ theme: darkTheme, isDark: true, toggle: () => {} });

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [isDark, setIsDark] = useState(true);

  useEffect(() => {
    AsyncStorage.getItem('app_theme').then(v => {
      if (v === 'light') setIsDark(false);
    });
  }, []);

  const toggle = useCallback(async () => {
    setIsDark(prev => {
      const next = !prev;
      AsyncStorage.setItem('app_theme', next ? 'dark' : 'light');
      return next;
    });
  }, []);

  return (
    <Ctx.Provider value={{ theme: isDark ? darkTheme : lightTheme, isDark, toggle }}>
      {children}
    </Ctx.Provider>
  );
}

export const useTheme = () => useContext(Ctx);
