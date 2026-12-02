import { describe, expect, it } from "vitest";
import { parseTheme, resolveTheme, THEME_KEY, themeScript } from "./theme";

describe("parseTheme", () => {
  it("accepts the three choices and falls back to system", () => {
    expect(parseTheme("light")).toBe("light");
    expect(parseTheme("dark")).toBe("dark");
    expect(parseTheme("system")).toBe("system");
    expect(parseTheme(null)).toBe("system");
    expect(parseTheme("purple")).toBe("system");
  });
});

describe("resolveTheme", () => {
  it("follows the phone only for system", () => {
    expect(resolveTheme("system", true)).toBe("dark");
    expect(resolveTheme("system", false)).toBe("light");
    expect(resolveTheme("dark", false)).toBe("dark");
    expect(resolveTheme("light", true)).toBe("light");
  });
});

describe("themeScript", () => {
  it("is a self-contained snippet that reads the saved choice and never throws", () => {
    const s = themeScript();
    expect(s).toContain(THEME_KEY);
    expect(s).toContain("prefers-color-scheme: dark");
    expect(s).toContain("try");
    // Runs as-is: sets the class on <html> before the first paint.
    const classes = new Set<string>();
    const doc = {
      documentElement: { classList: { toggle: (c: string, on: boolean) => (on ? classes.add(c) : classes.delete(c)) }, style: {} as Record<string, string> },
    };
    const win = { localStorage: { getItem: () => "dark" }, matchMedia: () => ({ matches: false }) };
    new Function("window", "document", "localStorage", s)(win, doc, win.localStorage);
    expect(classes.has("dark")).toBe(true);
  });
});
