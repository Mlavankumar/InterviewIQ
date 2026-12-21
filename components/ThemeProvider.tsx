"use client";

import * as React from "react";

export type Theme = "light" | "dark" | "system";

const STORAGE_KEY = "interviewiqplus-theme";

interface Ctx {
  theme: Theme;
  resolved: "light" | "dark";
  setTheme: (t: Theme) => void;
}

const ThemeContext = React.createContext<Ctx | null>(null);

/**
 * Theme state.
 *
 * The class is applied to <html> by the blocking script in the document head
 * (see `themeScript`), before first paint. This provider only keeps React in
 * sync and writes the preference — it must never be the thing that first
 * applies the class, or every navigation would flash the wrong theme.
 *
 * Because the class lives on <html> and every component styles itself with
 * theme tokens, there is no way for one page to stay light while another goes
 * dark: there is a single source of truth and no per-page overrides.
 */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = React.useState<Theme>("system");
  const [resolved, setResolved] = React.useState<"light" | "dark">("light");

  const apply = React.useCallback((next: Theme) => {
    const prefersDark =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches;
    const effective = next === "system" ? (prefersDark ? "dark" : "light") : next;
    document.documentElement.classList.toggle("dark", effective === "dark");
    document.documentElement.style.colorScheme = effective;
    setResolved(effective);
  }, []);

  // Adopt whatever the blocking script already decided.
  React.useEffect(() => {
    let stored: Theme = "system";
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw === "light" || raw === "dark" || raw === "system") stored = raw;
    } catch {
      /* Storage can throw in private modes; "system" is a safe default. */
    }
    setThemeState(stored);
    apply(stored);
  }, [apply]);

  // Follow the OS only while the user has chosen "system".
  React.useEffect(() => {
    if (theme !== "system") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => apply("system");
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [theme, apply]);

  const setTheme = React.useCallback(
    (next: Theme) => {
      setThemeState(next);
      apply(next);
      try {
        localStorage.setItem(STORAGE_KEY, next);
      } catch {
        /* Preference simply will not persist; the session still works. */
      }
    },
    [apply],
  );

  const value = React.useMemo(() => ({ theme, resolved, setTheme }), [theme, resolved, setTheme]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): Ctx {
  const ctx = React.useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used inside <ThemeProvider>");
  return ctx;
}

/**
 * Runs before first paint, inlined in <head>.
 * Kept tiny and dependency-free; a failure here must not block rendering.
 */
export const themeScript = `(function(){try{var k="${STORAGE_KEY}",s=localStorage.getItem(k),m=window.matchMedia("(prefers-color-scheme: dark)").matches,d=s==="dark"||((!s||s==="system")&&m);var e=document.documentElement;e.classList.toggle("dark",d);e.style.colorScheme=d?"dark":"light"}catch(_){}})();`;
