"use client";

import { Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";

type Theme = "light" | "dark";
const THEME_KEY = "aerodrift-theme";

function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  try {
    window.localStorage.setItem(THEME_KEY, theme);
  } catch {
    // The selected theme still applies for this page when storage is unavailable.
  }
}

export function AppearanceSetting() {
  const [theme, setTheme] = useState<Theme>("light");

  useEffect(() => {
    try {
      const savedTheme = window.localStorage.getItem(THEME_KEY);
      if (savedTheme === "dark" || savedTheme === "light") {
        setTheme(savedTheme);
        document.documentElement.dataset.theme = savedTheme;
      }
    } catch {
      // Keep the light theme if browser storage is unavailable.
    }
  }, []);

  const chooseTheme = (nextTheme: Theme) => {
    setTheme(nextTheme);
    applyTheme(nextTheme);
  };

  return (
    <section className="panel-white mt-6 p-5" aria-labelledby="appearance-title">
      <p className="eyebrow">Display</p>
      <h2 id="appearance-title" className="mt-1 font-display text-xl font-bold tracking-[-0.04em] text-ink">Appearance</h2>
      <p className="mt-1 text-sm leading-6 text-muted">Choose the theme for AeroDrift on this device.</p>
      <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Color theme">
        <button type="button" aria-pressed={theme === "light"} onClick={() => chooseTheme("light")}
          className={`inline-flex min-h-10 items-center gap-2 rounded-lg border px-4 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest ${theme === "light" ? "border-forest bg-surface-muted text-ink" : "border-line bg-paper text-muted hover:text-ink"}`}>
          <Sun aria-hidden="true" size={16} /> Light
        </button>
        <button type="button" aria-pressed={theme === "dark"} onClick={() => chooseTheme("dark")}
          className={`inline-flex min-h-10 items-center gap-2 rounded-lg border px-4 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest ${theme === "dark" ? "border-forest bg-surface-muted text-ink" : "border-line bg-paper text-muted hover:text-ink"}`}>
          <Moon aria-hidden="true" size={16} /> Dark
        </button>
      </div>
    </section>
  );
}
