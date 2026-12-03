import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import {
  SupportedLanguage,
  TranslationSchema,
  getTranslation,
  getInitialLanguage,
  LANGUAGE_STORAGE_KEY,
  LEGACY_LANGUAGE_STORAGE_KEY,
  normalizeLanguagePreference,
} from '../locales';
import { AppContext } from '../context/AppContext';

interface TranslationContextType {
  lang: SupportedLanguage;
  setLang: (lang: SupportedLanguage) => void;
  t: TranslationSchema;
}

const TranslationContext = createContext<TranslationContextType | null>(null);

export const TranslationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<SupportedLanguage>(() => getInitialLanguage());

  const setLang = useCallback((newLang: SupportedLanguage) => {
    const normalized = normalizeLanguagePreference(newLang);
    setLangState(normalized);
    if (typeof window !== 'undefined') {
      localStorage.setItem(LANGUAGE_STORAGE_KEY, normalized);
      localStorage.setItem(LEGACY_LANGUAGE_STORAGE_KEY, normalized);
      document.documentElement.lang = normalized;
    }
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      document.documentElement.lang = lang;
    }
  }, [lang]);

  const t = getTranslation(lang);

  return (
    <TranslationContext.Provider value={{ lang, setLang, t }}>
      {children}
    </TranslationContext.Provider>
  );
};

export function useTranslation(): TranslationContextType {
  const appContext = useContext(AppContext);
  const translationContext = useContext(TranslationContext);

  if (appContext) {
    return {
      lang: appContext.selectedLanguage,
      setLang: appContext.setSelectedLanguage,
      t: appContext.t,
    };
  }

  if (translationContext) {
    return translationContext;
  }

  // Fallback if rendered outside both AppProvider and TranslationProvider
  const initial = getInitialLanguage();
  return {
    lang: initial,
    setLang: () => {},
    t: getTranslation(initial),
  };
}

export default useTranslation;
