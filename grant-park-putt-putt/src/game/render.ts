import { WORLD_HEIGHT, WORLD_WIDTH } from "./course";
import { BALL_RADIUS, CUP_RADIUS, basculeOpen, ringArcs, trainCars } from "./physics";
import { timingCue } from "./timing";
import type { HoleSession } from "./session";
import type { Bumper, Hole, Mover, Solid, Vec, WallStyle, Zone } from "./types";

export type View = {
  /** CSS pixels per world unit. */
  scale: number;
  dpr: number;
  fontFamily: string;
  ballColor: string;
  reducedMotion: boolean;
  /** Narrow screens draw the course rotated a quarter turn so it fills a tall canvas. */
  portrait: boolean;
};

const C = {
  plaza: "#ebe4d4",
  plazaLine: "#ddd4c0",
  turfA: "#2d7a4f",
  turfB: "#38915d",
  curb: "#ddd2b8",
  curbEdge: "#a39273",
  steel: "#d9e0e4",
  steelEdge: "#7f8b92",
  lake: "#2f7fb5",
  lakeLight: "#6cb2de",
  river: "#2b7d73",
  riverLight: "#5fa89a",
  chiBlue: "#41b6e6",
  chiRed: "#c8102e",
  mustard: "#f2b632",
  brick: "#9c4a32",
  ivy: "#356f2e",
  ink: "#1d2a22",
};

type Ctx = CanvasRenderingContext2D;

function tracePath(ctx: Ctx, points: Vec[], closed = true) {
  ctx.beginPath();
  points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  if (closed) ctx.closePath();
}

function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function zonePath(ctx: Ctx, zone: Zone) {
  if (zone.shape === "rect") {
    ctx.beginPath();
    ctx.rect(zone.x, zone.y, zone.w, zone.h);
  } else if (zone.shape === "circle") {
    ctx.beginPath();
    ctx.arc(zone.x, zone.y, zone.r, 0, Math.PI * 2);
  } else {
    tracePath(ctx, zone.points);
  }
}

/** Deterministic pseudo-random in [0, 1) so decorative scatter doesn't flicker. */
function hash(n: number) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function flashAmount(s: HoleSession, id: string | undefined, duration = 0.35) {
  if (!id) return 0;
  const at = s.flashes.get(id);
  if (at === undefined) return 0;
  return Math.max(0, 1 - (s.t - at) / duration);
}

export function renderHole(ctx: Ctx, s: HoleSession, view: View) {
  const { hole } = s;
  const t = view.reducedMotion ? 0 : s.t;
  const k = view.dpr * view.scale;
  if (view.portrait) ctx.setTransform(0, k, -k, 0, WORLD_HEIGHT * k, 0);
  else ctx.setTransform(k, 0, 0, k, 0, 0);
  ctx.clearRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

  drawPlaza(ctx);
  drawBackdrop(ctx, s, t, view);
  drawGreen(ctx, hole);
  drawZones(ctx, hole, t);
  drawFloorDecor(ctx, s, view);
  drawMoundLabel(ctx, hole, view);
  drawTee(ctx, hole.tee);
  drawCup(ctx, hole.cup);
  drawWalls(ctx, hole);
  for (const solid of hole.solids ?? []) drawSolid(ctx, solid, flashAmount(s, solid.id));
  for (const bumper of hole.bumpers ?? []) drawBumper(ctx, bumper, flashAmount(s, bumper.id, 0.5), t);
  for (const mover of hole.movers ?? []) drawMover(ctx, mover, s.t, false);
  drawAim(ctx, s);
  drawBall(ctx, s, view);
  drawOverlays(ctx, s, t, view);
  for (const mover of hole.movers ?? []) drawMover(ctx, mover, s.t, true);
  drawFlag(ctx, s, t);
  drawParticles(ctx, s, view);
  const cue = timingCue(hole, s.t);
  if (cue && (s.mode === "aim" || s.mode === "rolling")) drawCue(ctx, cue, view);
}

function drawMoundLabel(ctx: Ctx, hole: Hole, view: View) {
  const mound = hole.zones?.find((zone) => zone.kind === "mound" && zone.shape === "circle");
  if (!mound || mound.shape !== "circle") return;
  ctx.save();
  ctx.font = `700 13px ${view.fontFamily}`;
  const text = "MOUND";
  const width = ctx.measureText(text).width + 16;
  // Open grass in right-center field, clear of the plate, bases, and foul lines.
  const x = mound.x + 150;
  const y = mound.y - 150;
  ctx.fillStyle = "rgba(16, 28, 22, 0.78)";
  ctx.beginPath();
  ctx.roundRect(x - width / 2, y - 12, width, 24, 6);
  ctx.fill();
  ctx.fillStyle = "#f4f7f2";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, x, y);
  ctx.restore();
}

function drawCue(ctx: Ctx, text: string, view: View) {
  // Draw in screen pixels so the banner stays upright when the hole is rotated on a phone.
  ctx.save();
  ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
  const cssWidth = (view.portrait ? WORLD_HEIGHT : WORLD_WIDTH) * view.scale;
  ctx.font = `700 15px ${view.fontFamily}`;
  const width = Math.min(cssWidth - 16, ctx.measureText(text).width + 28);
  const x = (cssWidth - width) / 2;
  ctx.fillStyle = "rgba(16, 28, 22, 0.82)";
  ctx.beginPath();
  ctx.roundRect(x, 10, width, 30, 8);
  ctx.fill();
  ctx.fillStyle = "#f4f7f2";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, cssWidth / 2, 25, width - 16);
  ctx.restore();
}

function drawPlaza(ctx: Ctx) {
  ctx.fillStyle = C.plaza;
  ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
  ctx.strokeStyle = C.plazaLine;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 0; x <= WORLD_WIDTH; x += 50) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, WORLD_HEIGHT);
  }
  for (let y = 0; y <= WORLD_HEIGHT; y += 50) {
    ctx.moveTo(0, y);
    ctx.lineTo(WORLD_WIDTH, y);
  }
  ctx.stroke();
}

