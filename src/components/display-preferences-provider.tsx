"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";

export type DisplayDensity = "compact" | "comfortable" | "spacious";
export type FontScaleOption = 0.92 | 1 | 1.08 | 1.15;
export type WorkspaceId =
  | "home"
  | "order_desk"
  | "marketing"
  | "team_creative"
  | "ai_intelligence"
  | "reports"
  | "settings";

export interface RecentPageEntry {
  href: string;
  label: string;
  visitedAt: string;
}

interface DisplayPreferences {
  density: DisplayDensity;
  fontScale: FontScaleOption;
  favorites: string[];
  recentPages: RecentPageEntry[];
  defaultWorkspace: WorkspaceId;
  secondaryWidth: number;
  secondaryCollapsed: boolean;
}

const DEFAULT_PREFS: DisplayPreferences = {
  density: "comfortable",
  fontScale: 1,
  favorites: ["/", "/orders", "/marketing/whatsapp", "/ai"],
  recentPages: [],
  defaultWorkspace: "home",
  secondaryWidth: 248,
  secondaryCollapsed: false,
};

const STORAGE_KEY = "kc_display_prefs_v3";

interface DisplayContextValue extends DisplayPreferences {
  setDensity: (d: DisplayDensity) => void;
  setFontScale: (s: FontScaleOption) => void;
  toggleFavorite: (href: string) => void;
  recordVisit: (href: string, label: string) => void;
  setDefaultWorkspace: (ws: WorkspaceId) => void;
  setSecondaryWidth: (w: number) => void;
  setSecondaryCollapsed: (c: boolean) => void;
}

const DisplayContext = createContext<DisplayContextValue>({
  ...DEFAULT_PREFS,
  setDensity: () => {},
  setFontScale: () => {},
  toggleFavorite: () => {},
  recordVisit: () => {},
  setDefaultWorkspace: () => {},
  setSecondaryWidth: () => {},
  setSecondaryCollapsed: () => {},
});

function applyDomPreferences(density: DisplayDensity, fontScale: FontScaleOption) {
  if (typeof document === "undefined") return;
  document.documentElement.dataset.density = density;
  document.documentElement.style.setProperty("--kc-font-scale", String(fontScale));
}

export function DisplayPreferencesProvider({ children }: { children: React.ReactNode }) {
  const [prefs, setPrefs] = useState<DisplayPreferences>(DEFAULT_PREFS);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<DisplayPreferences>;
        const next: DisplayPreferences = {
          density:
            parsed.density === "compact" ||
            parsed.density === "comfortable" ||
            parsed.density === "spacious"
              ? parsed.density
              : DEFAULT_PREFS.density,
          fontScale:
            parsed.fontScale === 0.92 ||
            parsed.fontScale === 1 ||
            parsed.fontScale === 1.08 ||
            parsed.fontScale === 1.15
              ? parsed.fontScale
              : DEFAULT_PREFS.fontScale,
          favorites: Array.isArray(parsed.favorites)
            ? parsed.favorites.slice(0, 12)
            : DEFAULT_PREFS.favorites,
          recentPages: Array.isArray(parsed.recentPages)
            ? parsed.recentPages.slice(0, 6)
            : [],
          defaultWorkspace: parsed.defaultWorkspace || DEFAULT_PREFS.defaultWorkspace,
          secondaryWidth:
            typeof parsed.secondaryWidth === "number"
              ? Math.max(216, Math.min(340, parsed.secondaryWidth))
              : DEFAULT_PREFS.secondaryWidth,
          secondaryCollapsed: Boolean(parsed.secondaryCollapsed),
        };
        setPrefs(next);
        applyDomPreferences(next.density, next.fontScale);
        return;
      }
    } catch {
      // ignore storage errors
    }
    applyDomPreferences(DEFAULT_PREFS.density, DEFAULT_PREFS.fontScale);
  }, []);

  const persist = useCallback((updater: (prev: DisplayPreferences) => DisplayPreferences) => {
    setPrefs((prev) => {
      const next = updater(prev);
      applyDomPreferences(next.density, next.fontScale);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore quota errors
      }
      return next;
    });
  }, []);

  const setDensity = useCallback(
    (density: DisplayDensity) => persist((p) => ({ ...p, density })),
    [persist]
  );

  const setFontScale = useCallback(
    (fontScale: FontScaleOption) => persist((p) => ({ ...p, fontScale })),
    [persist]
  );

  const toggleFavorite = useCallback(
    (href: string) =>
      persist((p) => {
        const exists = p.favorites.includes(href);
        const favorites = exists
          ? p.favorites.filter((f) => f !== href)
          : [href, ...p.favorites].slice(0, 12);
        return { ...p, favorites };
      }),
    [persist]
  );

  const recordVisit = useCallback(
    (href: string, label: string) =>
      persist((p) => {
        if (!href || href === "/login") return p;
        if (p.recentPages[0]?.href === href) return p;
        const filtered = p.recentPages.filter((r) => r.href !== href);
        return {
          ...p,
          recentPages: [
            { href, label, visitedAt: new Date().toISOString() },
            ...filtered,
          ].slice(0, 5),
        };
      }),
    [persist]
  );

  const setDefaultWorkspace = useCallback(
    (defaultWorkspace: WorkspaceId) => persist((p) => ({ ...p, defaultWorkspace })),
    [persist]
  );

  const setSecondaryWidth = useCallback(
    (w: number) =>
      persist((p) => ({
        ...p,
        secondaryWidth: Math.max(216, Math.min(340, Math.round(w))),
      })),
    [persist]
  );

  const setSecondaryCollapsed = useCallback(
    (secondaryCollapsed: boolean) => persist((p) => ({ ...p, secondaryCollapsed })),
    [persist]
  );

  return (
    <DisplayContext.Provider
      value={{
        ...prefs,
        setDensity,
        setFontScale,
        toggleFavorite,
        recordVisit,
        setDefaultWorkspace,
        setSecondaryWidth,
        setSecondaryCollapsed,
      }}
    >
      {children}
    </DisplayContext.Provider>
  );
}

export function useDisplayPreferences() {
  return useContext(DisplayContext);
}
