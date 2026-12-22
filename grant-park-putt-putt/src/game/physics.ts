import { closestPointOnSegment, inShape, pointInPolygon } from "./geometry";
import type { Hole, Mover, Tunnel, Vec, WallStyle } from "./types";

export const BALL_RADIUS = 9;
export const CUP_RADIUS = 16;
export const MAX_SHOT_SPEED = 1150;
/** Fixed physics step. At max speed the ball moves ~3px per step, well under its radius. */
export const STEP = 1 / 360;

export const ROLLING_FRICTION = 150;
const DRAG = 0.55;
const SAND_FRICTION = 3.5;
const CAPTURE_SPEED = 340;
const REST_SPEED = 9;
const REST_TIME = 0.18;
const WALL_THICKNESS = 6;
const SOLID_THICKNESS = 3;

export type Segment = {
  ax: number;
  ay: number;
  bx: number;
  by: number;
  r: number;
  e: number;
  grip: number;
  id?: string;
  style?: WallStyle;
  vx: number;
  vy: number;
  /** Optional rotation (rad/s) about (cx, cy) for spinning obstacles. */
  w: number;
  cx: number;
  cy: number;
};

export type Circle = {
  x: number;
  y: number;
  r: number;
  e: number;
  id?: string;
  kick?: number;
  vx: number;
  vy: number;
};

export type Geometry = { segments: Segment[]; circles: Circle[] };

export type Ball = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  restTimer: number;
  overCup: boolean;
};

export type PhysicsEvent =
  | { type: "bounce"; speed: number; id?: string; style?: WallStyle }
  | { type: "pop"; id: string; x: number; y: number }
  | { type: "lip" }
  | { type: "cup" }
  | { type: "water"; x: number; y: number }
  | { type: "ob" }
  | { type: "chime"; ramp: number; bar: number; x: number; y: number }
  | { type: "tunnel"; tunnel: Tunnel }
  | { type: "rest" };

function segment(
  a: Vec,
  b: Vec,
  r: number,
  e: number,
  extra: Partial<Segment> = {},
): Segment {
  return {
    ax: a.x,
    ay: a.y,
    bx: b.x,
    by: b.y,
    r,
    e,
    grip: 0.985,
    vx: 0,
    vy: 0,
    w: 0,
    cx: 0,
    cy: 0,
    ...extra,
  };
}

function chain(points: Vec[], closed: boolean, make: (a: Vec, b: Vec) => Segment): Segment[] {
  const out: Segment[] = [];
  const n = closed ? points.length : points.length - 1;
  for (let i = 0; i < n; i++) out.push(make(points[i], points[(i + 1) % points.length]));
  return out;
}

/** Flattens a hole's static obstacles into collision primitives. */
export function compileHole(hole: Hole): Geometry {
  const segments: Segment[] = [];
  const open = new Set(hole.openEdges ?? []);
  const greenStyle = hole.greenWallStyle ?? "curb";
  hole.green.forEach((a, i) => {
    if (open.has(i)) return;
    const b = hole.green[(i + 1) % hole.green.length];
    segments.push(segment(a, b, WALL_THICKNESS, greenStyle === "brick" ? 0.7 : 0.76, { style: greenStyle }));
  });
  for (const wall of hole.walls ?? []) {
    const style = wall.style ?? "curb";
    const grip = style === "ivy" ? 0.7 : 0.985;
    segments.push(
      ...chain(wall.points, wall.closed ?? false, (a, b) =>
        segment(a, b, wall.thickness ?? WALL_THICKNESS, wall.restitution ?? 0.76, { style, grip }),
      ),
    );
  }
  for (const solid of hole.solids ?? []) {
    segments.push(
      ...chain(solid.points, true, (a, b) =>
        segment(a, b, SOLID_THICKNESS, solid.restitution ?? 0.72, { id: solid.id }),
      ),
    );
  }
  const circles: Circle[] = (hole.bumpers ?? []).map((b) => ({
    x: b.x,
    y: b.y,
    r: b.r,
    e: b.restitution ?? 0.75,
    id: b.id,
    kick: b.kick,
    vx: 0,
    vy: 0,
  }));
  return { segments, circles };
}

