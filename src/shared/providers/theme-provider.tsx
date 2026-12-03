'use client';

import React, { createContext, useContext, useEffect, useState, useCallback, useMemo } from 'react';

export type Theme = 'system' | 'light' | 'dark';
export type ResolvedTheme = 'light' | 'dark';
export type UiScale = 'compact' | 'default' | 'comfortable';
export type WeekStart = 0 | 1;

export const BRAND_COLOR_PRESETS = {
  blue: { label: 'Precision Blue', hue: 265, colorHex: '#2563eb' },
  emerald: { label: 'Emerald Green', hue: 145, colorHex: '#059669' },
  violet: { label: 'Electric Violet', hue: 300, colorHex: '#7c3aed' },
  orange: { label: 'Tangerine Orange', hue: 45, colorHex: '#ea580c' },
  rose: { label: 'Coral Rose', hue: 15, colorHex: '#e11d48' },
  amber: { label: 'Warm Amber', hue: 75, colorHex: '#d97706' },
} as const;

export const UI_SCALE_PRESETS = {
  compact: { label: 'Compact (92%)', fontSize: '92%' },
  default: { label: 'Default (100%)', fontSize: '100%' },
  comfortable: { label: 'Comfortable (108%)', fontSize: '108%' },
} as const;

export type BrandPresetKey = keyof typeof BRAND_COLOR_PRESETS;

export const DEFAULT_BRAND_HUE = 265;

interface ThemeContextValue {
  theme: Theme;
  resolvedTheme: ResolvedTheme;
  setTheme: (theme: Theme) => void;
  brandHue: number;
  setBrandHue: (hue: number) => void;
  brandPreset: BrandPresetKey | 'custom';
  setBrandPreset: (preset: BrandPresetKey) => void;
  uiScale: UiScale;
  setUiScale: (scale: UiScale) => void;
  weekStart: WeekStart;
  setWeekStart: (weekStart: WeekStart) => void;
  timezone: string;
  setTimezone: (timezone: string) => void;
  reduceMotion: boolean;
  setReduceMotion: (reduceMotion: boolean) => void;
}

const STORAGE_KEY = 'flux-theme';
const BRAND_HUE_KEY = 'flux-brand-hue';
const UI_SCALE_KEY = 'flux-ui-scale';
const WEEK_START_KEY = 'flux-week-start';
const TIMEZONE_KEY = 'flux-timezone';
const REDUCE_MOTION_KEY = 'flux-reduce-motion';

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

