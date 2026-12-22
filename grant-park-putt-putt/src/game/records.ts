import type { RoundMode } from "./challenge";

const KEY = "grant-park-putt-putt-bests-v1";

export type PersonalBests = {
  dayRound: number | null;
  nightRound: number | null;
  holes: (number | null)[];
};

const empty: PersonalBests = {
  dayRound: null,
  nightRound: null,
  holes: Array.from({ length: 18 }, () => null),
};

let cachedRaw: string | null = null;
let cached: PersonalBests = empty;

export function loadBests(): PersonalBests {
  if (typeof window === "undefined") return empty;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (raw === cachedRaw) return cached;
    cachedRaw = raw;
    if (!raw) {
      cached = { ...empty, holes: [...empty.holes] };
      return cached;
    }
    const parsed = JSON.parse(raw) as Partial<PersonalBests>;
    const holes = Array.from({ length: 18 }, (_, i) => {
      const n = parsed.holes?.[i];
      return typeof n === "number" && n >= 1 && n <= 6 ? n : null;
    });
    cached = {
      dayRound: typeof parsed.dayRound === "number" ? parsed.dayRound : null,
      nightRound: typeof parsed.nightRound === "number" ? parsed.nightRound : null,
      holes,
    };
    return cached;
  } catch {
    cached = { ...empty, holes: [...empty.holes] };
    return cached;
  }
}

const listeners = new Set<() => void>();

export function subscribeBests(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function serverBests(): PersonalBests | null {
  return null;
}

function save(bests: PersonalBests) {
  const raw = JSON.stringify(bests);
  window.localStorage.setItem(KEY, raw);
  cachedRaw = raw;
  cached = bests;
  for (const listener of listeners) listener();
}

export function rememberHole(holeIndex: number, strokes: number) {
  const current = loadBests();
  const prev = current.holes[holeIndex];
  if (prev !== null && prev <= strokes) return current;
  const bests = { ...current, holes: current.holes.map((n, i) => (i === holeIndex ? strokes : n)) };
  save(bests);
  return bests;
}

export function rememberRound(mode: RoundMode, total: number) {
  const current = loadBests();
  const key = mode === "night" ? "nightRound" : "dayRound";
  if (current[key] !== null && current[key]! <= total) return current;
  const bests = { ...current, holes: [...current.holes], [key]: total };
  save(bests);
  return bests;
}
