import { MAX_STROKES, course } from "./course";

export type Scores = (number | null)[][];

export type ResultTone = "ace" | "good" | "par" | "meh";

export function scoreLabel(
  strokes: number,
  par: number,
  holedOut: boolean,
  maxStrokes = MAX_STROKES,
): { label: string; tone: ResultTone } {
  if (!holedOut) return { label: `Max ${maxStrokes}`, tone: "meh" };
  if (strokes === 1) return { label: "Hole-in-One", tone: "ace" };
  const diff = strokes - par;
  if (diff <= -3) return { label: "Albatross", tone: "ace" };
  if (diff === -2) return { label: "Eagle", tone: "good" };
  if (diff === -1) return { label: "Birdie", tone: "good" };
  if (diff === 0) return { label: "Par", tone: "par" };
  if (diff === 1) return { label: "Bogey", tone: "meh" };
  if (diff === 2) return { label: "Double Bogey", tone: "meh" };
  return { label: diff === 3 ? "Triple Bogey" : `+${diff}`, tone: "meh" };
}

export function formatToPar(diff: number) {
  if (diff === 0) return "E";
  return diff > 0 ? `+${diff}` : `${diff}`;
}

export type Totals = {
  front: number | null;
  back: number | null;
  total: number | null;
  /** Strokes minus par over holes actually played. */
  toPar: number;
  played: number;
};

function sum(values: (number | null)[]) {
  const played = values.filter((s): s is number => s !== null);
  return played.length ? played.reduce((a, b) => a + b, 0) : null;
}

export function totalsFor(row: (number | null)[]): Totals {
  const toPar = row.reduce<number>((acc, s, i) => (s === null ? acc : acc + s - course[i].par), 0);
  return {
    front: sum(row.slice(0, 9)),
    back: sum(row.slice(9)),
    total: sum(row),
    toPar,
    played: row.filter((s) => s !== null).length,
  };
}

/** Holes where the player beat or matched par by the widest margin. */
export function bestHoles(row: (number | null)[], limit = 3) {
  return row
    .map((strokes, i) => ({ hole: course[i], strokes }))
    .filter((h): h is { hole: (typeof course)[number]; strokes: number } => h.strokes !== null)
    .filter((h) => h.strokes <= h.hole.par)
    .sort((a, b) => a.strokes - a.hole.par - (b.strokes - b.hole.par) || a.strokes - b.strokes)
    .slice(0, limit);
}

export function emptyScores(players: number): Scores {
  return Array.from({ length: players }, () => Array<number | null>(course.length).fill(null));
}
