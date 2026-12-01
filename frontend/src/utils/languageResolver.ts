/**
 * TRON AI — Centralized Unified Experience Language Resolver
 *
 * Single Source of Truth for language selection across TRON AI:
 * - Controls UI display behavior (Japanese for 'ja', English for all others)
 * - Controls AI conversational language (Chat, Voice, Interview, Agent explanations)
 * - Enforces zero mixed-language UI
 * - Provides native display labels and accessibility metadata
 */

import type { SupportedLanguage } from '../locales/types';
export type { SupportedLanguage };
export type UILocale = 'en' | 'ja' | 'bn' | 'ne' | 'my';

export interface LanguageDefinition {
  code: SupportedLanguage;
  label: string;
  nativeName: string;
  uiLocale: UILocale;
  aiLanguage: SupportedLanguage;
}

export interface LanguageResolution {
  selectedLanguage: SupportedLanguage;
  uiLocale: UILocale;
  aiLanguage: SupportedLanguage;
  label: string;
  nativeName: string;
}

/**
 * Canonical list of supported languages with strict native naming:
 * - English
 * - 日本語
 * - বাংলা
 * - नेपाली
 * - မြန်မာဘာသာ
 */
export const SUPPORTED_LANGUAGES: readonly LanguageDefinition[] = [
  {
    code: 'en',
    label: 'English',
    nativeName: 'English',
    uiLocale: 'en',
    aiLanguage: 'en',
  },
  {
    code: 'ja',
    label: 'Japanese',
    nativeName: '日本語',
    uiLocale: 'ja',
    aiLanguage: 'ja',
  },
  {
    code: 'bn',
    label: 'Bengali',
    nativeName: 'বাংলা',
    uiLocale: 'bn',
    aiLanguage: 'bn',
  },
  {
    code: 'ne',
    label: 'Nepali',
    nativeName: 'नेपाली',
    uiLocale: 'ne',
    aiLanguage: 'ne',
  },
  {
    code: 'my',
    label: 'Burmese',
    nativeName: 'မြန်မာဘာသာ',
    uiLocale: 'my',
    aiLanguage: 'my',
  },
] as const;

/**
 * Storage key for global language selection
 */
export const LANGUAGE_STORAGE_KEY = 'tron_selected_language';
export const LEGACY_LANGUAGE_STORAGE_KEY = 'tron_ui_language';

/**
 * Type guard for supported language codes
 */
export function isSupportedLanguage(lang: unknown): lang is SupportedLanguage {
  return typeof lang === 'string' && SUPPORTED_LANGUAGES.some((l) => l.code === lang);
}

/**
 * Centralized Language Resolver
 */
export function resolveLanguage(code?: string | null): LanguageResolution {
  const match = SUPPORTED_LANGUAGES.find((l) => l.code === code);
  const def = match || SUPPORTED_LANGUAGES[0]; // fallback to English

  return {
    selectedLanguage: def.code,
    uiLocale: def.uiLocale,
    aiLanguage: def.aiLanguage,
    label: def.label,
    nativeName: def.nativeName,
  };
}

/**
 * Resolves the Interview language identifier for backend contracts.
 * Interview Practice officially supports Japanese and English only; other UI
 * languages fall back to English instead of sending an unsupported option.
 */
export function resolveInterviewLanguage(code: SupportedLanguage): 'japanese' | 'english' {
  return code === 'ja' ? 'japanese' : 'english';
}
