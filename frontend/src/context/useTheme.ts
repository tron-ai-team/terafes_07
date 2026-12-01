import { useEffect, useLayoutEffect, useState } from 'react';

export const THEME_OPTIONS = ['light', 'dark', 'system'] as const;
export type Theme = (typeof THEME_OPTIONS)[number];

const storageKey = 'tron_theme';
const systemDark = '(prefers-color-scheme: dark)';

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved === 'light' || saved === 'dark') return saved;
    } catch { /* Storage can be disabled. */ }
    return 'system';
  });

  useLayoutEffect(() => {
    const media = window.matchMedia(systemDark);
    const apply = () => {
      const dark = theme === 'dark' || (theme === 'system' && media.matches);
      document.documentElement.classList.toggle('dark', dark);
      document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
    };
    apply();
    media.addEventListener('change', apply);
    try { localStorage.setItem(storageKey, theme); } catch { /* Keep the session preference. */ }
    return () => media.removeEventListener('change', apply);
  }, [theme]);

  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key !== storageKey && event.key !== null) return;
      setTheme(event.newValue === 'light' || event.newValue === 'dark' ? event.newValue : 'system');
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);

  return { theme, setTheme };
}
