import type { SoundBoard } from "./audio";
import { MAX_STROKES, OB_PENALTY } from "./course";
import { timingCue } from "./timing";
import {
  type Ball,
  type Geometry,
  MAX_SHOT_SPEED,
  type PhysicsEvent,
  STEP,
  basculeOpen,
  compileHole,
  moverGeometry,
  previewShot,
  stepBall,
  unsettled,
} from "./physics";
import type { Hole, Tunnel, Vec } from "./types";

export type SessionMode = "aim" | "rolling" | "sinking" | "splash" | "tunnel" | "done";

export type SessionCallbacks = {
  onStroke: (strokes: number) => void;
  onComplete: (strokes: number, holedOut: boolean) => void;
  onAnnounce: (message: string) => void;
};

export type Particle = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  color: string;
  size: number;
  gravity: number;
};

export type Callout = { text: string; x: number; y: number; born: number };

/** Pixels of drag (on screen) for a full-power putt. */
const FULL_POWER_DRAG_PX = 170;
const SPARK_COLORS = ["#c8102e", "#ffffff", "#41b6e6", "#f2b632"];

export function shotSpeed(power: number) {
  return MAX_SHOT_SPEED * Math.pow(Math.max(0, Math.min(1, power)), 1.2);
}

/** One player's attempt at one hole: physics, input and effects. */
export class HoleSession {
  readonly hole: Hole;
  readonly statics: Geometry;
  t = 0;
  mode: SessionMode = "aim";
  modeTimer = 0;
  ball: Ball;
  shotStart: Vec;
  strokes = 0;
  aimAngle: number;
  power = 0.5;
  dragging = false;
  charging = false;
  inputEnabled = false;
  ballScale = 1;
  tunnel: Tunnel | null = null;
  readonly flashes = new Map<string, number>();
  readonly chimeFlash = new Map<number, number>();
  particles: Particle[] = [];
  callouts: Callout[] = [];
  preview: Vec[] = [];

  private acc = 0;
  private chargeDir = 1;
  private dragStart: Vec | null = null;
  private dragPx = 1;
  private dragMoved = false;
  private savedAim = { angle: 0, power: 0.5 };
  private previewKey = "";
  private bridgeWasDown = true;
  private readonly hasMovers: boolean;

  readonly maxStrokes: number;

  constructor(
    hole: Hole,
    private readonly sound: SoundBoard,
    private readonly callbacks: SessionCallbacks,
    maxStrokes = MAX_STROKES,
  ) {
    this.hole = hole;
    this.maxStrokes = maxStrokes;
    this.statics = compileHole(hole);
    this.hasMovers = (hole.movers ?? []).length > 0;
    this.ball = { x: hole.tee.x, y: hole.tee.y, vx: 0, vy: 0, restTimer: 0, overCup: false };
    this.shotStart = { ...hole.tee };
    this.aimAngle = this.angleToCup();
  }

  get canAim() {
    return this.inputEnabled && this.mode === "aim";
  }

  /** Live read on a timed obstacle, or null on a hole that does not move. */
  get cue() {
    return timingCue(this.hole, this.t);
  }

  private angleToCup() {
    return Math.atan2(this.hole.cup.y - this.ball.y, this.hole.cup.x - this.ball.x);
  }

  update(rawDt: number) {
    const dt = Math.min(rawDt, 1 / 20);
    this.t += dt;
    this.modeTimer += dt;

    if (this.charging) {
      this.power += this.chargeDir * dt * 0.85;
      if (this.power >= 1) {
        this.power = 1;
        this.chargeDir = -1;
      } else if (this.power <= 0.02) {
        this.power = 0.02;
        this.chargeDir = 1;
      }
    }

    for (const m of this.hole.movers ?? []) {
      if (m.kind !== "bascule") continue;
      const down = basculeOpen(m, this.t) === 0;
      if (this.bridgeWasDown && !down) this.sound.bridgeBell();
      this.bridgeWasDown = down;
    }

    if (this.mode === "rolling" || (this.mode === "aim" && this.idleNeedsPhysics())) this.simulate(dt);
    else if (this.mode === "sinking") {
      this.ball.x += (this.hole.cup.x - this.ball.x) * Math.min(1, dt * 14);
      this.ball.y += (this.hole.cup.y - this.ball.y) * Math.min(1, dt * 14);
      this.ballScale = Math.max(0, 1 - this.modeTimer / 0.35);
      if (this.modeTimer > 0.5) this.finish(true);
    } else if (this.mode === "splash") {
      if (this.modeTimer > 0.9) {
        this.ball = { ...this.ball, x: this.shotStart.x, y: this.shotStart.y, vx: 0, vy: 0, restTimer: 0 };
        this.ballScale = 1;
        if (this.strokes >= this.maxStrokes) this.finish(false);
        else this.enterAim();
      }
    } else if (this.mode === "tunnel" && this.tunnel) {
      if (this.modeTimer >= this.tunnel.duration) {
        const tunnel = this.tunnel;
        this.tunnel = null;
        this.ball.x = tunnel.exit.x;
        this.ball.y = tunnel.exit.y;
        this.ball.vx = tunnel.exitDir.x * tunnel.exitSpeed;
        this.ball.vy = tunnel.exitDir.y * tunnel.exitSpeed;
        this.ballScale = 1;
        this.setMode("rolling");
      }
    }

    this.updateParticles(dt);
    this.updatePreview();
  }

