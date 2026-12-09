export type Theme = "light" | "dark";
export type ThemePreference = Theme | "system";

export const THEME_STORAGE_KEY = "truelingo.theme";

const PREFERENCES: readonly ThemePreference[] = ["system", "light", "dark"];

export interface ThemeStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function defaultStorage(): ThemeStorage | undefined {
  try {
    return typeof localStorage === "undefined" ? undefined : localStorage;
  } catch {
    return undefined;
  }
}

export function normalizeThemePreference(value: unknown): ThemePreference {
  return typeof value === "string" &&
    (PREFERENCES as readonly string[]).includes(value)
    ? (value as ThemePreference)
    : "system";
}

export function resolveTheme(preference: unknown, prefersDark: boolean): Theme {
  const normalized = normalizeThemePreference(preference);
  if (normalized === "system") {
    return prefersDark ? "dark" : "light";
  }
  return normalized;
}

export function systemPrefersDark(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-color-scheme: dark)").matches
  );
}

export function readThemePreference(
  storage: ThemeStorage | undefined = defaultStorage(),
): ThemePreference {
  try {
    return normalizeThemePreference(storage?.getItem(THEME_STORAGE_KEY));
  } catch {
    return "system";
  }
}

export function writeThemePreference(
  preference: ThemePreference,
  storage: ThemeStorage | undefined = defaultStorage(),
): void {
  try {
    storage?.setItem(THEME_STORAGE_KEY, normalizeThemePreference(preference));
  } catch {
    // Private browsing and file:// can deny localStorage. The applied theme
    // still works for the current page; only persistence is unavailable.
  }
}

export function currentTheme(
  storage: ThemeStorage | undefined = defaultStorage(),
  prefersDark: boolean = systemPrefersDark(),
): Theme {
  return resolveTheme(readThemePreference(storage), prefersDark);
}

export function applyTheme(theme: Theme): void {
  if (typeof document === "undefined") {
    return;
  }
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.style.colorScheme = theme;
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", theme === "dark" ? "#121714" : "#1f6f5c");
}

export function initializeTheme(): Theme {
  const theme = currentTheme();
  applyTheme(theme);
  return theme;
}

export function toggleTheme(
  storage: ThemeStorage | undefined = defaultStorage(),
  prefersDark: boolean = systemPrefersDark(),
): Theme {
  const next = currentTheme(storage, prefersDark) === "dark" ? "light" : "dark";
  writeThemePreference(next, storage);
  applyTheme(next);
  return next;
}
