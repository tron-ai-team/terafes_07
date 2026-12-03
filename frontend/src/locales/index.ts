import { SupportedLanguage, LanguageInfo, TranslationSchema } from './types';
import { en } from './en';
import { ja } from './ja';

export * from './types';

export const LANGUAGES: LanguageInfo[] = [
  { code: 'en', label: 'English', nativeName: 'English' },
  { code: 'ja', label: 'Japanese', nativeName: '日本語' },
];

export const translations: Record<SupportedLanguage, TranslationSchema> = {
  en,
  ja,
};

export const DEFAULT_LANGUAGE: SupportedLanguage = 'ja';

export const LANGUAGE_STORAGE_KEY = 'tron_selected_language';
export const LEGACY_LANGUAGE_STORAGE_KEY = 'tron_lang';
export const LEGACY_UI_LANGUAGE_STORAGE_KEY = 'tron_ui_language';

export function isSupportedLanguage(lang: unknown): lang is SupportedLanguage {
  return lang === 'en' || lang === 'ja';
}

export function normalizeLanguagePreference(lang: unknown): SupportedLanguage {
  return lang === 'ja' ? 'ja' : 'en';
}

export function detectBrowserLanguage(): SupportedLanguage {
  if (typeof window === 'undefined' || !navigator.language) {
    return DEFAULT_LANGUAGE;
  }
  const browserLang = navigator.language.toLowerCase();
  if (browserLang.startsWith('ja')) return 'ja';
  return DEFAULT_LANGUAGE;
}

export function getInitialLanguage(): SupportedLanguage {
  if (typeof window !== 'undefined') {
    try {
      const saved =
        localStorage.getItem(LANGUAGE_STORAGE_KEY) ||
        localStorage.getItem(LEGACY_UI_LANGUAGE_STORAGE_KEY) ||
        localStorage.getItem(LEGACY_LANGUAGE_STORAGE_KEY);
      if (saved) {
        if (isSupportedLanguage(saved)) {
          return saved;
        }
        // Safely normalize previously saved unsupported interface language preferences to English
        localStorage.setItem(LANGUAGE_STORAGE_KEY, 'en');
        if (localStorage.getItem(LEGACY_UI_LANGUAGE_STORAGE_KEY)) {
          localStorage.setItem(LEGACY_UI_LANGUAGE_STORAGE_KEY, 'en');
        }
        if (localStorage.getItem(LEGACY_LANGUAGE_STORAGE_KEY)) {
          localStorage.setItem(LEGACY_LANGUAGE_STORAGE_KEY, 'en');
        }
        return 'en';
      }
    } catch {
      // ignore storage errors
    }
    return detectBrowserLanguage();
  }
  return DEFAULT_LANGUAGE;
}

export function getTranslation(lang: SupportedLanguage): TranslationSchema {
  return translations[lang] || translations.en;
}