  /** Aiming still has to notice movers, and slopes friction cannot hold. */
  private idleNeedsPhysics() {
    return this.hasMovers || unsettled(this.hole, this.ball);
  }

  private simulate(dt: number) {
    this.acc += dt;
    const events: PhysicsEvent[] = [];
    while (this.acc >= STEP && (this.mode === "rolling" || this.mode === "aim")) {
      this.acc -= STEP;
      const t = this.t - this.acc;
      const dynamics = this.hasMovers ? moverGeometry(this.hole, t) : EMPTY;
      events.length = 0;
      const alive = stepBall(this.ball, { hole: this.hole, statics: this.statics, dynamics, t }, events);
      for (const event of events) this.handle(event);
      if (!alive) {
        // Resting again while already aiming must not reset the player's aim.
        if (this.mode === "rolling") this.enterAim();
      } else if (this.mode === "aim" && Math.hypot(this.ball.vx, this.ball.vy) > 0.2) {
        // A mover or slope started the ball. That is not a new stroke.
        this.setMode("rolling");
      }
    }
  }

  private handle(event: PhysicsEvent) {
    switch (event.type) {
      case "bounce": {
        if (event.id) this.flashes.set(event.id, this.t);
        const kind =
          event.style === "ivy"
            ? "ivy"
            : event.style === "steel" || event.style === "ribbon" || event.style === "rail" || event.id === "bean"
              ? "steel"
              : "wall";
        this.sound.bounce(event.speed, kind);
        break;
      }
      case "pop": {
        this.flashes.set(event.id, this.t);
        this.sound.pop();
        this.burst(event.x, event.y, 26, SPARK_COLORS, 260);
        this.callout("Ka-boom!", event.x, event.y - 34);
        break;
      }
      case "lip":
        this.sound.lip();
        this.callout("Lipped out!", this.hole.cup.x, this.hole.cup.y - 30);
        this.callbacks.onAnnounce("Lipped out. Too much pace.");
        break;
      case "cup":
        this.acc = 0;
        this.sound.cup();
        this.setMode("sinking");
        break;
      case "water":
      case "ob": {
        this.acc = 0;
        this.strokes = Math.min(this.maxStrokes, this.strokes + OB_PENALTY);
        this.callbacks.onStroke(this.strokes);
        if (event.type === "water") {
          this.sound.splash();
          this.burst(event.x, event.y, 22, ["#d6ecf7", "#8cc6e6", "#ffffff"], 150);
          this.callout("Splash! +1", event.x, event.y - 30);
          this.callbacks.onAnnounce("Splash. One stroke penalty.");
        } else {
          this.sound.outOfBounds();
          this.callout("Out of bounds +1", this.ball.x, this.ball.y - 30);
          this.callbacks.onAnnounce("Out of bounds. One stroke penalty.");
        }
        this.ballScale = event.type === "water" ? 0 : 1;
        this.setMode("splash");
        break;
      }
      case "chime":
        this.chimeFlash.set(event.bar, this.t);
        this.sound.chime(event.bar);
        break;
      case "tunnel":
        this.acc = 0;
        this.tunnel = event.tunnel;
        this.flashes.set(event.tunnel.id, this.t);
        this.sound.swish();
        this.callout("Swish!", event.tunnel.entry.x, event.tunnel.entry.y - 34);
        this.ballScale = 0;
        this.setMode("tunnel");
        break;
      case "rest":
        break;
    }
  }

  private setMode(mode: SessionMode) {
    this.mode = mode;
    this.modeTimer = 0;
  }

  private enterAim() {
    this.ball.vx = 0;
    this.ball.vy = 0;
    if (this.strokes >= this.maxStrokes) {
      this.finish(false);
      return;
    }
    this.setMode("aim");
    this.aimAngle = this.angleToCup();
    this.previewKey = "";
  }

