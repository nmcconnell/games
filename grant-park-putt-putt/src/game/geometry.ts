import type { Vec, ZoneShape } from "./types";

export const v = (x: number, y: number): Vec => ({ x, y });

export function rect(x: number, y: number, w: number, h: number): Vec[] {
  return [v(x, y), v(x + w, y), v(x + w, y + h), v(x, y + h)];
}

export function ellipse(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  segments = 28,
  warp?: (angle: number) => number,
): Vec[] {
  const points: Vec[] = [];
  for (let i = 0; i < segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    const k = warp ? warp(a) : 1;
    points.push(v(cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k));
  }
  return points;
}

export function arc(
  cx: number,
  cy: number,
  r: number,
  from: number,
  to: number,
  segments = 16,
): Vec[] {
  const points: Vec[] = [];
  for (let i = 0; i <= segments; i++) {
    const a = from + ((to - from) * i) / segments;
    points.push(v(cx + Math.cos(a) * r, cy + Math.sin(a) * r));
  }
  return points;
}

/** Smooth Catmull-Rom curve through the control points. */
export function spline(points: Vec[], samplesPerSpan = 10): Vec[] {
  const out: Vec[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];
    for (let s = 0; s < samplesPerSpan; s++) {
      const t = s / samplesPerSpan;
      const t2 = t * t;
      const t3 = t2 * t;
      out.push(
        v(
          0.5 *
            (2 * p1.x +
              (-p0.x + p2.x) * t +
              (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
              (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
          0.5 *
            (2 * p1.y +
              (-p0.y + p2.y) * t +
              (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
              (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
        ),
      );
    }
  }
  out.push(points[points.length - 1]);
  return out;
}

/** Offsets a centerline both ways into a closed fairway polygon. */
export function band(centerline: Vec[], halfWidth: number | ((t: number) => number)): Vec[] {
  const left: Vec[] = [];
  const right: Vec[] = [];
  const n = centerline.length;
  for (let i = 0; i < n; i++) {
    const prev = centerline[Math.max(0, i - 1)];
    const next = centerline[Math.min(n - 1, i + 1)];
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const w = typeof halfWidth === "number" ? halfWidth : halfWidth(i / (n - 1));
    const p = centerline[i];
    left.push(v(p.x + nx * w, p.y + ny * w));
    right.push(v(p.x - nx * w, p.y - ny * w));
  }
  return [...left, ...right.reverse()];
}

export function pointInPolygon(p: Vec, poly: Vec[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) {
      inside = !inside;
    }
  }
  return inside;
}

export function inShape(p: Vec, zone: ZoneShape): boolean {
  switch (zone.shape) {
    case "rect":
      return p.x >= zone.x && p.x <= zone.x + zone.w && p.y >= zone.y && p.y <= zone.y + zone.h;
    case "circle":
      return (p.x - zone.x) ** 2 + (p.y - zone.y) ** 2 <= zone.r * zone.r;
    case "poly":
      return pointInPolygon(p, zone.points);
  }
}

export function closestPointOnSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): Vec {
  const abx = bx - ax;
  const aby = by - ay;
  const len2 = abx * abx + aby * aby;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby) / len2));
  return v(ax + abx * t, ay + aby * t);
}

export function rotate(p: Vec, angle: number): Vec {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return v(p.x * c - p.y * s, p.x * s + p.y * c);
}