function smoothstep(x: number) {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
}

/** 0 when the bridge deck is down, 1 when both leaves are fully raised. */
export function basculeOpen(mover: Extract<Mover, { kind: "bascule" }>, t: number) {
  const p = (t % mover.period) / mover.period;
  if (p < 0.5) return 0;
  if (p < 0.64) return smoothstep((p - 0.5) / 0.14);
  if (p < 0.86) return 1;
  return 1 - smoothstep((p - 0.86) / 0.14);
}

export function trainCars(mover: Extract<Mover, { kind: "train" }>, t: number) {
  const loop = mover.yTo - mover.yFrom;
  const head = mover.yFrom + ((t * mover.speed) % loop);
  return Array.from({ length: mover.cars }, (_, i) => {
    const y2 = head - i * (mover.carLength + mover.carGap);
    return { x1: mover.x - mover.width / 2, x2: mover.x + mover.width / 2, y1: y2 - mover.carLength, y2 };
  });
}

/** Solid arcs of a spinning ring at time t (the gaps are what's left over). */
export function ringArcs(mover: Extract<Mover, { kind: "ring" }>, t: number) {
  const base = t * mover.omega;
  const span = (Math.PI * 2) / mover.gaps;
  return Array.from({ length: mover.gaps }, (_, i) => ({
    from: base + i * span + mover.gapAngle / 2,
    to: base + (i + 1) * span - mover.gapAngle / 2,
  }));
}

/** Moving obstacles sampled at time t, with surface velocities for momentum transfer. */
export function moverGeometry(hole: Hole, t: number): Geometry {
  const segments: Segment[] = [];
  const circles: Circle[] = [];
  for (const m of hole.movers ?? []) {
    if (m.kind === "rotor") {
      const base = t * m.omega;
      for (let i = 0; i < m.spokes; i++) {
        const a = base + (i / m.spokes) * Math.PI * 2;
        const c = Math.cos(a);
        const s = Math.sin(a);
        segments.push(
          segment(
            { x: m.cx + c * Math.max(m.inner, m.hubRadius), y: m.cy + s * Math.max(m.inner, m.hubRadius) },
            { x: m.cx + c * m.outer, y: m.cy + s * m.outer },
            m.thickness / 2,
            0.8,
            { id: m.id, w: m.omega, cx: m.cx, cy: m.cy },
          ),
        );
        if (m.gondolaRadius) {
          circles.push({
            x: m.cx + c * m.outer,
            y: m.cy + s * m.outer,
            r: m.gondolaRadius,
            e: 0.7,
            id: m.id,
            vx: -s * m.outer * m.omega,
            vy: c * m.outer * m.omega,
          });
        }
      }
      circles.push({ x: m.cx, y: m.cy, r: m.hubRadius, e: 0.7, id: m.id, vx: 0, vy: 0 });
    } else if (m.kind === "ring") {
      for (const arc of ringArcs(m, t)) {
        const steps = Math.max(2, Math.ceil((arc.to - arc.from) / 0.12));
        for (let i = 0; i < steps; i++) {
          const a0 = arc.from + ((arc.to - arc.from) * i) / steps;
          const a1 = arc.from + ((arc.to - arc.from) * (i + 1)) / steps;
          segments.push(
            segment(
              { x: m.cx + Math.cos(a0) * m.radius, y: m.cy + Math.sin(a0) * m.radius },
              { x: m.cx + Math.cos(a1) * m.radius, y: m.cy + Math.sin(a1) * m.radius },
              m.thickness / 2,
              0.75,
              { id: m.id, w: m.omega, cx: m.cx, cy: m.cy },
            ),
          );
        }
      }
    } else if (m.kind === "train") {
      for (const car of trainCars(m, t)) {
        const corners = [
          { x: car.x1, y: car.y1 },
          { x: car.x2, y: car.y1 },
          { x: car.x2, y: car.y2 },
          { x: car.x1, y: car.y2 },
        ];
        segments.push(
          ...chain(corners, true, (a, b) => segment(a, b, 3, 0.5, { id: m.id, vy: m.speed })),
        );
      }
    }
  }
  return { segments, circles };
}

