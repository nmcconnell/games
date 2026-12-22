import { MAX_STROKES, course } from "./course";
import { closestPointOnSegment, inShape, pointInPolygon } from "./geometry";
import type { Hole, Mover, Vec } from "./types";

export type RoundMode = "day" | "night";

export const NIGHT_MAX_STROKES = 5;
const NIGHT_SPEED = 1.4;

export function maxStrokesFor(mode: RoundMode) {
  return mode === "night" ? NIGHT_MAX_STROKES : MAX_STROKES;
}

/** Calendar date in Chicago, so everyone shares the same pins for the day. */
export function chicagoDate(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Chicago",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

function hash(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function distToChain(p: Vec, points: Vec[], closed: boolean) {
  let best = Infinity;
  const n = closed ? points.length : points.length - 1;
  for (let i = 0; i < n; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    const q = closestPointOnSegment(p.x, p.y, a.x, a.y, b.x, b.y);
    best = Math.min(best, Math.hypot(p.x - q.x, p.y - q.y));
  }
  return best;
}

function cupSafe(hole: Hole, cup: Vec) {
  if (!pointInPolygon(cup, hole.green)) return false;
  if (distToChain(cup, hole.green, true) < 28) return false;
  if (Math.hypot(cup.x - hole.tee.x, cup.y - hole.tee.y) < 140) return false;
  for (const zone of hole.zones ?? []) {
    if (zone.kind === "water" && inShape(cup, zone)) return false;
    if (zone.kind === "mound" && zone.shape === "circle") {
      if (Math.hypot(cup.x - zone.x, cup.y - zone.y) < zone.r + 24) return false;
    }
  }
  for (const bumper of hole.bumpers ?? []) {
    if (Math.hypot(cup.x - bumper.x, cup.y - bumper.y) < bumper.r + 26) return false;
  }
  for (const solid of hole.solids ?? []) {
    if (pointInPolygon(cup, solid.points) || distToChain(cup, solid.points, true) < 26) return false;
  }
  for (const wall of hole.walls ?? []) {
    if (distToChain(cup, wall.points, wall.closed ?? false) < 26) return false;
  }
  for (const mover of hole.movers ?? []) {
    if (mover.kind === "ring") {
      if (Math.hypot(cup.x - mover.cx, cup.y - mover.cy) > mover.radius - mover.thickness - 28) return false;
    }
    if (mover.kind === "rotor" && Math.hypot(cup.x - mover.cx, cup.y - mover.cy) < mover.outer + 28) return false;
    if (mover.kind === "bascule" && cup.y > mover.y1 - 36 && cup.y < mover.y2 + 36) return false;
    if (mover.kind === "train" && Math.abs(cup.x - mover.x) < mover.width + 36) return false;
  }
  for (const tunnel of hole.tunnels ?? []) {
    if (Math.hypot(cup.x - tunnel.exit.x, cup.y - tunnel.exit.y) < 36) return false;
  }
  return true;
}

function dailyCup(hole: Hole, date: string): Vec {
  const seed = hash(`${date}:${hole.slug}`);
  for (let attempt = 0; attempt < 16; attempt++) {
    const n = hash(`${seed}:${attempt}`);
    const angle = ((n % 360) * Math.PI) / 180;
    const dist = 8 + (n % 16);
    const cup = {
      x: hole.cup.x + Math.cos(angle) * dist,
      y: hole.cup.y + Math.sin(angle) * dist,
    };
    if (cupSafe(hole, cup)) return cup;
  }
  return hole.cup;
}

function speedMover(mover: Mover): Mover {
  if (mover.kind === "rotor" || mover.kind === "ring") return { ...mover, omega: mover.omega * NIGHT_SPEED };
  if (mover.kind === "train") return { ...mover, speed: mover.speed * NIGHT_SPEED };
  return { ...mover, period: mover.period / NIGHT_SPEED };
}

/** Today's holes. Night rounds keep the pins and spin the movers faster. */
export function courseFor(date: string, mode: RoundMode): Hole[] {
  return course.map((hole) => {
    const next: Hole = { ...hole, cup: dailyCup(hole, date) };
    if (mode === "night" && hole.movers) next.movers = hole.movers.map(speedMover);
    return next;
  });
}
