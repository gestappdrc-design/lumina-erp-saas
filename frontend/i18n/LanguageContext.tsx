import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { translations } from './translations';

/**
 * Supported application languages.
 */
export type Language = 'en' | 'fr';

interface LanguageContextValue {
  language: Language;
  setLanguage: (lang: Language) => void;
  toggleLanguage: () => void;
  t: (key: string, fallback?: string) => string;
}

const LanguageContext = createContext<LanguageContextValue | undefined>(undefined);

const STORAGE_KEY = 'lumina_language';

const detectInitialLanguage = (): Language => {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const stored = window.localStorage.getItem(STORAGE_KEY);
      if (stored === 'en' || stored === 'fr') return stored;
    }
    if (typeof navigator !== 'undefined' && navigator.language) {
      return navigator.language.toLowerCase().startsWith('fr') ? 'fr' : 'en';
    }
  } catch {
    /* ignore */
  }
  return 'en';
};

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [language, setLanguageState] = useState<Language>(detectInitialLanguage);

  useEffect(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(STORAGE_KEY, language);
      }
      if (typeof document !== 'undefined') {
        document.documentElement.lang = language;
      }
    } catch {
      /* ignore */
    }
  }, [language]);

  const value = useMemo<LanguageContextValue>(() => {
    const setLanguage = (lang: Language) => setLanguageState(lang);
    const toggleLanguage = () => setLanguageState(prev => (prev === 'en' ? 'fr' : 'en'));
    const t = (key: string, fallback?: string) => {
      const dict = translations[language] || translations.en;
      return dict[key] ?? translations.en[key] ?? fallback ?? key;
    };
    return { language, setLanguage, toggleLanguage, t };
  }, [language]);

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
};

export const useLanguage = (): LanguageContextValue => {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    // Safe fallback so components don't crash when used outside the provider
    return {
      language: 'en',
      setLanguage: () => undefined,
      toggleLanguage: () => undefined,
      t: (key: string, fallback?: string) => translations.en[key] ?? fallback ?? key,
    };
  }
  return ctx;
};