function bridgeSafe(hole: Hole, p: Vec, t: number) {
  for (const m of hole.movers ?? []) {
    if (m.kind !== "bascule") continue;
    if (p.x < m.x1 || p.x > m.x2 || p.y < m.y1 || p.y > m.y2) continue;
    const mid = (m.y1 + m.y2) / 2;
    const gap = basculeOpen(m, t) * ((m.y2 - m.y1) / 2);
    if (Math.abs(p.y - mid) >= gap) return true;
  }
  return false;
}

export function surfaceAt(hole: Hole, p: Vec) {
  let ax = 0;
  let ay = 0;
  let friction = 1;
  for (const zone of hole.zones ?? []) {
    if (!inShape(p, zone)) continue;
    if (zone.kind === "slope" || zone.kind === "wind") {
      ax += zone.accel.x;
      ay += zone.accel.y;
    } else if (zone.kind === "mound" && zone.shape === "circle") {
      const dx = p.x - zone.x;
      const dy = p.y - zone.y;
      const d = Math.hypot(dx, dy) || 1;
      const k = zone.strength * (0.35 + 0.65 * (d / zone.r));
      ax += (dx / d) * k;
      ay += (dy / d) * k;
    } else if (zone.kind === "sand") {
      friction = SAND_FRICTION;
    }
  }
  return { ax, ay, friction };
}

function inWater(hole: Hole, p: Vec) {
  return (hole.zones ?? []).some((z) => z.kind === "water" && inShape(p, z));
}

function collideSegment(ball: Ball, s: Segment): number {
  const cp = closestPointOnSegment(ball.x, ball.y, s.ax, s.ay, s.bx, s.by);
  let dx = ball.x - cp.x;
  let dy = ball.y - cp.y;
  const minD = BALL_RADIUS + s.r;
  const d2 = dx * dx + dy * dy;
  if (d2 >= minD * minD) return -1;
  let d = Math.sqrt(d2);
  if (d < 1e-6) {
    // Ball centre exactly on the segment: push out along the segment normal.
    const len = Math.hypot(s.bx - s.ax, s.by - s.ay) || 1;
    dx = -(s.by - s.ay) / len;
    dy = (s.bx - s.ax) / len;
    d = 1;
  }
  const nx = dx / d;
  const ny = dy / d;
  ball.x = cp.x + nx * minD;
  ball.y = cp.y + ny * minD;
  const ovx = s.vx - s.w * (cp.y - s.cy);
  const ovy = s.vy + s.w * (cp.x - s.cx);
  return resolve(ball, nx, ny, ovx, ovy, s.e, s.grip);
}

function collideCircle(ball: Ball, c: Circle): number {
  const dx = ball.x - c.x;
  const dy = ball.y - c.y;
  const minD = BALL_RADIUS + c.r;
  const d2 = dx * dx + dy * dy;
  if (d2 >= minD * minD) return -1;
  const d = Math.sqrt(d2) || 1;
  const nx = dx / d;
  const ny = dy / d;
  ball.x = c.x + nx * minD;
  ball.y = c.y + ny * minD;
  const impact = resolve(ball, nx, ny, c.vx, c.vy, c.e, 0.985);
  if (c.kick && impact > 0) {
    const out = ball.vx * nx + ball.vy * ny;
    if (out < c.kick) {
      ball.vx += (c.kick - out) * nx;
      ball.vy += (c.kick - out) * ny;
    }
  }
  return impact;
}

/** Elastic bounce against a (possibly moving) surface. Returns the impact speed. */
function resolve(
  ball: Ball,
  nx: number,
  ny: number,
  ovx: number,
  ovy: number,
  e: number,
  grip: number,
): number {
  let rvx = ball.vx - ovx;
  let rvy = ball.vy - ovy;
  const vn = rvx * nx + rvy * ny;
  if (vn >= 0) return 0;
  rvx -= (1 + e) * vn * nx;
  rvy -= (1 + e) * vn * ny;
  const tn = rvx * nx + rvy * ny;
  const tx = (rvx - tn * nx) * grip;
  const ty = (rvy - tn * ny) * grip;
  ball.vx = tn * nx + tx + ovx;
  ball.vy = tn * ny + ty + ovy;
  return -vn;
}

