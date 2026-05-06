import React, { createContext, useContext, useState, useCallback } from 'react';
import { saveLanguage, getLanguage } from '../utils/i18nUtils';

interface LanguageContextValue {
  currentLanguage: string;
  changeLanguage: (code: string) => Promise<void>;
}

const LanguageContext = createContext<LanguageContextValue>({
  currentLanguage: 'en',
  changeLanguage: async () => {},
});

export function LanguageProvider({
  children,
  onLanguageChange,
}: {
  children: React.ReactNode;
  onLanguageChange: (code: string) => void;
}) {
  const [currentLanguage, setCurrentLanguage] = useState(getLanguage);

  const changeLanguage = useCallback(async (code: string) => {
    await saveLanguage(code);
    setCurrentLanguage(code);
    onLanguageChange(code);
  }, [onLanguageChange]);

  return (
    <LanguageContext.Provider value={{ currentLanguage, changeLanguage }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage(): LanguageContextValue {
  return useContext(LanguageContext);
}
