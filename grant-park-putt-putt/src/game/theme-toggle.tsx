"use client";

import { useSyncExternalStore } from "react";
import { Button } from "@/components/ui";
import { MoonIcon, SunIcon } from "./icons";
import { THEME_STORAGE_KEY } from "./theme";

type Theme = "light" | "dark";

function savedTheme(): Theme | null {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    return saved === "light" || saved === "dark" ? saved : null;
  } catch {
    return null;
  }
}

function currentTheme(): Theme {
  const attr = document.documentElement.dataset.theme;
  if (attr === "light" || attr === "dark") return attr;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;
}

function subscribe(onStoreChange: () => void) {
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  const onMedia = () => {
    if (savedTheme()) return;
    applyTheme(media.matches ? "dark" : "light");
    onStoreChange();
  };
  media.addEventListener("change", onMedia);
  window.addEventListener("grant-park-theme", onStoreChange);
  return () => {
    media.removeEventListener("change", onMedia);
    window.removeEventListener("grant-park-theme", onStoreChange);
  };
}

export function ThemeToggle() {
  const theme = useSyncExternalStore(subscribe, currentTheme, () => "light" as const);
  const dark = theme === "dark";

  return (
    <Button
      variant="outline"
      size="sm"
      aria-label="Color theme"
      aria-pressed={dark}
      onClick={() => {
        const next = dark ? "light" : "dark";
        try {
          localStorage.setItem(THEME_STORAGE_KEY, next);
        } catch {
          // The choice still applies for this visit if storage is blocked.
        }
        applyTheme(next);
        window.dispatchEvent(new Event("grant-park-theme"));
      }}
    >
      <span aria-hidden className="theme-icon-light inline-flex">
        <MoonIcon />
      </span>
      <span aria-hidden className="theme-icon-dark">
        <SunIcon />
      </span>
      <span aria-hidden className="theme-label-light">
        Dark mode
      </span>
      <span aria-hidden className="theme-label-dark">
        Light mode
      </span>
    </Button>
  );
}