export type StepContext = {
  hole: Hole;
  statics: Geometry;
  dynamics: Geometry;
  t: number;
};

/**
 * Advances the ball by one fixed physics step. Returns true while the ball is
 * still in play; events describe anything that happened during the step.
 */
export function stepBall(ball: Ball, ctx: StepContext, events: PhysicsEvent[]): boolean {
  const { hole } = ctx;
  const h = STEP;
  const prevX = ball.x;
  const speedBefore = Math.hypot(ball.vx, ball.vy);

  const surface = surfaceAt(hole, ball);
  let ax = surface.ax;
  let ay = surface.ay;

  const cdx = hole.cup.x - ball.x;
  const cdy = hole.cup.y - ball.y;
  const cupDist = Math.hypot(cdx, cdy);
  let speed = Math.hypot(ball.vx, ball.vy);
  if (cupDist < CUP_RADIUS + 3 && speed < CAPTURE_SPEED * 1.25 && cupDist > 0.01) {
    const pull = 1800 * (1 - cupDist / (CUP_RADIUS + 3));
    ax += (cdx / cupDist) * pull;
    ay += (cdy / cupDist) * pull;
  }

  ball.vx += ax * h;
  ball.vy += ay * h;
  speed = Math.hypot(ball.vx, ball.vy);
  if (speed > 0) {
    const next = Math.max(0, speed - (ROLLING_FRICTION + DRAG * speed) * surface.friction * h);
    ball.vx *= next / speed;
    ball.vy *= next / speed;
  }

  ball.x += ball.vx * h;
  ball.y += ball.vy * h;

  for (const geometry of [ctx.statics, ctx.dynamics]) {
    for (const s of geometry.segments) {
      const impact = collideSegment(ball, s);
      if (impact > 20) events.push({ type: "bounce", speed: impact, id: s.id, style: s.style });
    }
    for (const c of geometry.circles) {
      const impact = collideCircle(ball, c);
      if (impact > 0 && c.kick && c.id) events.push({ type: "pop", id: c.id, x: c.x, y: c.y });
      else if (impact > 20) events.push({ type: "bounce", speed: impact, id: c.id });
    }
  }

  speed = Math.hypot(ball.vx, ball.vy);
  const max = MAX_SHOT_SPEED * 1.15;
  if (speed > max) {
    ball.vx *= max / speed;
    ball.vy *= max / speed;
    speed = max;
  }

  const dist = Math.hypot(hole.cup.x - ball.x, hole.cup.y - ball.y);
  if (dist < CUP_RADIUS - 3 && speed < CAPTURE_SPEED) {
    events.push({ type: "cup" });
    return false;
  }
  if (dist < CUP_RADIUS && speed >= CAPTURE_SPEED && !ball.overCup) {
    // Too hot: the ball catches the back lip and kicks sideways.
    ball.overCup = true;
    const offset = ((hole.cup.x - ball.x) * ball.vy - (hole.cup.y - ball.y) * ball.vx) / speed;
    const angle = -Math.sign(offset || 1) * (0.22 + 0.55 * Math.min(1, Math.abs(offset) / CUP_RADIUS));
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const vx = ball.vx * c - ball.vy * s;
    const vy = ball.vx * s + ball.vy * c;
    ball.vx = vx * 0.8;
    ball.vy = vy * 0.8;
    events.push({ type: "lip" });
  } else if (dist > CUP_RADIUS + 4) {
    ball.overCup = false;
  }

  for (const tunnel of hole.tunnels ?? []) {
    const d = Math.hypot(ball.x - tunnel.entry.x, ball.y - tunnel.entry.y);
    if (d < tunnel.entryRadius && speed <= tunnel.maxSpeed) {
      events.push({ type: "tunnel", tunnel });
      return false;
    }
  }

  if (!pointInPolygon(ball, hole.green)) {
    if (inWater(hole, ball)) events.push({ type: "water", x: ball.x, y: ball.y });
    else events.push({ type: "ob" });
    return false;
  }
  if (inWater(hole, ball) && !bridgeSafe(hole, ball, ctx.t)) {
    events.push({ type: "water", x: ball.x, y: ball.y });
    return false;
  }

  (hole.chimes ?? []).forEach((ramp, rampIndex) => {
    if (ball.y < ramp.y || ball.y > ramp.y + ramp.h) return;
    for (let bar = 0; bar < ramp.bars; bar++) {
      const bx = ramp.x + (ramp.w * (bar + 0.5)) / ramp.bars;
      if ((prevX - bx) * (ball.x - bx) < 0) {
        events.push({ type: "chime", ramp: rampIndex, bar, x: bx, y: ball.y });
      }
    }
  });

  // A slow ball only comes to rest when friction can hold it. Slope, wind,
  // mound, and cup pull that exceed rolling friction keep the ball moving.
  const restSurface = surfaceAt(hole, ball);
  let restAx = restSurface.ax;
  let restAy = restSurface.ay;
  const restDx = hole.cup.x - ball.x;
  const restDy = hole.cup.y - ball.y;
  const restCup = Math.hypot(restDx, restDy);
  const restSpeed = Math.hypot(ball.vx, ball.vy);
  if (restCup < CUP_RADIUS + 3 && restSpeed < CAPTURE_SPEED * 1.25 && restCup > 0.01) {
    const pull = 1800 * (1 - restCup / (CUP_RADIUS + 3));
    restAx += (restDx / restCup) * pull;
    restAy += (restDy / restCup) * pull;
  }
  const held = Math.hypot(restAx, restAy) <= ROLLING_FRICTION * restSurface.friction;
  // A steep slope keeps a free ball speeding up. If speed is not rising, a wall
  // or bumper is holding it, and the ball is allowed to come to rest.
  const speedingUp = speed > speedBefore + 0.05;

  if (speed < REST_SPEED && (held || !speedingUp)) {
    ball.restTimer += h;
    if (ball.restTimer > REST_TIME) {
      ball.vx = 0;
      ball.vy = 0;
      ball.restTimer = 0;
      events.push({ type: "rest" });
      return false;
    }
  } else {
    ball.restTimer = 0;
  }
  return true;
}

