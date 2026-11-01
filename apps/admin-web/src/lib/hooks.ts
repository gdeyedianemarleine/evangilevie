import { useEffect, useState } from 'react';

/** Valeur différée (recherche à la frappe). */
export function useDebounce<T>(value: T, delay = 350): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return debounced;
}

/** Statut réseau du navigateur (indicateur hors-ligne). */
export function useOnlineStatus(): boolean {
  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  return online;
}

function safeGet(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function safeSet(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* stockage indisponible */
  }
}

/** Préférence persistée localement (confort par utilisateur uniquement). */
export function useLocalPreference<T extends string>(key: string, initial: T): [T, (v: T) => void] {
  const [value, setValue] = useState<T>(() => (safeGet(key) as T | null) ?? initial);
  const update = (v: T) => {
    setValue(v);
    safeSet(key, v);
  };
  return [value, update];
}

export type ThemeMode = 'light' | 'dark' | 'system';
const THEME_KEY = 'evangile_admin_theme';

export function applyTheme(mode: ThemeMode) {
  const root = document.documentElement;
  if (mode === 'system') root.removeAttribute('data-theme');
  else root.setAttribute('data-theme', mode);
}

export function initTheme() {
  applyTheme(((safeGet(THEME_KEY) as ThemeMode | null) ?? 'system'));
}

export function useTheme(): [ThemeMode, (m: ThemeMode) => void, boolean] {
  const [mode, setMode] = useLocalPreference<ThemeMode>(THEME_KEY, 'system');
  const [systemDark, setSystemDark] = useState(
    typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches,
  );
  useEffect(() => {
    applyTheme(mode);
  }, [mode]);
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!mq) return;
    const fn = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener('change', fn);
    return () => mq.removeEventListener('change', fn);
  }, []);
  const isDark = mode === 'dark' || (mode === 'system' && systemDark);
  return [mode, setMode, isDark];
}
