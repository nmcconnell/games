import type { CSSProperties } from "react";

/**
 * Sunlit lakefront overrides for the app's semantic tokens, scoped to the
 * page wrapper so `bg-primary`, `text-muted-foreground`, etc. re-theme
 * without touching globals.css. Always light: the course is played in daylight.
 */
export const lakefrontTheme = {
  colorScheme: "light",
  "--background": "oklch(0.972 0.014 88)",
  "--foreground": "oklch(0.25 0.035 160)",
  "--surface": "oklch(0.993 0.006 88)",
  "--surface-foreground": "oklch(0.25 0.035 160)",
  "--muted": "oklch(0.945 0.017 88)",
  "--muted-foreground": "oklch(0.47 0.03 155)",
  "--border": "oklch(0.885 0.02 86)",
  "--input": "oklch(0.83 0.024 86)",
  "--ring": "oklch(0.56 0.12 238)",
  "--primary": "oklch(0.5 0.105 156)",
  "--primary-hover": "oklch(0.44 0.1 156)",
  "--primary-foreground": "oklch(0.99 0.005 120)",
  "--secondary": "oklch(0.93 0.03 230)",
  "--secondary-hover": "oklch(0.89 0.04 230)",
  "--secondary-foreground": "oklch(0.32 0.07 240)",
  "--success": "oklch(0.55 0.12 156)",
  "--warning": "oklch(0.68 0.14 75)",
  "--danger": "oklch(0.55 0.2 25)",
  "--danger-hover": "oklch(0.5 0.2 25)",
  "--danger-foreground": "oklch(0.99 0 0)",
  "--shadow-color": "oklch(0.3 0.04 150 / 0.08)",
} as CSSProperties;

/** Ball colours for pass-and-play, in turn order. */
export const PLAYER_BALLS = [
  { color: "#ffffff", name: "White" },
  { color: "#ffd23f", name: "Mustard" },
  { color: "#7fd1f5", name: "Lake blue" },
  { color: "#ff8a7a", name: "Coral" },
] as const;