/** True when a still ball would be pulled or pushed harder than friction can hold. */
export function unsettled(hole: Hole, ball: Pick<Ball, "x" | "y" | "vx" | "vy">): boolean {
  const surface = surfaceAt(hole, ball);
  let ax = surface.ax;
  let ay = surface.ay;
  const dx = hole.cup.x - ball.x;
  const dy = hole.cup.y - ball.y;
  const cupDist = Math.hypot(dx, dy);
  const speed = Math.hypot(ball.vx, ball.vy);
  if (cupDist < CUP_RADIUS + 3 && speed < CAPTURE_SPEED * 1.25 && cupDist > 0.01) {
    const pull = 1800 * (1 - cupDist / (CUP_RADIUS + 3));
    ax += (dx / cupDist) * pull;
    ay += (dy / cupDist) * pull;
  }
  return Math.hypot(ax, ay) > ROLLING_FRICTION * surface.friction;
}

/** Dotted aim preview. Movers keep turning, so the line follows the bridge, wheel, and train. */
export function previewShot(
  hole: Hole,
  statics: Geometry,
  t: number,
  from: Vec,
  vx: number,
  vy: number,
  maxTime = 0.9,
): Vec[] {
  const ball: Ball = { x: from.x, y: from.y, vx, vy, restTimer: 0, overCup: false };
  const points: Vec[] = [];
  const events: PhysicsEvent[] = [];
  let travelled = 0;
  let lastX = ball.x;
  let lastY = ball.y;
  let bounces = 0;
  for (let time = 0; time < maxTime; time += STEP) {
    events.length = 0;
    const now = t + time;
    const dynamics = moverGeometry(hole, now);
    const alive = stepBall(ball, { hole, statics, dynamics, t: now }, events);
    for (const e of events) if (e.type === "bounce" || e.type === "pop") bounces++;
    travelled += Math.hypot(ball.x - lastX, ball.y - lastY);
    lastX = ball.x;
    lastY = ball.y;
    if (travelled >= 16) {
      points.push({ x: ball.x, y: ball.y });
      travelled = 0;
    }
    if (!alive || bounces >= 2 || points.length > 70) break;
  }
  return points;
}
