import { SupportedLanguage, LanguageInfo, TranslationSchema } from './types';
import { en } from './en';
import { ja } from './ja';

export * from './types';

export const LANGUAGES: LanguageInfo[] = [
  { code: 'en', label: 'English', nativeName: 'English' },
  { code: 'ja', label: 'Japanese', nativeName: '日本語' },
];

export const translations: Record<'en' | 'ja', TranslationSchema> = {
  en,
  ja,
};

export const DEFAULT_LANGUAGE: SupportedLanguage = 'ja';

export const LANGUAGE_STORAGE_KEY = 'tron_selected_language';
export const LEGACY_LANGUAGE_STORAGE_KEY = 'tron_lang';

export function isSupportedLanguage(lang: unknown): lang is SupportedLanguage {
  return typeof lang === 'string' && LANGUAGES.some((l) => l.code === lang);
}

export function detectBrowserLanguage(): SupportedLanguage {
  if (typeof window === 'undefined' || !navigator.language) {
    return DEFAULT_LANGUAGE;
  }
  const browserLang = navigator.language.toLowerCase();
  if (browserLang.startsWith('ja')) return 'ja';
  if (browserLang.startsWith('en')) return 'en';
  return DEFAULT_LANGUAGE;
}

export function getInitialLanguage(): SupportedLanguage {
  if (typeof window !== 'undefined') {
    const saved = localStorage.getItem(LANGUAGE_STORAGE_KEY) || localStorage.getItem(LEGACY_LANGUAGE_STORAGE_KEY);
    if (saved && isSupportedLanguage(saved)) {
      return saved;
    }
    return detectBrowserLanguage();
  }
  return DEFAULT_LANGUAGE;
}

export function getTranslation(lang: SupportedLanguage): TranslationSchema {
  return translations[lang === 'ja' ? 'ja' : 'en'];
}