  private finish(holedOut: boolean) {
    if (this.mode === "done") return;
    this.setMode("done");
    this.charging = false;
    this.dragging = false;
    if (holedOut && this.strokes === 1) {
      this.burst(this.hole.cup.x, this.hole.cup.y, 60, SPARK_COLORS, 340);
    }
    this.callbacks.onComplete(this.strokes, holedOut);
  }

  shoot() {
    if (!this.canAim || this.power < 0.03) return;
    const speed = shotSpeed(this.power);
    this.strokes += 1;
    this.shotStart = { x: this.ball.x, y: this.ball.y };
    this.ball.vx = Math.cos(this.aimAngle) * speed;
    this.ball.vy = Math.sin(this.aimAngle) * speed;
    this.ball.restTimer = 0;
    this.ball.overCup = false;
    this.charging = false;
    this.acc = 0;
    this.preview = [];
    this.sound.putt(this.power);
    this.callbacks.onStroke(this.strokes);
    this.setMode("rolling");
  }

  /** Puts the ball back where the last shot was played from. The stroke still counts. */
  resetShot() {
    if (this.mode !== "rolling" && this.mode !== "aim") return;
    this.ball = { x: this.shotStart.x, y: this.shotStart.y, vx: 0, vy: 0, restTimer: 0, overCup: false };
    this.acc = 0;
    this.enterAim();
  }

  pointerDown(p: Vec, pxPerWorld: number) {
    if (!this.canAim) return false;
    this.dragging = true;
    this.dragMoved = false;
    this.dragStart = p;
    this.dragPx = pxPerWorld;
    this.savedAim = { angle: this.aimAngle, power: this.power };
    return true;
  }

  pointerMove(p: Vec) {
    if (!this.dragging || !this.dragStart) return;
    const dx = this.dragStart.x - p.x;
    const dy = this.dragStart.y - p.y;
    const px = Math.hypot(dx, dy) * this.dragPx;
    if (px < 6 && !this.dragMoved) return;
    this.dragMoved = true;
    this.aimAngle = Math.atan2(dy, dx);
    this.power = Math.min(1, px / FULL_POWER_DRAG_PX);
  }

  pointerUp() {
    if (!this.dragging) return;
    this.dragging = false;
    this.dragStart = null;
    if (this.dragMoved && this.power >= 0.04) this.shoot();
    else this.cancelDrag();
  }

  cancelDrag() {
    this.dragging = false;
    this.dragStart = null;
    this.aimAngle = this.savedAim.angle;
    this.power = this.savedAim.power;
  }

  rotateAim(radians: number) {
    if (!this.canAim) return;
    this.aimAngle += radians;
  }

  nudgePower(delta: number) {
    if (!this.canAim) return;
    this.power = Math.max(0.04, Math.min(1, this.power + delta));
  }

  startCharge() {
    if (!this.canAim || this.charging) return;
    this.charging = true;
    this.chargeDir = 1;
    this.power = 0.02;
  }

  releaseCharge() {
    if (!this.charging) return;
    this.charging = false;
    this.shoot();
  }

  private updatePreview() {
    if (this.mode !== "aim" || !this.inputEnabled) {
      this.preview = [];
      return;
    }
    const tick = this.hasMovers ? Math.floor(this.t * 12) : 0;
    const key = `${this.aimAngle.toFixed(3)}|${this.power.toFixed(3)}|${tick}`;
    if (key === this.previewKey) return;
    this.previewKey = key;
    const speed = shotSpeed(this.power);
    this.preview = previewShot(
      this.hole,
      this.statics,
      this.t,
      this.ball,
      Math.cos(this.aimAngle) * speed,
      Math.sin(this.aimAngle) * speed,
    );
  }

  private burst(x: number, y: number, count: number, colors: string[], speed: number) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.3 + Math.random() * 0.7);
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        life: 0,
        max: 0.6 + Math.random() * 0.5,
        color: colors[i % colors.length],
        size: 2 + Math.random() * 2.5,
        gravity: 220,
      });
    }
  }

  private callout(text: string, x: number, y: number) {
    this.callouts.push({ text, x, y, born: this.t });
  }

  private updateParticles(dt: number) {
    for (const p of this.particles) {
      p.life += dt;
      p.vy += p.gravity * dt;
      p.vx *= 1 - dt * 1.6;
      p.vy *= 1 - dt * 1.6;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    this.particles = this.particles.filter((p) => p.life < p.max);
    this.callouts = this.callouts.filter((c) => this.t - c.born < 1.4);
  }
}

const EMPTY: Geometry = { segments: [], circles: [] };