function drawWater(ctx: Ctx, path: () => void, t: number, river = false) {
  ctx.save();
  path();
  ctx.clip();
  ctx.fillStyle = river ? C.river : C.lake;
  ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
  ctx.strokeStyle = river ? C.riverLight : C.lakeLight;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 2;
  ctx.lineCap = "round";
  for (let row = 0; row < 40; row++) {
    const y = row * 16 + 6;
    for (let col = 0; col < 14; col++) {
      const x = ((col * 90 + row * 37 + t * (river ? 22 : 14)) % 1100) - 50;
      const wob = Math.sin(t * 2 + row + col) * 2;
      ctx.beginPath();
      ctx.moveTo(x, y + wob);
      ctx.quadraticCurveTo(x + 10, y - 4 + wob, x + 20, y + wob);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawBackdrop(ctx: Ctx, s: HoleSession, t: number, view: View) {
  switch (s.hole.slug) {
    case "navy-pier":
      drawWater(ctx, () => tracePath(ctx, [{ x: 0, y: 0 }, { x: 1000, y: 0 }, { x: 1000, y: 600 }, { x: 0, y: 600 }]), t);
      ctx.fillStyle = "#c9b994";
      ctx.fillRect(0, 170, 70, 260);
      break;
    case "marina-city":
      drawWater(ctx, () => {
        ctx.beginPath();
        ctx.rect(0, 540, 1000, 60);
      }, t, true);
      break;
    case "sox-scoreboard":
      drawSoxScoreboard(ctx, s, t, view);
      break;
    case "wrigley-ivy":
      drawWrigleyScoreboard(ctx, view);
      break;
    case "lakefront-trail":
      drawSkyline(ctx, 0, 600, 0.42, "#ddd4c1");
      break;
    case "bp-bridge":
    case "cloud-gate":
      drawSkyline(ctx, 0, 104, 0.42, "#e0d8c6");
      break;
  }
}

/** A loose silhouette of the Michigan Avenue streetwall, for the plaza margins. */
function drawSkyline(ctx: Ctx, x0: number, baseY: number, k: number, color: string) {
  const towers: [number, number, number][] = [
    [0, 40, 70], [42, 34, 110], [80, 50, 85], [134, 28, 150], [166, 46, 120], [216, 30, 180],
    [250, 54, 96], [310, 36, 140], [350, 26, 200], [380, 44, 128], [430, 40, 165], [474, 30, 104],
    [508, 58, 150], [570, 34, 230], [608, 48, 118], [660, 30, 176], [694, 52, 140], [750, 36, 260],
    [790, 44, 150], [838, 32, 120], [874, 50, 190], [928, 40, 110], [972, 34, 140],
  ];
  ctx.fillStyle = color;
  for (const [x, w, h] of towers) {
    ctx.fillRect(x0 + x, baseY - h * k, w, h * k);
    if (h > 190) ctx.fillRect(x0 + x + w * 0.3, baseY - h * k - 26 * k, 3, 26 * k);
  }
}

function drawGreen(ctx: Ctx, hole: Hole) {
  ctx.save();
  tracePath(ctx, hole.green);
  ctx.fillStyle = C.turfA;
  ctx.fill();
  ctx.clip();
  ctx.translate(500, 300);
  ctx.rotate(-0.35);
  ctx.fillStyle = C.turfB;
  for (let x = -900; x < 900; x += 64) ctx.fillRect(x, -700, 32, 1400);
  ctx.restore();

  ctx.save();
  tracePath(ctx, hole.green);
  ctx.clip();
  ctx.strokeStyle = "rgba(10, 40, 20, 0.22)";
  ctx.lineWidth = 22;
  tracePath(ctx, hole.green);
  ctx.stroke();
  ctx.restore();
}

function drawZones(ctx: Ctx, hole: Hole, t: number) {
  for (const zone of hole.zones ?? []) {
    if (zone.kind === "water") {
      drawWater(ctx, () => zonePath(ctx, zone), t, hole.slug === "wells-street-bridge");
      ctx.save();
      zonePath(ctx, zone);
      ctx.strokeStyle = hole.slug === "buckingham-fountain" ? "#d9b9a6" : "rgba(255,255,255,0.35)";
      ctx.lineWidth = hole.slug === "buckingham-fountain" ? 6 : 2;
      ctx.stroke();
      ctx.restore();
      continue;
    }
    ctx.save();
    zonePath(ctx, zone);
    ctx.clip();
    tracePath(ctx, hole.green);
    ctx.clip();
    if (zone.kind === "slope" || zone.kind === "wind") {
      const { x: ax, y: ay } = zone.accel;
      const len = Math.hypot(ax, ay) || 1;
      const dx = ax / len;
      const dy = ay / len;
      const angle = Math.atan2(dy, dx);
      if (zone.kind === "slope") {
        const box = zoneBounds(zone);
        const g = ctx.createLinearGradient(
          box.cx - dx * box.r,
          box.cy - dy * box.r,
          box.cx + dx * box.r,
          box.cy + dy * box.r,
        );
        g.addColorStop(0, "rgba(255,255,240,0.18)");
        g.addColorStop(1, "rgba(0,30,10,0.16)");
        ctx.fillStyle = g;
        ctx.fillRect(box.x, box.y, box.w, box.h);
      }
      ctx.translate(500, 300);
      ctx.rotate(angle);
      const speed = zone.kind === "wind" ? 70 : 24;
      const offset = (t * speed) % 60;
      ctx.strokeStyle = zone.kind === "wind" ? "rgba(255,255,255,0.72)" : "rgba(255,255,255,0.7)";
      ctx.lineWidth = zone.kind === "wind" ? 2.5 : 3.5;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      for (let u = -800; u < 800; u += 60) {
        for (let w = -800; w < 800; w += 56) {
          const px = u + offset + (zone.kind === "wind" ? hash(w) * 40 : 0);
          ctx.beginPath();
          if (zone.kind === "wind") {
            ctx.moveTo(px - 14, w);
            ctx.lineTo(px + 10, w);
            ctx.moveTo(px + 10, w);
            ctx.lineTo(px + 2, w - 6);
            ctx.moveTo(px + 10, w);
            ctx.lineTo(px + 2, w + 6);
          } else {
            ctx.moveTo(px - 6, w - 8);
            ctx.lineTo(px + 2, w);
            ctx.lineTo(px - 6, w + 8);
          }
          ctx.stroke();
        }
      }
      ctx.rotate(-angle);
      ctx.translate(-500, -300);
      const b = zoneBounds(zone);
      if (zone.kind === "slope" && zone.label) {
        ctx.fillStyle = "rgba(255,255,255,0.16)";
        for (let i = 0; i < 6; i++) {
          if (Math.abs(dx) > Math.abs(dy)) ctx.fillRect(b.x + (b.w / 6) * i, b.y, 2, b.h);
          else ctx.fillRect(b.x, b.y + (b.h / 6) * i, b.w, 2);
        }
      }
      const caption = zone.kind === "wind" ? "WIND" : (zone.label ?? "BREAK");
      ctx.font = "700 13px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineWidth = 4;
      ctx.strokeStyle = "rgba(12, 36, 22, 0.7)";
      ctx.fillStyle = "rgba(255,255,255,0.92)";
      ctx.strokeText(caption, b.cx, b.cy);
      ctx.fillText(caption, b.cx, b.cy);
    } else if (zone.kind === "mound" && zone.shape === "circle") {
      const g = ctx.createRadialGradient(zone.x - 8, zone.y - 8, 4, zone.x, zone.y, zone.r);
      g.addColorStop(0, "#d6a273");
      g.addColorStop(1, "#a9714a");
      ctx.fillStyle = g;
      ctx.fillRect(zone.x - zone.r, zone.y - zone.r, zone.r * 2, zone.r * 2);
      ctx.fillStyle = "#f4efe6";
      ctx.fillRect(zone.x - 10, zone.y - 2, 20, 4);
    } else if (zone.kind === "sand") {
      ctx.fillStyle = "#e6d3a3";
      ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    }
    ctx.restore();
    if (zone.kind === "mound" && zone.shape === "circle") {
      ctx.save();
      ctx.strokeStyle = "rgba(255,255,255,0.9)";
      ctx.lineWidth = 2.5;
      ctx.lineCap = "round";
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const x1 = zone.x + Math.cos(a) * (zone.r + 8);
        const y1 = zone.y + Math.sin(a) * (zone.r + 8);
        const x2 = zone.x + Math.cos(a) * (zone.r + 26);
        const y2 = zone.y + Math.sin(a) * (zone.r + 26);
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.lineTo(x2 - Math.cos(a - 0.5) * 7, y2 - Math.sin(a - 0.5) * 7);
        ctx.moveTo(x2, y2);
        ctx.lineTo(x2 - Math.cos(a + 0.5) * 7, y2 - Math.sin(a + 0.5) * 7);
        ctx.stroke();
      }
      ctx.restore();
    }
  }
}

function zoneBounds(zone: Zone) {
  if (zone.shape === "rect") {
    return { x: zone.x, y: zone.y, w: zone.w, h: zone.h, cx: zone.x + zone.w / 2, cy: zone.y + zone.h / 2, r: Math.max(zone.w, zone.h) / 2 };
  }
  if (zone.shape === "circle") {
    return { x: zone.x - zone.r, y: zone.y - zone.r, w: zone.r * 2, h: zone.r * 2, cx: zone.x, cy: zone.y, r: zone.r };
  }
  const xs = zone.points.map((p) => p.x);
  const ys = zone.points.map((p) => p.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  const w = Math.max(...xs) - x;
  const h = Math.max(...ys) - y;
  return { x, y, w, h, cx: x + w / 2, cy: y + h / 2, r: Math.max(w, h) / 2 };
}

function drawTee(ctx: Ctx, tee: Vec) {
  ctx.save();
  roundRect(ctx, tee.x - 24, tee.y - 17, 48, 34, 6);
  ctx.fillStyle = "#1f5b3a";
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.35)";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();
}

function drawCup(ctx: Ctx, cup: Vec) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cup.x, cup.y, CUP_RADIUS + 3, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255,255,255,0.9)";
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cup.x, cup.y, CUP_RADIUS, 0, Math.PI * 2);
  const g = ctx.createRadialGradient(cup.x - 4, cup.y - 4, 2, cup.x, cup.y, CUP_RADIUS);
  g.addColorStop(0, "#050807");
  g.addColorStop(1, "#24302a");
  ctx.fillStyle = g;
  ctx.fill();
  ctx.restore();
}

