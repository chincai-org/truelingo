import { describe, expect, it, vi } from "vitest";
import {
  currentTheme,
  normalizeThemePreference,
  readThemePreference,
  resolveTheme,
  THEME_STORAGE_KEY,
  type ThemeStorage,
  writeThemePreference,
} from "../../src/ui/theme";

function storage(initial?: string): ThemeStorage & {
  readonly setItem: ReturnType<typeof vi.fn>;
} {
  let value = initial ?? null;
  return {
    getItem: (key) => (key === THEME_STORAGE_KEY ? value : null),
    setItem: vi.fn((key: string, next: string) => {
      if (key === THEME_STORAGE_KEY) {
        value = next;
      }
    }),
  };
}

describe("theme preference", () => {
  it("accepts only known preferences", () => {
    expect(normalizeThemePreference("dark")).toBe("dark");
    expect(normalizeThemePreference("light")).toBe("light");
    expect(normalizeThemePreference("system")).toBe("system");
    expect(normalizeThemePreference("sepia")).toBe("system");
    expect(normalizeThemePreference(undefined)).toBe("system");
  });

  it("resolves the system preference and explicit choices", () => {
    expect(resolveTheme("system", true)).toBe("dark");
    expect(resolveTheme("system", false)).toBe("light");
    expect(resolveTheme("light", true)).toBe("light");
    expect(resolveTheme("dark", false)).toBe("dark");
  });

  it("reads, writes, and tolerates unavailable storage", () => {
    const fake = storage("dark");
    expect(readThemePreference(fake)).toBe("dark");

    writeThemePreference("light", fake);
    expect(fake.setItem).toHaveBeenCalledWith(THEME_STORAGE_KEY, "light");
    expect(readThemePreference(fake)).toBe("light");

    const broken: ThemeStorage = {
      getItem() {
        throw new Error("blocked");
      },
      setItem() {
        throw new Error("blocked");
      },
    };
    expect(readThemePreference(broken)).toBe("system");
    expect(() => writeThemePreference("dark", broken)).not.toThrow();
  });

  it("resolves the current theme from stored preference", () => {
    expect(currentTheme(storage("dark"), false)).toBe("dark");
    expect(currentTheme(storage("light"), true)).toBe("light");
    expect(currentTheme(storage(), true)).toBe("dark");
  });
});
