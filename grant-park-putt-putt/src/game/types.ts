export type Vec = { x: number; y: number };

export type WallStyle = "curb" | "steel" | "ivy" | "brick" | "ribbon" | "baffle" | "rail";

export type SolidStyle =
  | "bean"
  | "limestone"
  | "tower"
  | "lion"
  | "picasso"
  | "steel"
  | "backboard"
  | "pavilion";

export type BumperStyle =
  | "fountain"
  | "pillar"
  | "mustard"
  | "tree"
  | "pop"
  | "corncob"
  | "peg"
  | "tomato"
  | "column";

/** An open (or closed) chain of curb segments the ball bounces off. */
export type Wall = {
  points: Vec[];
  closed?: boolean;
  style?: WallStyle;
  restitution?: number;
  /** Half the drawn curb thickness; the ball collides with the curb's edge. */
  thickness?: number;
};

/** A filled, closed obstacle. Its outline is a wall. */
export type Solid = {
  id: string;
  points: Vec[];
  style: SolidStyle;
  restitution?: number;
};

export type Bumper = {
  id: string;
  x: number;
  y: number;
  r: number;
  style: BumperStyle;
  restitution?: number;
  /** Minimum speed the bumper fires the ball away at (pop bumpers). */
  kick?: number;
};

export type ZoneShape =
  | { shape: "rect"; x: number; y: number; w: number; h: number }
  | { shape: "circle"; x: number; y: number; r: number }
  | { shape: "poly"; points: Vec[] };

export type Zone = ZoneShape &
  (
    | { kind: "slope"; accel: Vec; label?: string }
    | { kind: "wind"; accel: Vec }
    | { kind: "mound"; strength: number }
    | { kind: "sand" }
    | { kind: "water" }
  );

export type Tunnel = {
  id: string;
  entry: Vec;
  entryRadius: number;
  /** Balls faster than this skip over the entry. */
  maxSpeed: number;
  exit: Vec;
  exitDir: Vec;
  exitSpeed: number;
  /** Polyline the ball travels along while hidden, for rendering. */
  path: Vec[];
  duration: number;
};

export type ChimeRamp = {
  x: number;
  y: number;
  w: number;
  h: number;
  bars: number;
};

export type Mover =
  | {
      kind: "rotor";
      id: string;
      cx: number;
      cy: number;
      /** Radians per second. */
      omega: number;
      spokes: number;
      inner: number;
      outer: number;
      thickness: number;
      hubRadius: number;
      gondolaRadius?: number;
      style: "ferris" | "pinwheel";
    }
  | {
      /** A spinning rim with gaps, like a Ferris wheel seen from above. */
      kind: "ring";
      id: string;
      cx: number;
      cy: number;
      radius: number;
      gaps: number;
      /** Angular width of each opening, in radians. */
      gapAngle: number;
      omega: number;
      thickness: number;
    }
  | {
      kind: "train";
      id: string;
      x: number;
      width: number;
      carLength: number;
      cars: number;
      carGap: number;
      speed: number;
      /** Y range the train loops through (it wraps around). */
      yFrom: number;
      yTo: number;
    }
  | {
      kind: "bascule";
      id: string;
      x1: number;
      x2: number;
      /** Bank-to-bank span of the bridge over the river. */
      y1: number;
      y2: number;
      period: number;
    };

export type Hole = {
  number: number;
  slug: string;
  name: string;
  par: number;
  blurb: string;
  tip: string;
  /** True for holes modelled on real City Mini Golf signature obstacles. */
  signature?: boolean;
  tee: Vec;
  cup: Vec;
  /** Playable surface. Leaving it is out of bounds. */
  green: Vec[];
  /** Edge indices of `green` (edge i runs from point i to i+1) that have no curb. */
  openEdges?: number[];
  greenWallStyle?: WallStyle;
  walls?: Wall[];
  solids?: Solid[];
  bumpers?: Bumper[];
  zones?: Zone[];
  tunnels?: Tunnel[];
  chimes?: ChimeRamp[];
  movers?: Mover[];
};
