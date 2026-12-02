import { useCallback, useEffect, useLayoutEffect, useState } from 'react';

export const THEME_OPTIONS = ['light', 'dark', 'system'] as const;
export type Theme = (typeof THEME_OPTIONS)[number];

const storageKey = 'tron_theme_explicit';
const legacyStorageKey = 'tron_theme';
const systemDark = '(prefers-color-scheme: dark)';

// PR #39 wrote "system" on mount, so only legacy Light and Dark prove a choice.
// Keep this resolution order in sync with the first-paint script in index.html.
function readTheme(): Theme {
  try {
    const explicit = localStorage.getItem(storageKey);
    if (explicit === 'light' || explicit === 'dark' || explicit === 'system') return explicit;
    const legacy = localStorage.getItem(legacyStorageKey);
    if (legacy === 'light' || legacy === 'dark') return legacy;
  } catch { /* Storage can be disabled. */ }
  return 'light';
}

export function useTheme() {
  const [theme, setActiveTheme] = useState(readTheme);
  const setTheme = useCallback((selected: Theme) => {
    setActiveTheme(selected);
    try { localStorage.setItem(storageKey, selected); } catch { /* Keep the session preference. */ }
  }, []);

  useLayoutEffect(() => {
    const media = window.matchMedia(systemDark);
    const apply = () => {
      const dark = theme === 'dark' || (theme === 'system' && media.matches);
      document.documentElement.classList.toggle('dark', dark);
      document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
    };
    apply();
    if (theme === 'system') {
      media.addEventListener('change', apply);
      return () => media.removeEventListener('change', apply);
    }
  }, [theme]);

  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key === storageKey || event.key === legacyStorageKey || event.key === null) {
        setActiveTheme(readTheme());
      }
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);

  return { theme, setTheme };
}
