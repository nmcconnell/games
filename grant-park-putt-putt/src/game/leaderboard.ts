import { coursePar } from "./course";
import { chicagoDate, maxStrokesFor, type RoundMode } from "./challenge";

export type BoardRow = {
  name: string;
  total: number;
  toPar: number;
  playedOn: string;
};

const NAME = /^[A-Za-z0-9][A-Za-z0-9 '.-]{0,17}$/;

export function isRoundMode(value: unknown): value is RoundMode {
  return value === "day" || value === "night";
}

export function cleanName(value: unknown) {
  if (typeof value !== "string") return null;
  const name = value.trim().replace(/\s+/g, " ");
  if (!NAME.test(name)) return null;
  return name;
}

/** Casual check: a finished card, scores in range, and a total that matches. */
export function readSubmission(body: unknown) {
  if (!body || typeof body !== "object") return { error: "Send a finished round." };
  const data = body as Record<string, unknown>;
  if (typeof data.website === "string" && data.website.trim() !== "") return { error: "Rejected." };
  const name = cleanName(data.name);
  if (!name) return { error: "Use a name of letters, numbers, or spaces." };
  if (!isRoundMode(data.mode)) return { error: "Pick the day round or the night round." };
  const today = chicagoDate();
  const [year, month, day] = today.split("-").map(Number);
  const yesterday = chicagoDate(new Date(Date.UTC(year, month - 1, day - 1, 17)));
  if (data.challengeDate !== today && data.challengeDate !== yesterday) {
    return { error: "That round is not from today's course." };
  }
  if (!Array.isArray(data.scores) || data.scores.length !== 18) {
    return { error: "Only a complete 18-hole round can go on the board." };
  }
  const max = maxStrokesFor(data.mode);
  const scores: number[] = [];
  for (const value of data.scores) {
    if (!Number.isInteger(value) || (value as number) < 1 || (value as number) > max) {
      return { error: "Each hole needs a real score." };
    }
    scores.push(value as number);
  }
  const total = scores.reduce((sum, n) => sum + n, 0);
  const toPar = total - coursePar;
  if (data.total !== total || data.toPar !== toPar) return { error: "The total does not match the card." };
  return {
    name,
    nameKey: name.toLowerCase(),
    mode: data.mode,
    challengeDate: data.challengeDate as string,
    scores,
    total,
    toPar,
  };
}
