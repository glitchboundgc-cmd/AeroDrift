"use client";

import { useEffect } from "react";

export function ThemeInitializer() {
  useEffect(() => {
    try {
      const theme = window.localStorage.getItem("aerodrift-theme");
      if (theme === "dark" || theme === "light") {
        document.documentElement.dataset.theme = theme;
      }
    } catch {
      // Keep the default light theme when browser storage is unavailable.
    }
  }, []);

  return null;
}