function wallColors(style: WallStyle) {
  switch (style) {
    case "steel":
    case "ribbon":
      return { edge: C.steelEdge, face: C.steel, highlight: "#ffffff" };
    case "rail":
      return { edge: "#2b3134", face: "#59636a", highlight: "#8d989e" };
    case "brick":
      return { edge: "#6d2f1f", face: C.brick, highlight: "#c06a4c" };
    case "ivy":
      return { edge: "#6d2f1f", face: C.brick, highlight: "#c06a4c" };
    default:
      return { edge: C.curbEdge, face: C.curb, highlight: "#f6f1e5" };
  }
}

function strokeWall(ctx: Ctx, points: Vec[], closed: boolean, style: WallStyle, thickness = 6) {
  const colors = wallColors(style);
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  tracePath(ctx, points, closed);
  ctx.strokeStyle = "rgba(0,0,0,0.18)";
  ctx.lineWidth = thickness * 2 + 4;
  ctx.translate(1.5, 2.5);
  ctx.stroke();
  ctx.translate(-1.5, -2.5);
  ctx.strokeStyle = colors.edge;
  ctx.lineWidth = thickness * 2 + 2;
  ctx.stroke();
  ctx.strokeStyle = colors.face;
  ctx.lineWidth = thickness * 2 - 2;
  ctx.stroke();
  ctx.strokeStyle = colors.highlight;
  ctx.globalAlpha = 0.6;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.globalAlpha = 1;
  if (style === "ivy") {
    let n = 0;
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i];
      const b = points[i + 1];
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      for (let d = 0; d < len; d += 5) {
        n++;
        const k = d / len;
        const x = a.x + (b.x - a.x) * k + (hash(n) - 0.5) * 12;
        const y = a.y + (b.y - a.y) * k + (hash(n + 99) - 0.5) * 12;
        ctx.fillStyle = hash(n + 7) > 0.5 ? C.ivy : "#4d8f3c";
        ctx.beginPath();
        ctx.ellipse(x, y, 4.5, 3, hash(n + 3) * Math.PI, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (style === "brick") {
    ctx.setLineDash([2, 7]);
    ctx.strokeStyle = "rgba(240,220,200,0.55)";
    ctx.lineWidth = thickness * 2 - 4;
    tracePath(ctx, points, closed);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();
}

function drawWalls(ctx: Ctx, hole: Hole) {
  const open = new Set(hole.openEdges ?? []);
  const style = hole.greenWallStyle ?? "curb";
  if (open.size === 0) {
    strokeWall(ctx, hole.green, true, style);
  } else {
    const n = hole.green.length;
    let run: Vec[] = [];
    const start = [...Array(n).keys()].find((i) => open.has(i)) ?? 0;
    for (let k = 1; k <= n; k++) {
      const i = (start + k) % n;
      if (open.has(i)) {
        if (run.length > 1) strokeWall(ctx, run, false, style);
        run = [];
        continue;
      }
      if (run.length === 0) run.push(hole.green[i]);
      run.push(hole.green[(i + 1) % n]);
    }
    if (run.length > 1) strokeWall(ctx, run, false, style);
  }
  for (const wall of hole.walls ?? []) {
    strokeWall(ctx, wall.points, wall.closed ?? false, wall.style ?? "curb", wall.thickness ?? 6);
  }
}

function solidShadow(ctx: Ctx, points: Vec[]) {
  ctx.save();
  ctx.translate(3, 5);
  tracePath(ctx, points);
  ctx.fillStyle = "rgba(0,0,0,0.2)";
  ctx.fill();
  ctx.restore();
}

function drawSolid(ctx: Ctx, solid: Solid, flash: number) {
  const pts = solid.points;
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs);
  const y0 = Math.min(...ys);
  const y1 = Math.max(...ys);
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  solidShadow(ctx, pts);
  ctx.save();
  tracePath(ctx, pts);
  switch (solid.id === "pickle" ? "pickle" : solid.style) {
    case "bean": {
      const g = ctx.createLinearGradient(x0, y0, x1, y1);
      g.addColorStop(0, "#fbfcfd");
      g.addColorStop(0.35, "#aab5bc");
      g.addColorStop(0.55, "#eef2f4");
      g.addColorStop(0.8, "#7f8b93");
      g.addColorStop(1, "#d9e0e4");
      ctx.fillStyle = g;
      ctx.fill();
      ctx.clip();
      // Distorted skyline reflection.
      ctx.fillStyle = "rgba(40,55,70,0.28)";
      for (let i = 0; i < 14; i++) {
        const bx = x0 + 18 + i * 16;
        const h = 10 + hash(i) * 26;
        const bend = Math.sin(((bx - x0) / (x1 - x0)) * Math.PI);
        ctx.fillRect(bx, cy - 6 - h * bend, 9, h * bend);
      }
      ctx.fillStyle = "rgba(65,182,230,0.25)";
      ctx.fillRect(x0, y0, x1 - x0, (y1 - y0) * 0.3);
      ctx.beginPath();
      ctx.ellipse(cx - 30, cy - 22, 50, 12, -0.2, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255,255,255,${0.55 + flash * 0.4})`;
      ctx.fill();
      tracePath(ctx, pts);
      ctx.strokeStyle = "#6f7a81";
      ctx.lineWidth = 2;
      ctx.stroke();
      break;
    }
    case "lion": {
      ctx.fillStyle = "#d9cfb8";
      ctx.fill();
      ctx.strokeStyle = "#a89a7c";
      ctx.lineWidth = 2;
      ctx.stroke();
      const facing = cy < 300 ? 1 : -1;
      ctx.fillStyle = flash ? "#6e8e7a" : "#4f6b5a";
      ctx.beginPath();
      ctx.ellipse(cx, cy - facing * 8, 20, 36, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx, cy + facing * 30, 17, 0, Math.PI * 2);
      ctx.fillStyle = "#3f594a";
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx, cy + facing * 34, 9, 0, Math.PI * 2);
      ctx.fillStyle = "#5f806c";
      ctx.fill();
      ctx.strokeStyle = "#3f594a";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(cx + 6, cy - facing * 40);
      ctx.quadraticCurveTo(cx + 22, cy - facing * 54, cx + 12, cy - facing * 58);
      ctx.stroke();
      break;
    }
    case "tower": {
      ctx.fillStyle = "#23272b";
      ctx.fill();
      ctx.clip();
      const cols = 3;
      const cw = (x1 - x0) / cols;
      for (let i = 0; i < cols; i++) {
        for (let j = 0; j < 2; j++) {
          ctx.fillStyle = (i + j) % 2 ? "#2f3439" : "#3a4046";
          ctx.fillRect(x0 + i * cw + 3, y0 + j * ((y1 - y0) / 2) + 3, cw - 6, (y1 - y0) / 2 - 6);
        }
      }
      break;
    }
    case "picasso": {
      ctx.fillStyle = flash ? "#b0653a" : "#8a4b2a";
      ctx.fill();
      ctx.clip();
      ctx.strokeStyle = "#c27a48";
      ctx.lineWidth = 1.5;
      for (let y = y0; y < y1; y += 7) {
        ctx.beginPath();
        ctx.moveTo(x0, y);
        ctx.lineTo(x1, y + 10);
        ctx.stroke();
      }
      break;
    }
    case "pavilion": {
      ctx.fillStyle = "#47a068";
      ctx.fill();
      ctx.clip();
      ctx.strokeStyle = "rgba(255,255,255,0.18)";
      ctx.lineWidth = 1;
      for (let x = x0; x < x1; x += 22) {
        ctx.beginPath();
        ctx.moveTo(x, y0);
        ctx.lineTo(x, y1);
        ctx.stroke();
      }
      tracePath(ctx, pts);
      ctx.strokeStyle = C.steelEdge;
      ctx.lineWidth = 3;
      ctx.stroke();
      break;
    }
    case "backboard": {
      ctx.fillStyle = flash ? "#ffffff" : "#eef2f4";
      ctx.fill();
      ctx.strokeStyle = C.chiRed;
      ctx.lineWidth = 2;
      ctx.stroke();
      break;
    }
    case "pickle": {
      ctx.fillStyle = "#5a8a2b";
      ctx.fill();
      ctx.fillStyle = "#77a83f";
      for (let i = 0; i < 9; i++) {
        ctx.beginPath();
        ctx.arc(x0 + 12 + i * 8, cy + (i % 2 ? -3 : 3), 2, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    default: {
      ctx.fillStyle = C.steel;
      ctx.fill();
      ctx.strokeStyle = C.steelEdge;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawBumper(ctx: Ctx, b: Bumper, flash: number, t: number) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(b.x + 2.5, b.y + 4, b.r, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(0,0,0,0.22)";
  ctx.fill();
  const circle = (r: number, fill: string) => {
    ctx.beginPath();
    ctx.arc(b.x, b.y, r, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
  };
  switch (b.style) {
    case "fountain": {
      circle(b.r, "#e3c3b0");
      circle(b.r * 0.72, "#c99f8a");
      circle(b.r * 0.5, "#e8cfc0");
      circle(b.r * 0.3, "#c99f8a");
      for (let i = 0; i < 3; i++) {
        const k = ((t * 0.8 + i / 3) % 1);
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r * 0.2 + k * b.r * 1.6, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(230,245,255,${0.7 * (1 - k)})`;
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      circle(5, "#ffffff");
      break;
    }
    case "pillar":
      circle(b.r, flash ? "#e03a44" : "#b3202a");
      ctx.strokeStyle = "#e0b040";
      ctx.lineWidth = 3;
      ctx.stroke();
      break;
    case "mustard": {
      circle(b.r, flash ? "#ffd25a" : C.mustard);
      ctx.strokeStyle = "#c48a12";
      ctx.lineWidth = 2;
      ctx.stroke();
      circle(b.r * 0.55, "#ffe08a");
      circle(b.r * 0.28, "#d9442b");
      break;
    }
    case "tree": {
      circle(b.r + 8, "rgba(40,90,45,0.55)");
      circle(b.r, "#2f6b35");
      ctx.beginPath();
      ctx.arc(b.x - 5, b.y - 5, b.r * 0.5, 0, Math.PI * 2);
      ctx.fillStyle = "#4d8f4c";
      ctx.fill();
      break;
    }
    case "pop": {
      if (flash > 0) circle(b.r + 10 * flash, `rgba(255,220,120,${0.6 * flash})`);
      circle(b.r, "#1e1f21");
      ctx.strokeStyle = flash ? "#fff4c2" : "#c4c9cc";
      ctx.lineWidth = 3;
      ctx.stroke();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(b.x + Math.cos(a) * b.r * 0.6, b.y + Math.sin(a) * b.r * 0.6, 2, 0, Math.PI * 2);
        ctx.fillStyle = flash > 0 ? "#ffe27a" : "#6c7175";
        ctx.fill();
      }
      break;
    }
    case "corncob": {
      for (let ring = 0; ring < 3; ring++) {
        const r = b.r - ring * 18;
        const petals = 18 - ring * 4;
        ctx.beginPath();
        for (let i = 0; i <= petals; i++) {
          const a0 = (i / petals) * Math.PI * 2;
          const a1 = ((i + 0.5) / petals) * Math.PI * 2;
          const x = b.x + Math.cos(a0) * r;
          const y = b.y + Math.sin(a0) * r;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.quadraticCurveTo(b.x + Math.cos(a1 - Math.PI / petals) * (r + 7), b.y + Math.sin(a1 - Math.PI / petals) * (r + 7), x, y);
        }
        ctx.fillStyle = ring % 2 ? "#d4cdbf" : flash && ring === 0 ? "#ffffff" : "#efeae0";
        ctx.fill();
        ctx.strokeStyle = "#a59d8c";
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
      circle(b.r - 56, "#8f877a");
      break;
    }
    case "peg":
      circle(b.r, flash ? "#d27b45" : "#8a4b2a");
      circle(b.r * 0.45, "#c27a48");
      break;
    case "tomato":
      circle(b.r, flash ? "#ff6b57" : "#d83a2a");
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        ctx.beginPath();
        ctx.ellipse(b.x + Math.cos(a) * b.r * 0.5, b.y + Math.sin(a) * b.r * 0.5, 3, 1.8, a, 0, Math.PI * 2);
        ctx.fillStyle = "#f6c94d";
        ctx.fill();
      }
      break;
    case "column":
      ctx.fillStyle = "#3d4a3a";
      ctx.fillRect(b.x - b.r, b.y - b.r, b.r * 2, b.r * 2);
      ctx.strokeStyle = "#7c8a76";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(b.x - b.r, b.y - b.r, b.r * 2, b.r * 2);
      break;
  }
  ctx.restore();
}

function drawMover(ctx: Ctx, m: Mover, t: number, overlay: boolean) {
  ctx.save();
  if (m.kind === "rotor" && !overlay) {
    const base = t * m.omega;
    if (m.style === "ferris") {
      ctx.beginPath();
      ctx.arc(m.cx, m.cy, m.outer, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(255,255,255,0.45)";
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    for (let i = 0; i < m.spokes; i++) {
      const a = base + (i / m.spokes) * Math.PI * 2;
      const c = Math.cos(a);
      const s = Math.sin(a);
      const inner = Math.max(m.inner, m.hubRadius);
      ctx.lineCap = "round";
      ctx.strokeStyle = "rgba(0,0,0,0.2)";
      ctx.lineWidth = m.thickness + 2;
      ctx.beginPath();
      ctx.moveTo(m.cx + c * inner + 3, m.cy + s * inner + 4);
      ctx.lineTo(m.cx + c * m.outer + 3, m.cy + s * m.outer + 4);
      ctx.stroke();
      ctx.strokeStyle =
        m.style === "pinwheel" ? ["#c8102e", "#ffffff", "#41b6e6", "#f2b632"][i % 4] : "#eef2f4";
      ctx.lineWidth = m.thickness;
      ctx.beginPath();
      ctx.moveTo(m.cx + c * inner, m.cy + s * inner);
      ctx.lineTo(m.cx + c * m.outer, m.cy + s * m.outer);
      ctx.stroke();
      if (m.gondolaRadius) {
        ctx.beginPath();
        ctx.arc(m.cx + c * m.outer, m.cy + s * m.outer, m.gondolaRadius, 0, Math.PI * 2);
        ctx.fillStyle = i % 2 ? C.chiBlue : "#ffffff";
        ctx.fill();
        ctx.strokeStyle = "#2c5f7c";
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
    ctx.beginPath();
    ctx.arc(m.cx, m.cy, m.hubRadius, 0, Math.PI * 2);
    ctx.fillStyle = m.style === "pinwheel" ? "#1e1f21" : "#f4f6f7";
    ctx.fill();
    ctx.strokeStyle = m.style === "pinwheel" ? "#c4c9cc" : C.chiRed;
    ctx.lineWidth = 3;
    ctx.stroke();
  } else if (m.kind === "ring" && !overlay) {
    const base = t * m.omega;
    ctx.strokeStyle = "rgba(255,255,255,0.35)";
    ctx.lineWidth = 2;
    for (let i = 0; i < 16; i++) {
      const a = base + (i / 16) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(m.cx + Math.cos(a) * 30, m.cy + Math.sin(a) * 30);
      ctx.lineTo(m.cx + Math.cos(a) * (m.radius - 4), m.cy + Math.sin(a) * (m.radius - 4));
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(m.cx, m.cy, 30, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(255,255,255,0.55)";
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.lineCap = "round";
    for (const arc of ringArcs(m, t)) {
      ctx.beginPath();
      ctx.arc(m.cx + 3, m.cy + 4, m.radius, arc.from, arc.to);
      ctx.strokeStyle = "rgba(0,0,0,0.22)";
      ctx.lineWidth = m.thickness + 3;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(m.cx, m.cy, m.radius, arc.from, arc.to);
      ctx.strokeStyle = C.steelEdge;
      ctx.lineWidth = m.thickness + 2;
      ctx.stroke();
      ctx.strokeStyle = C.steel;
      ctx.lineWidth = m.thickness - 2;
      ctx.stroke();
      const cars = 7;
      for (let i = 0; i < cars; i++) {
        const a = arc.from + ((arc.to - arc.from) * (i + 0.5)) / cars;
        ctx.beginPath();
        ctx.arc(m.cx + Math.cos(a) * (m.radius + 10), m.cy + Math.sin(a) * (m.radius + 10), 6, 0, Math.PI * 2);
        ctx.fillStyle = i % 2 ? C.chiBlue : "#ffffff";
        ctx.fill();
        ctx.strokeStyle = "#2c5f7c";
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
    }
  } else if (m.kind === "train" && overlay) {
    for (const car of trainCars(m, t)) {
      const w = car.x2 - car.x1;
      const h = car.y2 - car.y1;
      ctx.fillStyle = "rgba(0,0,0,0.25)";
      roundRect(ctx, car.x1 + 5, car.y1 + 8, w, h, 8);
      ctx.fill();
      roundRect(ctx, car.x1, car.y1, w, h, 8);
      ctx.fillStyle = "#c9ced2";
      ctx.fill();
      ctx.strokeStyle = "#7b8288";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = "#62361b";
      ctx.fillRect(car.x1 + 4, car.y1 + 6, 6, h - 12);
      ctx.fillRect(car.x2 - 10, car.y1 + 6, 6, h - 12);
      ctx.fillStyle = "#9aa2a8";
      ctx.fillRect(car.x1 + 16, car.y1 + 20, w - 32, 22);
      ctx.fillRect(car.x1 + 16, car.y2 - 42, w - 32, 22);
    }
  } else if (m.kind === "bascule" && !overlay) {
    const f = basculeOpen(m, t);
    const half = (m.y2 - m.y1) / 2;
    const leaf = half * (1 - f);
    const drawLeaf = (y: number, dir: 1 | -1) => {
      const y2 = y + dir * leaf;
      const top = Math.min(y, y2);
      const len = Math.abs(y2 - y);
      ctx.fillStyle = f > 0 ? "#4f5559" : "#3e4347";
      ctx.fillRect(m.x1 + 2, top, m.x2 - m.x1 - 4, len);
      ctx.strokeStyle = "rgba(255,255,255,0.12)";
      ctx.lineWidth = 1;
      for (let yy = top + 6; yy < top + len; yy += 8) {
        ctx.beginPath();
        ctx.moveTo(m.x1 + 4, yy);
        ctx.lineTo(m.x2 - 4, yy);
        ctx.stroke();
      }
      if (f > 0.02) {
        ctx.fillStyle = `rgba(255,255,255,${0.35 * f})`;
        ctx.fillRect(m.x1 + 2, dir === 1 ? y2 - 5 : y2, m.x2 - m.x1 - 4, 5);
      }
    };
    drawLeaf(m.y1, 1);
    drawLeaf(m.y2, -1);
    ctx.fillStyle = "#7b3b2a";
    for (const [x, y] of [
      [m.x1 - 30, m.y1 - 14],
      [m.x2 + 6, m.y1 - 14],
      [m.x1 - 30, m.y2 - 10],
      [m.x2 + 6, m.y2 - 10],
    ]) {
      ctx.fillRect(x, y, 24, 24);
      ctx.fillStyle = "#a35a43";
      ctx.fillRect(x + 4, y + 4, 16, 6);
      ctx.fillStyle = "#7b3b2a";
    }
    const lamp = f > 0 ? C.chiRed : "#3fbf6a";
    ctx.beginPath();
    ctx.arc(m.x1 - 18, m.y2 + 24, 5, 0, Math.PI * 2);
    ctx.fillStyle = lamp;
    ctx.fill();
  }
  ctx.restore();
}

function drawFloorDecor(ctx: Ctx, s: HoleSession, view: View) {
  const { hole } = s;
  ctx.save();
  switch (hole.slug) {
    case "wrigley-ivy": {
      ctx.fillStyle = "#b9825a";
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.moveTo(500, 560);
      ctx.lineTo(610, 455);
      ctx.lineTo(500, 350);
      ctx.lineTo(390, 455);
      ctx.closePath();
      ctx.lineWidth = 16;
      ctx.strokeStyle = "#b9825a";
      ctx.lineJoin = "round";
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = "#ffffff";
      for (const [x, y] of [[610, 455], [500, 350], [390, 455]]) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(Math.PI / 4);
        ctx.fillRect(-6, -6, 12, 12);
        ctx.restore();
      }
      ctx.beginPath();
      ctx.moveTo(492, 548);
      ctx.lineTo(508, 548);
      ctx.lineTo(508, 554);
      ctx.lineTo(500, 560);
      ctx.lineTo(492, 554);
      ctx.closePath();
      ctx.fill();
      ctx.font = `700 18px ${view.fontFamily}`;
      ctx.textAlign = "center";
      ctx.fillStyle = "#f4efe6";
      ctx.fillText("400", 500, 98);
      break;
    }
    case "bulls-hoop": {
      ctx.strokeStyle = "rgba(255,255,255,0.55)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(500, 100);
      ctx.lineTo(500, 500);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(500, 300, 50, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = "rgba(200,16,46,0.45)";
      ctx.fillRect(330, 240, 130, 120);
      ctx.strokeRect(330, 240, 130, 120);
      ctx.beginPath();
      ctx.arc(445, 300, 190, Math.PI * 0.62, Math.PI * 1.38);
      ctx.stroke();
      const tunnel = hole.tunnels?.[0];
      if (tunnel) {
        const glow = flashAmount(s, tunnel.id, 0.8);
        ctx.beginPath();
        ctx.arc(tunnel.entry.x, tunnel.entry.y, tunnel.entryRadius + 3, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(0,0,0,0.55)";
        ctx.fill();
        ctx.strokeStyle = glow ? "#ffb15a" : "#e86a1f";
        ctx.lineWidth = 4;
        ctx.stroke();
        ctx.strokeStyle = "rgba(255,255,255,0.7)";
        ctx.lineWidth = 1;
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(tunnel.entry.x + Math.cos(a) * 15, tunnel.entry.y + Math.sin(a) * 15);
          ctx.lineTo(tunnel.entry.x + Math.cos(a + 0.6) * 6, tunnel.entry.y + Math.sin(a + 0.6) * 6);
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(tunnel.exit.x, tunnel.exit.y, 13, 0, Math.PI * 2);
        ctx.fillStyle = "#1e1f21";
        ctx.fill();
        ctx.strokeStyle = C.chiRed;
        ctx.lineWidth = 3;
        ctx.stroke();
      }
      break;
    }
    case "merit-school-of-music": {
      const ramp = hole.chimes?.[0];
      if (ramp) {
        const palette = ["#c8102e", "#e8702a", "#f2b632", "#7ab648", "#2e9e6b", "#41b6e6", "#2f6fb5", "#7a5aa6"];
        for (let i = 0; i < ramp.bars; i++) {
          const x = ramp.x + (ramp.w * (i + 0.5)) / ramp.bars;
          const at = s.chimeFlash.get(i);
          const glow = at === undefined ? 0 : Math.max(0, 1 - (s.t - at) / 0.5);
          const inset = 10 + i * 3;
          ctx.fillStyle = "rgba(0,0,0,0.25)";
          roundRect(ctx, x - 9 + 2, ramp.y + inset + 3, 18, ramp.h - inset * 2, 4);
          ctx.fill();
          roundRect(ctx, x - 9, ramp.y + inset, 18, ramp.h - inset * 2, 4);
          ctx.fillStyle = palette[i % palette.length];
          ctx.fill();
          if (glow > 0) {
            ctx.fillStyle = `rgba(255,255,255,${glow * 0.7})`;
            ctx.fill();
          }
          ctx.fillStyle = "#e9e4d6";
          ctx.beginPath();
          ctx.arc(x, ramp.y + inset + 7, 2.5, 0, Math.PI * 2);
          ctx.arc(x, ramp.y + ramp.h - inset - 7, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      break;
    }
    case "navy-pier": {
      ctx.strokeStyle = "rgba(0,0,0,0.08)";
      ctx.lineWidth = 1;
      tracePath(ctx, hole.green);
      ctx.clip();
      for (let x = 70; x < 930; x += 18) {
        ctx.beginPath();
        ctx.moveTo(x, 180);
        ctx.lineTo(x, 420);
        ctx.stroke();
      }
      break;
    }
    case "lakefront-trail": {
      tracePath(ctx, hole.green);
      ctx.clip();
      ctx.strokeStyle = "#7d8589";
      ctx.lineWidth = 42;
      ctx.lineCap = "round";
      ctx.beginPath();
      for (let x = 40; x <= 960; x += 20) {
        const y = 392 + 18 * Math.sin(x / 120);
        if (x === 40) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.strokeStyle = "#f2d16b";
      ctx.lineWidth = 2;
      ctx.setLineDash([14, 12]);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
      ctx.save();
      // Stepped limestone revetment along the shore.
      const edge = hole.green.slice(2);
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      for (const [w, color, dy] of [[22, "#cfc3a6", -10], [14, "#e4dac3", -4]] as const) {
        ctx.strokeStyle = color;
        ctx.lineWidth = w;
        tracePath(ctx, edge.map((p) => ({ x: p.x, y: p.y + dy })), false);
        ctx.stroke();
      }
      break;
    }
    case "loop-l-train": {
      ctx.fillStyle = "rgba(242,182,50,0.9)";
      ctx.fillRect(445, 120, 6, 360);
      ctx.fillRect(549, 120, 6, 360);
      ctx.fillStyle = "#5b4636";
      for (let y = -10; y < 610; y += 18) ctx.fillRect(462, y, 76, 7);
      ctx.fillStyle = "#9aa3a8";
      ctx.fillRect(474, 0, 4, 600);
      ctx.fillRect(522, 0, 4, 600);
      break;
    }
    case "chicago-hot-dog":
      drawHotDog(ctx, view);
      break;
    case "wells-street-bridge": {
      ctx.font = `600 13px ${view.fontFamily}`;
      ctx.fillStyle = "rgba(255,255,255,0.75)";
      ctx.textAlign = "left";
      ctx.fillText("CHICAGO RIVER", 100, 306);
      break;
    }
  }
  ctx.restore();
}

function drawHotDog(ctx: Ctx, view: View) {
  ctx.save();
  // Poppy-seed bun cradling the dog across the top of the hole.
  roundRect(ctx, 92, 92, 816, 270, 120);
  const bun = ctx.createLinearGradient(0, 92, 0, 362);
  bun.addColorStop(0, "#e5b46b");
  bun.addColorStop(1, "#c98e45");
  ctx.fillStyle = bun;
  ctx.globalAlpha = 0.85;
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = "#3a2a1c";
  for (let i = 0; i < 120; i++) {
    const x = 120 + hash(i) * 760;
    const y = 104 + hash(i + 500) * 246;
    ctx.fillRect(x, y, 2, 1.5);
  }
  roundRect(ctx, 120, 182, 760, 92, 46);
  ctx.fillStyle = "#a8432c";
  ctx.fill();
  ctx.strokeStyle = "#7f2f1f";
  ctx.lineWidth = 2;
  ctx.stroke();
  // The mustard trail.
  ctx.strokeStyle = C.mustard;
  ctx.lineWidth = 9;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  for (let x = 150; x <= 850; x += 25) {
    const y = 228 + (Math.floor((x - 150) / 25) % 2 ? -24 : 24);
    if (x === 150) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
  for (let i = 0; i < 70; i++) {
    const x = 150 + hash(i + 40) * 700;
    const y = 194 + hash(i + 90) * 68;
    ctx.fillStyle = i % 3 === 0 ? "#f5f2e8" : "#3f9a3a";
    ctx.fillRect(x, y, 4, 4);
  }
  ctx.restore();

  // "No ketchup" plaque on the divider.
  ctx.save();
  ctx.translate(236, 517);
  roundRect(ctx, 0, 0, 132, 26, 5);
  ctx.fillStyle = "#fffaf0";
  ctx.fill();
  ctx.strokeStyle = C.chiRed;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(15, 13, 8, 0, Math.PI * 2);
  ctx.fillStyle = "#d83a2a";
  ctx.fill();
  ctx.strokeStyle = C.chiRed;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(15, 13, 10, 0, Math.PI * 2);
  ctx.moveTo(8, 6);
  ctx.lineTo(22, 20);
  ctx.stroke();
  ctx.font = `700 13px ${view.fontFamily}`;
  ctx.fillStyle = C.ink;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText("NO KETCHUP", 32, 14);
  ctx.restore();
}

function drawSoxScoreboard(ctx: Ctx, s: HoleSession, t: number, view: View) {
  let lastPop = -Infinity;
  for (const b of s.hole.bumpers ?? []) {
    const at = s.flashes.get(b.id);
    if (at !== undefined) lastPop = Math.max(lastPop, at);
  }
  const lit = Math.max(0, 1 - (s.t - lastPop) / 1.2);
  ctx.save();
  roundRect(ctx, 330, 14, 340, 80, 6);
  ctx.fillStyle = "#1e1f21";
  ctx.fill();
  for (let i = 0; i < 26; i++) {
    for (let j = 0; j < 3; j++) {
      const on = lit > 0 && hash(i * 7 + j + Math.floor(s.t * 12)) > 0.4;
      ctx.beginPath();
      ctx.arc(348 + i * 12.2, 62 + j * 9, 2.4, 0, Math.PI * 2);
      ctx.fillStyle = on ? "#ffe27a" : "#3b3d40";
      ctx.fill();
    }
  }
  ctx.font = `700 18px ${view.fontFamily}`;
  ctx.fillStyle = lit > 0 ? "#ffffff" : "#c4c9cc";
  ctx.textAlign = "center";
  ctx.fillText("SOX", 500, 44);
  for (const x of [355, 645]) {
    ctx.save();
    ctx.translate(x, 34);
    ctx.rotate(t * (1 + lit * 6));
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 2);
      ctx.fillStyle = ["#c8102e", "#ffffff", "#41b6e6", "#f2b632"][i];
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(14, -4);
      ctx.lineTo(10, 6);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
  ctx.restore();
}

function drawWrigleyScoreboard(ctx: Ctx, view: View) {
  ctx.save();
  roundRect(ctx, 420, 6, 160, 44, 4);
  ctx.fillStyle = "#1f4d2c";
  ctx.fill();
  ctx.strokeStyle = "#e9e4d6";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.font = `600 11px ${view.fontFamily}`;
  ctx.fillStyle = "#f4efe6";
  ctx.textAlign = "center";
  ctx.fillText("1 2 3 4 5 6 7 8 9", 500, 24);
  ctx.fillText("0 0 1 0 2 0 0 0 1", 500, 40);
  ctx.restore();
}

function drawAim(ctx: Ctx, s: HoleSession) {
  if (!s.canAim) return;
  const { ball } = s;
  ctx.save();
  const n = s.preview.length;
  s.preview.forEach((p, i) => {
    ctx.beginPath();
    ctx.arc(p.x, p.y, 2.6, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255,255,255,${0.9 * (1 - i / Math.max(n, 1)) + 0.1})`;
    ctx.fill();
  });

  const dx = Math.cos(s.aimAngle);
  const dy = Math.sin(s.aimAngle);
  if (s.dragging) {
    ctx.setLineDash([4, 5]);
    ctx.strokeStyle = "rgba(255,255,255,0.6)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(ball.x, ball.y);
    ctx.lineTo(ball.x - dx * (30 + s.power * 70), ball.y - dy * (30 + s.power * 70));
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  const tipX = ball.x + dx * 30;
  const tipY = ball.y + dy * 30;
  ctx.moveTo(tipX, tipY);
  ctx.lineTo(tipX - dx * 9 - dy * 6, tipY - dy * 9 + dx * 6);
  ctx.lineTo(tipX - dx * 9 + dy * 6, tipY - dy * 9 - dx * 6);
  ctx.closePath();
  ctx.fill();

  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.arc(ball.x, ball.y, 21, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(0,0,0,0.28)";
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(ball.x, ball.y, 21, -Math.PI / 2, -Math.PI / 2 + s.power * Math.PI * 2);
  ctx.strokeStyle = powerColor(s.power);
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.restore();
}

export function powerColor(power: number) {
  if (power < 0.5) return mix([84, 214, 140], [242, 182, 50], power / 0.5);
  return mix([242, 182, 50], [214, 58, 46], (power - 0.5) / 0.5);
}

function mix(a: number[], b: number[], k: number) {
  const c = a.map((v, i) => Math.round(v + (b[i] - v) * k));
  return `rgb(${c[0]}, ${c[1]}, ${c[2]})`;
}

function drawBall(ctx: Ctx, s: HoleSession, view: View) {
  const { ball } = s;
  let x = ball.x;
  let y = ball.y;
  let scale = s.ballScale;
  if (s.mode === "tunnel" && s.tunnel) {
    // Hidden in the net pipe; a dot travels along it.
    const k = Math.min(1, s.modeTimer / s.tunnel.duration);
    const path = s.tunnel.path;
    const idx = k * (path.length - 1);
    const i = Math.min(path.length - 2, Math.floor(idx));
    const f = idx - i;
    x = path[i].x + (path[i + 1].x - path[i].x) * f;
    y = path[i].y + (path[i + 1].y - path[i].y) * f;
    scale = 0.6;
  }
  if (scale <= 0.01) return;
  const r = BALL_RADIUS * scale;
  ctx.save();
  if (s.mode !== "tunnel") {
    ctx.beginPath();
    ctx.ellipse(x + 2.5, y + 3.5, r, r * 0.9, 0, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(0,0,0,0.3)";
    ctx.fill();
  }
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
  g.addColorStop(0, "#ffffff");
  g.addColorStop(0.55, view.ballColor);
  g.addColorStop(1, shade(view.ballColor));
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = "rgba(0,0,0,0.25)";
  ctx.lineWidth = 0.8;
  ctx.stroke();
  ctx.restore();
}

function shade(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.round(((n >> 16) & 255) * 0.72);
  const g = Math.round(((n >> 8) & 255) * 0.72);
  const b = Math.round((n & 255) * 0.72);
  return `rgb(${r}, ${g}, ${b})`;
}

function drawOverlays(ctx: Ctx, s: HoleSession, t: number, view: View) {
  const { hole } = s;
  ctx.save();
  switch (hole.slug) {
    case "willis-tower": {
      // The tower spans the tunnel; the ball shows through as a silhouette.
      ctx.fillStyle = "rgba(28,31,35,0.78)";
      ctx.fillRect(410, 274, 190, 52);
      ctx.strokeStyle = "rgba(255,255,255,0.18)";
      ctx.lineWidth = 1;
      for (let x = 420; x < 600; x += 10) {
        ctx.beginPath();
        ctx.moveTo(x, 276);
        ctx.lineTo(x, 324);
        ctx.stroke();
      }
      ctx.fillStyle = "#15181b";
      ctx.fillRect(472, 238, 66, 124);
      ctx.fillStyle = "#2b3035";
      ctx.fillRect(482, 258, 46, 84);
      ctx.strokeStyle = "#e9e4d6";
      ctx.lineWidth = 3;
      ctx.lineCap = "round";
      for (const x of [494, 516]) {
        ctx.beginPath();
        ctx.moveTo(x, 290);
        ctx.lineTo(x + 26, 250);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(520, 250, 3, 0, Math.PI * 2);
      ctx.fillStyle = Math.sin(t * 3) > 0 ? C.chiRed : "#5a1a1a";
      ctx.fill();
      break;
    }
    case "chinatown-gate": {
      ctx.translate(560, 450);
      const layer = (w: number, h: number, color: string) => {
        roundRect(ctx, -w / 2, -h / 2, w, h, 6);
        ctx.fillStyle = color;
        ctx.fill();
      };
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = "rgba(0,0,0,0.2)";
      roundRect(ctx, -22 + 4, -110 + 6, 44, 220, 6);
      ctx.fill();
      layer(44, 220, "#1f7a52");
      layer(30, 196, "#b3202a");
      layer(14, 150, "#e0b040");
      ctx.fillStyle = "#b3202a";
      ctx.fillRect(-4, -24, 8, 48);
      ctx.globalAlpha = 1;
      break;
    }
    case "pritzker-pavilion": {
      ctx.strokeStyle = "rgba(230,236,240,0.28)";
      ctx.lineWidth = 2;
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.ellipse(470, 300, 230 + i * 50, 120 + i * 45, 0, Math.PI * 0.6, Math.PI * 1.4);
        ctx.stroke();
      }
      ctx.strokeStyle = "rgba(240,244,246,0.85)";
      ctx.lineWidth = 4;
      ctx.lineCap = "round";
      for (let i = 0; i < 6; i++) {
        const a = -1.1 + i * 0.44;
        ctx.beginPath();
        ctx.moveTo(850 + Math.cos(a) * 92, 300 + Math.sin(a) * 92);
        ctx.quadraticCurveTo(
          850 + Math.cos(a) * 140 + 20,
          300 + Math.sin(a) * 140,
          850 + Math.cos(a + 0.25) * 130 + 30,
          300 + Math.sin(a + 0.25) * 130,
        );
        ctx.stroke();
      }
      break;
    }
    case "bulls-hoop": {
      const tunnel = hole.tunnels?.[0];
      if (tunnel) {
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        tracePath(ctx, tunnel.path, false);
        ctx.strokeStyle = "rgba(0,0,0,0.25)";
        ctx.lineWidth = 22;
        ctx.stroke();
        ctx.strokeStyle = C.chiRed;
        ctx.globalAlpha = 0.78;
        ctx.lineWidth = 18;
        ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.setLineDash([3, 9]);
        ctx.strokeStyle = "#1e1f21";
        ctx.lineWidth = 18;
        ctx.stroke();
        ctx.setLineDash([]);
        if (s.mode === "tunnel") drawBall(ctx, s, view);
      }
      break;
    }
  }
  ctx.restore();
}

function drawFlag(ctx: Ctx, s: HoleSession, t: number) {
  const { cup } = s.hole;
  const near = Math.hypot(s.ball.x - cup.x, s.ball.y - cup.y) < 90 || s.mode === "sinking";
  ctx.save();
  ctx.globalAlpha = near ? 0.3 : 1;
  ctx.strokeStyle = "rgba(0,0,0,0.25)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cup.x, cup.y);
  ctx.lineTo(cup.x + 22, cup.y - 8);
  ctx.stroke();
  ctx.strokeStyle = "#f4f6f7";
  ctx.lineWidth = 3;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(cup.x, cup.y);
  ctx.lineTo(cup.x, cup.y - 52);
  ctx.stroke();
  // Chicago flag: two light-blue stripes and four red six-pointed stars.
  const fx = cup.x + 1.5;
  const fy = cup.y - 52;
  const wave = (u: number) => Math.sin(t * 4 + u * 4) * 2.2 * u;
  ctx.beginPath();
  ctx.moveTo(fx, fy);
  for (let u = 0; u <= 1; u += 0.25) ctx.lineTo(fx + u * 36, fy + wave(u));
  for (let u = 1; u >= 0; u -= 0.25) ctx.lineTo(fx + u * 36, fy + 22 + wave(u));
  ctx.closePath();
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.strokeStyle = "rgba(0,0,0,0.2)";
  ctx.lineWidth = 0.8;
  ctx.stroke();
  ctx.fillStyle = C.chiBlue;
  for (const sy of [4.5, 15]) {
    ctx.beginPath();
    for (let u = 0; u <= 1; u += 0.25) ctx.lineTo(fx + u * 36, fy + sy + wave(u));
    for (let u = 1; u >= 0; u -= 0.25) ctx.lineTo(fx + u * 36, fy + sy + 2.6 + wave(u));
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = C.chiRed;
  for (let i = 0; i < 4; i++) {
    const u = 0.17 + i * 0.22;
    star(ctx, fx + u * 36, fy + 11 + wave(u), 2.6);
  }
  ctx.restore();
}

function star(ctx: Ctx, x: number, y: number, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
    const rr = i % 2 ? r * 0.5 : r;
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fill();
}

function drawParticles(ctx: Ctx, s: HoleSession, view: View) {
  ctx.save();
  for (const p of s.particles) {
    ctx.globalAlpha = Math.max(0, 1 - p.life / p.max);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.font = `700 20px ${view.fontFamily}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  for (const c of s.callouts) {
    const age = s.t - c.born;
    ctx.save();
    ctx.translate(c.x, c.y);
    if (view.portrait) ctx.rotate(-Math.PI / 2);
    ctx.globalAlpha = Math.max(0, 1 - age / 1.4);
    ctx.strokeStyle = "rgba(20,35,26,0.85)";
    ctx.lineWidth = 5;
    ctx.strokeText(c.text, 0, -age * 26);
    ctx.fillStyle = "#ffffff";
    ctx.fillText(c.text, 0, -age * 26);
    ctx.restore();
  }
  ctx.restore();
}