function getSystemTheme(): ResolvedTheme {
  if (typeof window === 'undefined') return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function resolvePresetFromHue(hue: number): BrandPresetKey | 'custom' {
  for (const [key, preset] of Object.entries(BRAND_COLOR_PRESETS)) {
    if (preset.hue === hue) {
      return key as BrandPresetKey;
    }
  }
  return 'custom';
}

function isUiScale(val: string | null): val is UiScale {
  return val === 'compact' || val === 'default' || val === 'comfortable';
}

function parseWeekStart(val: string | null): WeekStart | null {
  if (val === '0') return 0;
  if (val === '1') return 1;
  return null;
}

export function ThemeProvider({
  children,
  defaultTheme = 'system',
  defaultBrandHue = DEFAULT_BRAND_HUE,
  defaultUiScale = 'default',
  defaultWeekStart = 1,
  defaultTimezone = 'Asia/Ho_Chi_Minh',
}: {
  children: React.ReactNode;
  defaultTheme?: Theme;
  defaultBrandHue?: number;
  defaultUiScale?: UiScale;
  defaultWeekStart?: WeekStart;
  defaultTimezone?: string;
}) {
  const [theme, setThemeState] = useState<Theme>(() => {
    if (typeof window === 'undefined') return defaultTheme;
    try {
      const stored = localStorage.getItem(STORAGE_KEY) as Theme | null;
      if (stored && ['system', 'light', 'dark'].includes(stored)) {
        return stored;
      }
    } catch {
      // localStorage may be unavailable
    }
    return defaultTheme;
  });

  const [brandHue, setBrandHueState] = useState<number>(() => {
    if (typeof window === 'undefined') return defaultBrandHue;
    try {
      const stored = localStorage.getItem(BRAND_HUE_KEY);
      if (stored) {
        const parsed = Number(stored);
        if (!Number.isNaN(parsed) && parsed >= 0 && parsed <= 360) {
          return parsed;
        }
      }
    } catch {
      // localStorage may be unavailable
    }
    return defaultBrandHue;
  });

  const [uiScale, setUiScaleState] = useState<UiScale>(() => {
    if (typeof window === 'undefined') return defaultUiScale;
    try {
      const stored = localStorage.getItem(UI_SCALE_KEY);
      if (isUiScale(stored)) {
        return stored;
      }
    } catch {
      // localStorage may be unavailable
    }
    return defaultUiScale;
  });

  const [weekStart, setWeekStartState] = useState<WeekStart>(() => {
    if (typeof window === 'undefined') return defaultWeekStart;
    try {
      const stored = parseWeekStart(localStorage.getItem(WEEK_START_KEY));
      if (stored !== null) {
        return stored;
      }
    } catch {
      // localStorage may be unavailable
    }
    return defaultWeekStart;
  });

  const [timezone, setTimezoneState] = useState<string>(() => {
    if (typeof window === 'undefined') return defaultTimezone;
    let stored: string | null = null;
    try {
      stored = localStorage.getItem(TIMEZONE_KEY);
    } catch (_err) {
      // localStorage may be unavailable
    }
    if (stored && stored.trim().length > 0 && stored !== 'auto') {
      return stored;
    }
    return defaultTimezone;
  });

  const [reduceMotion, setReduceMotionState] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return localStorage.getItem(REDUCE_MOTION_KEY) === 'true';
    } catch {
      // localStorage may be unavailable
    }
    return false;
  });

  const [resolvedTheme, setResolvedTheme] = useState<ResolvedTheme>('light');

  // Apply light / dark theme class
  useEffect(() => {
    const applyTheme = () => {
      const activeResolved: ResolvedTheme =
        theme === 'system' ? getSystemTheme() : theme;

      setResolvedTheme(activeResolved);

      const root = document.documentElement;
      if (activeResolved === 'dark') {
        root.classList.add('dark');
      } else {
        root.classList.remove('dark');
      }
    };

    applyTheme();

    if (theme === 'system') {
      const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
      const handleChange = () => {
        applyTheme();
      };
      mediaQuery.addEventListener('change', handleChange);
      return () => mediaQuery.removeEventListener('change', handleChange);
    }
  }, [theme]);

  // Apply --brand-hue dynamically to root document element
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const root = document.documentElement;
    root.style.setProperty('--brand-hue', `${brandHue}`);
  }, [brandHue]);

  // Apply root font-size percentage for proportional rem scaling
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const root = document.documentElement;
    if (uiScale === 'default') {
      root.style.removeProperty('font-size');
    } else {
      root.style.fontSize = UI_SCALE_PRESETS[uiScale].fontSize;
    }
  }, [uiScale]);

  // Cross-tab synchronization for theme, brandHue, and uiScale via StorageEvent
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY && e.newValue) {
        if (e.newValue === 'light' || e.newValue === 'dark' || e.newValue === 'system') {
          const nextTheme = e.newValue as Theme;
          setThemeState((prev) => (prev === nextTheme ? prev : nextTheme));
        }
      } else if (e.key === BRAND_HUE_KEY && e.newValue) {
        const parsed = Number(e.newValue);
        if (!Number.isNaN(parsed) && parsed >= 0 && parsed <= 360) {
          const validHue = Math.round(parsed);
          setBrandHueState((prev) => (prev === validHue ? prev : validHue));
        }
      } else if (e.key === UI_SCALE_KEY && isUiScale(e.newValue)) {
        const nextScale = e.newValue;
        setUiScaleState((prev) => (prev === nextScale ? prev : nextScale));
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const setTheme = useCallback((newTheme: Theme) => {
    setThemeState((prev) => (prev === newTheme ? prev : newTheme));
    try {
      localStorage.setItem(STORAGE_KEY, newTheme);
    } catch {
      // Storage access error handling
    }
  }, []);

  const setBrandHue = useCallback((hue: number) => {
    const validHue = Math.min(360, Math.max(0, Math.round(hue)));
    setBrandHueState((prev) => (prev === validHue ? prev : validHue));
    if (typeof window !== 'undefined') {
      document.documentElement.style.setProperty('--brand-hue', `${validHue}`);
    }
    try {
      localStorage.setItem(BRAND_HUE_KEY, `${validHue}`);
    } catch (_err) {
      // Storage access error handling
    }
  }, []);

  const setBrandPreset = useCallback((preset: BrandPresetKey) => {
    const targetPreset = BRAND_COLOR_PRESETS[preset];
    if (targetPreset) {
      setBrandHue(targetPreset.hue);
    }
  }, [setBrandHue]);

  const setUiScale = useCallback((nextScale: UiScale) => {
    setUiScaleState((prev) => (prev === nextScale ? prev : nextScale));
    try {
      localStorage.setItem(UI_SCALE_KEY, nextScale);
    } catch (_err) {
      // Storage access error handling
    }
  }, []);

  const setWeekStart = useCallback((nextWeekStart: WeekStart) => {
    setWeekStartState((prev) => (prev === nextWeekStart ? prev : nextWeekStart));
    try {
      localStorage.setItem(WEEK_START_KEY, `${nextWeekStart}`);
    } catch (_err) {
      // Storage access error handling
    }
  }, []);

  const setTimezone = useCallback((nextTimezone: string) => {
    setTimezoneState((prev) => (prev === nextTimezone ? prev : nextTimezone));
    try {
      localStorage.setItem(TIMEZONE_KEY, nextTimezone);
    } catch (_err) {
      // Storage access error handling
    }
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (reduceMotion) {
      document.documentElement.dataset.reduceMotion = 'true';
    } else {
      delete document.documentElement.dataset.reduceMotion;
    }
  }, [reduceMotion]);

  const setReduceMotion = useCallback((nextReduceMotion: boolean) => {
    setReduceMotionState((prev) => (prev === nextReduceMotion ? prev : nextReduceMotion));
    try {
      localStorage.setItem(REDUCE_MOTION_KEY, String(nextReduceMotion));
    } catch (_err) {
      // Storage access error handling
    }
  }, []);

  const brandPreset = resolvePresetFromHue(brandHue);

  const contextValue = useMemo(
    () => ({
      theme,
      resolvedTheme,
      setTheme,
      brandHue,
      setBrandHue,
      brandPreset,
      setBrandPreset,
      uiScale,
      setUiScale,
      weekStart,
      setWeekStart,
      timezone,
      setTimezone,
      reduceMotion,
      setReduceMotion,
    }),
    [theme, resolvedTheme, setTheme, brandHue, setBrandHue, brandPreset, setBrandPreset, uiScale, setUiScale, weekStart, setWeekStart, timezone, setTimezone, reduceMotion, setReduceMotion],
  );

  return (
    <ThemeContext.Provider value={contextValue}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
}

export function useWeekStart(): WeekStart {
  const context = useContext(ThemeContext);
  return context?.weekStart ?? 1;
}

export function useTimezone(): string {
  const context = useContext(ThemeContext);
  return context?.timezone ?? 'Asia/Ho_Chi_Minh';
}
