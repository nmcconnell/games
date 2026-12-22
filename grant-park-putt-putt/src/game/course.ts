import { arc, band, ellipse, rect, spline, v } from "./geometry";
import type { Hole, Vec, Wall } from "./types";

export const WORLD_WIDTH = 1000;
export const WORLD_HEIGHT = 600;

export const COURSE_NAME = "Grant Park Putt Putt";
export const COURSE_CREDIT = "Inspired by City Mini Golf at Maggie Daley Park, Grant Park";
export const COURSE_ADDRESS = "337 E Randolph St, Chicago";
export const MAX_STROKES = 6;
export const OB_PENALTY = 1;

function chamfered(x: number, y: number, w: number, h: number, c: number): Vec[] {
  return [
    v(x + c, y),
    v(x + w - c, y),
    v(x + w, y + c),
    v(x + w, y + h - c),
    v(x + w - c, y + h),
    v(x + c, y + h),
    v(x, y + h - c),
    v(x, y + c),
  ];
}

function tangentWall(cx: number, cy: number, radius: number, angle: number, length: number): Wall {
  const px = cx + Math.cos(angle) * radius;
  const py = cy + Math.sin(angle) * radius;
  const dx = -Math.sin(angle) * (length / 2);
  const dy = Math.cos(angle) * (length / 2);
  return { points: [v(px - dx, py - dy), v(px + dx, py + dy)], style: "steel", restitution: 0.9 };
}

/* Hole 1: Gehry's snaking BP Bridge. */
const bpCenter = spline([v(90, 430), v(260, 330), v(470, 390), v(680, 270), v(905, 220)], 12);

/* Hole 10: Wrigley outfield arc through the foul poles and dead center. */
const ivyArc = arc(500, 490, 420, Math.atan2(-260, -330), Math.atan2(-260, 330), 22);

/* Hole 16: Lake Michigan shoreline, drawn right to left. */
const shoreY = (x: number) => 250 + 22 * Math.sin(x / 70) + 8 * Math.sin(x / 23);
const shoreline: Vec[] = [];
for (let x = 930; x >= 70; x -= 43) shoreline.push(v(x, shoreY(x)));
if (shoreline[shoreline.length - 1].x !== 70) shoreline.push(v(70, shoreY(70)));
const lakefrontGreen: Vec[] = [v(70, 500), v(930, 500), ...shoreline];
const lakefrontOpen = shoreline.slice(0, -1).map((_, i) => i + 2);

/* Hole 7: Picasso pegboard, staggered rows. */
const picassoPegs = [500, 560, 620, 680, 740].flatMap((x, col) =>
  Array.from({ length: col % 2 === 0 ? 7 : 6 }, (_, row) => ({
    id: `peg-${col}-${row}`,
    x,
    y: (col % 2 === 0 ? 132 : 160) + row * 56,
    r: 8,
    style: "peg" as const,
    restitution: 0.72,
  })),
);

export const course: Hole[] = [
  {
    number: 1,
    slug: "bp-bridge",
    name: "BP Bridge",
    par: 2,
    blurb:
      "Frank Gehry's stainless-steel snake of a footbridge links Maggie Daley Park to Millennium Park.",
    tip: "Follow the curve: a firm putt off the first bend sets up the cup.",
    tee: v(135, 404),
    cup: v(850, 232),
    green: band(bpCenter, 74),
    greenWallStyle: "steel",
  },
  {
    number: 2,
    slug: "cloud-gate",
    name: "Cloud Gate (The Bean)",
    par: 2,
    blurb: "Anish Kapoor's 110-ton mirrored bean reflects the skyline back at Millennium Park.",
    tip: "The Bean is lively. Bank around either side of it.",
    tee: v(190, 305),
    cup: v(815, 305),
    green: chamfered(110, 120, 780, 370, 64),
    solids: [
      {
        id: "bean",
        style: "bean",
        restitution: 0.92,
        points: ellipse(500, 305, 125, 72, 36, (a) => 1 - 0.2 * Math.max(0, Math.sin(a)) ** 6),
      },
    ],
  },
  {
    number: 3,
    slug: "buckingham-fountain",
    name: "Buckingham Fountain",
    par: 3,
    blurb: "Clarence Buckingham Memorial Fountain has anchored Grant Park since 1927.",
    tip: "Keep it out of the basin. The angled steel walls are your friends.",
    tee: v(230, 470),
    cup: v(770, 140),
    green: chamfered(120, 70, 760, 470, 110),
    bumpers: [{ id: "fountain", x: 500, y: 305, r: 46, style: "fountain", restitution: 0.6 }],
    zones: [{ shape: "circle", x: 500, y: 305, r: 104, kind: "water" }],
    walls: [45, 135, 225, 315].map((deg) =>
      tangentWall(500, 305, 182, (deg * Math.PI) / 180, 84),
    ),
  },
  {
    number: 4,
    slug: "art-institute-lions",
    name: "Art Institute Lions",
    par: 2,
    blurb: "Edward Kemeys' bronze lions have guarded the Michigan Avenue steps since 1894.",
    tip: "Thread the lions, then aim high. The arrows show the green breaking toward the bottom.",
    tee: v(140, 300),
    cup: v(858, 222),
    green: chamfered(80, 150, 850, 300, 30),
    solids: [
      { id: "lion-north", style: "lion", points: rect(495, 150, 70, 122) },
      { id: "lion-south", style: "lion", points: rect(495, 328, 70, 122) },
    ],
    zones: [{ shape: "rect", x: 565, y: 150, w: 365, h: 300, kind: "slope", accel: v(0, 130), label: "BREAK" }],
  },
  {
    number: 5,
    slug: "pritzker-pavilion",
    name: "Pritzker Pavilion",
    par: 3,
    blurb: "Gehry's billowing steel bandshell and lawn trellis host free summer concerts.",
    tip: "Pick a lane around the lawn. The ribbons funnel you to the stage.",
    tee: v(130, 300),
    cup: v(850, 300),
    green: [
      v(80, 180),
      v(300, 90),
      v(720, 70),
      v(940, 150),
      v(940, 450),
      v(720, 530),
      v(300, 510),
      v(80, 420),
    ],
    solids: [
      {
        id: "great-lawn",
        style: "pavilion",
        restitution: 0.8,
        points: ellipse(470, 300, 190, 56, 32),
      },
    ],
    walls: [
      { points: spline([v(690, 96), v(752, 168), v(792, 236)], 8), style: "ribbon", restitution: 0.95 },
      { points: spline([v(690, 504), v(752, 432), v(792, 364)], 8), style: "ribbon", restitution: 0.95 },
      { points: arc(850, 300, 90, -1.25, 1.25, 14), style: "ribbon", restitution: 0.7 },
    ],
  },
  {
    number: 6,
    slug: "willis-tower",
    name: "Willis Tower",
    par: 3,
    signature: true,
    blurb: "City Mini Golf's six-foot Willis Tower lets you putt straight underneath it.",
    tip: "Shoot the tunnel under the tower, or take the long bank around.",
    tee: v(130, 300),
    cup: v(828, 186),
    green: chamfered(70, 70, 860, 460, 50),
    solids: [
      { id: "tower-north", style: "tower", points: rect(410, 150, 190, 124) },
      { id: "tower-south", style: "tower", points: rect(410, 326, 190, 124) },
    ],
  },
  {
    number: 7,
    slug: "picasso-plinko",
    name: "Daley Plaza Picasso",
    par: 3,
    signature: true,
    blurb: "The untitled Picasso in Daley Plaza becomes City Mini Golf's Plinko pegboard.",
    tip: "Charge the ramp. Follow the arrows: the pegboard slopes down toward the cup.",
    tee: v(110, 300),
    cup: v(895, 300),
    green: chamfered(60, 90, 880, 420, 40),
    zones: [
      { shape: "rect", x: 170, y: 90, w: 230, h: 420, kind: "slope", accel: v(-330, 0), label: "RAMP" },
      { shape: "rect", x: 470, y: 90, w: 320, h: 420, kind: "slope", accel: v(175, 0), label: "BREAK" },
    ],
    solids: [
      {
        id: "picasso",
        style: "picasso",
        restitution: 0.7,
        points: [
          v(418, 250),
          v(446, 238),
          v(462, 268),
          v(452, 300),
          v(466, 336),
          v(440, 362),
          v(420, 338),
          v(430, 300),
        ],
      },
    ],
    bumpers: picassoPegs,
    walls: [
      { points: [v(790, 108), v(870, 250)], style: "steel" },
      { points: [v(790, 492), v(870, 350)], style: "steel" },
    ],
  },
  {
    number: 8,
    slug: "wells-street-bridge",
    name: "Wells Street Bridge",
    par: 3,
    signature: true,
    blurb: "A working bascule drawbridge that carries cars below and the L above the Chicago River.",
    tip: "The short line is the bridge, and only while the leaves are down. The banks stay dry if you would rather go the long way.",
    tee: v(500, 500),
    cup: v(730, 120),
    green: chamfered(80, 60, 840, 480, 40),
    zones: [{ shape: "rect", x: 210, y: 250, w: 580, h: 100, kind: "water" }],
    walls: [
      { points: [v(448, 244), v(448, 356)], style: "rail", thickness: 5 },
      { points: [v(552, 244), v(552, 356)], style: "rail", thickness: 5 },
    ],
    movers: [{ kind: "bascule", id: "wells", x1: 448, x2: 552, y1: 244, y2: 356, period: 7 }],
  },
  {
    number: 9,
    slug: "chinatown-gate",
    name: "Chinatown Gate",
    par: 3,
    signature: true,
    blurb: "The red-and-gold Wentworth Avenue gate welcomes visitors to Chicago's Chinatown.",
    tip: "Go through the gate, then use the corner bumper to turn the dogleg.",
    tee: v(150, 450),
    cup: v(840, 150),
    green: [v(80, 360), v(760, 360), v(760, 80), v(920, 80), v(920, 540), v(80, 540)],
    walls: [
      { points: [v(846, 540), v(920, 466)], style: "steel", restitution: 0.9 },
      { points: [v(870, 80), v(920, 130)], style: "steel", restitution: 0.9 },
    ],
    bumpers: [
      { id: "gate-west", x: 560, y: 410, r: 12, style: "pillar" },
      { id: "gate-east", x: 560, y: 490, r: 12, style: "pillar" },
    ],
  },
  {
    number: 10,
    slug: "wrigley-ivy",
    name: "Wrigley Field Ivy",
    par: 3,
    signature: true,
    blurb: "The Friendly Confines' brick-and-ivy outfield wall, 400 feet to dead center.",
    tip: "The ivy soaks up pace. Steer clear of the pitcher's mound.",
    tee: v(500, 528),
    cup: v(340, 152),
    green: [v(500, 562), v(170, 230), ...ivyArc.slice(1, -1), v(830, 230)],
    openEdges: ivyArc.slice(0, -1).map((_, i) => i + 1),
    greenWallStyle: "brick",
    walls: [{ points: ivyArc, style: "ivy", restitution: 0.32 }],
    zones: [{ shape: "circle", x: 500, y: 452, r: 50, kind: "mound", strength: 320 }],
  },
  {
    number: 11,
    slug: "sox-scoreboard",
    name: "White Sox Exploding Scoreboard",
    par: 3,
    signature: true,
    blurb: "A tribute to Bill Veeck's exploding scoreboard, pinwheels and all.",
    tip: "Every bumper hit sets off fireworks. Time the pinwheel.",
    tee: v(140, 315),
    cup: v(860, 315),
    green: chamfered(80, 110, 840, 410, 50),
    bumpers: [
      { id: "pop-1", x: 330, y: 200, r: 20, style: "pop", restitution: 1, kick: 420 },
      { id: "pop-2", x: 330, y: 430, r: 20, style: "pop", restitution: 1, kick: 420 },
      { id: "pop-3", x: 670, y: 200, r: 20, style: "pop", restitution: 1, kick: 420 },
      { id: "pop-4", x: 670, y: 430, r: 20, style: "pop", restitution: 1, kick: 420 },
      { id: "pop-5", x: 500, y: 162, r: 20, style: "pop", restitution: 1, kick: 420 },
      { id: "pop-6", x: 500, y: 468, r: 20, style: "pop", restitution: 1, kick: 420 },
    ],
    movers: [
      {
        kind: "rotor",
        id: "pinwheel",
        cx: 500,
        cy: 315,
        omega: 1.4,
        spokes: 4,
        inner: 0,
        outer: 96,
        thickness: 7,
        hubRadius: 16,
        style: "pinwheel",
      },
    ],
  },
  {
    number: 12,
    slug: "bulls-hoop",
    name: "Chicago Bulls Hoop",
    par: 3,
    signature: true,
    blurb: "Sink it through the hoop and the net pipe drops you right by the cup.",
    tip: "Soft and straight into the hoop for the shortcut. Too hard and it clangs off the glass.",
    tee: v(150, 300),
    cup: v(800, 300),
    green: chamfered(80, 100, 840, 400, 30),
    walls: [{ points: [v(600, 170), v(600, 430)], style: "baffle" }],
    solids: [{ id: "backboard", style: "backboard", restitution: 0.55, points: rect(462, 260, 10, 80) }],
    tunnels: [
      {
        id: "hoop",
        entry: v(440, 300),
        entryRadius: 15,
        maxSpeed: 520,
        exit: v(690, 300),
        exitDir: v(1, 0),
        exitSpeed: 170,
        path: spline([v(440, 300), v(520, 205), v(600, 182), v(660, 236), v(690, 300)], 10),
        duration: 0.8,
      },
    ],
  },
  {
    number: 13,
    slug: "merit-school-of-music",
    name: "Merit School of Music",
    par: 2,
    signature: true,
    blurb: "City Mini Golf's musical hole: every xylophone bar on the ramp plays a note.",
    tip: "The ramp arrows run back toward the tee. Give it enough to clear, but not so much you bounce off the back wall.",
    tee: v(140, 300),
    cup: v(812, 300),
    green: chamfered(80, 210, 840, 180, 22),
    zones: [{ shape: "rect", x: 330, y: 210, w: 300, h: 180, kind: "slope", accel: v(-330, 0), label: "RAMP" }],
    chimes: [{ x: 330, y: 210, w: 300, h: 180, bars: 8 }],
  },
  {
    number: 14,
    slug: "navy-pier",
    name: "Navy Pier Ferris Wheel",
    par: 3,
    blurb: "The Centennial Wheel turns 200 feet above Navy Pier and Lake Michigan.",
    tip: "The wheel turns with two open cars. Time your putt to slip through a gap to the cup.",
    tee: v(130, 300),
    cup: v(720, 300),
    green: chamfered(70, 180, 860, 240, 20),
    movers: [
      {
        kind: "ring",
        id: "centennial-wheel",
        cx: 720,
        cy: 300,
        radius: 92,
        gaps: 2,
        gapAngle: 0.8,
        omega: 0.9,
        thickness: 8,
      },
    ],
  },
  {
    number: 15,
    slug: "marina-city",
    name: "Marina City Corncobs",
    par: 3,
    blurb: "Bertrand Goldberg's twin corncob towers rise straight out of the Chicago River.",
    tip: "Snake an S: under the first cob, over the second.",
    tee: v(140, 150),
    cup: v(860, 450),
    green: chamfered(80, 80, 840, 440, 40),
    bumpers: [
      { id: "cob-west", x: 390, y: 190, r: 78, style: "corncob", restitution: 0.8 },
      { id: "cob-east", x: 610, y: 410, r: 78, style: "corncob", restitution: 0.8 },
    ],
    walls: [
      { points: [v(390, 80), v(390, 118)] },
      { points: [v(610, 520), v(610, 482)] },
    ],
  },
  {
    number: 16,
    slug: "lakefront-trail",
    name: "Lakefront Trail",
    par: 3,
    blurb: "Eighteen miles of path along the limestone revetments of Lake Michigan.",
    tip: "The wind arrows point toward the lake. Aim inland and let the ball drift.",
    tee: v(120, 440),
    cup: v(880, 336),
    green: lakefrontGreen,
    openEdges: lakefrontOpen,
    zones: [
      { shape: "rect", x: 70, y: 200, w: 860, h: 300, kind: "wind", accel: v(0, -110) },
      { shape: "poly", points: [v(0, 0), v(1000, 0), v(1000, shoreY(930)), ...shoreline, v(0, shoreY(70))], kind: "water" },
    ],
    bumpers: [
      { id: "elm-1", x: 300, y: 450, r: 20, style: "tree" },
      { id: "elm-2", x: 560, y: 420, r: 20, style: "tree" },
      { id: "elm-3", x: 720, y: 468, r: 18, style: "tree" },
    ],
  },
  {
    number: 17,
    slug: "loop-l-train",
    name: "The Loop L-Train",
    par: 3,
    blurb: "Elevated trains have rumbled around the Loop's tracks since 1897.",
    tip: "Cross the tracks between trains. Get clipped and you're knocked off the platform.",
    tee: v(140, 300),
    cup: v(850, 220),
    green: [
      v(80, 120),
      v(455, 120),
      v(545, 120),
      v(920, 120),
      v(920, 480),
      v(545, 480),
      v(455, 480),
      v(80, 480),
    ],
    openEdges: [1, 5],
    bumpers: [
      { id: "col-1", x: 452, y: 210, r: 9, style: "column" },
      { id: "col-2", x: 548, y: 210, r: 9, style: "column" },
      { id: "col-3", x: 452, y: 390, r: 9, style: "column" },
      { id: "col-4", x: 548, y: 390, r: 9, style: "column" },
    ],
    movers: [
      {
        kind: "train",
        id: "brown-line",
        x: 500,
        width: 54,
        carLength: 120,
        cars: 2,
        carGap: 12,
        speed: 170,
        yFrom: -240,
        yTo: 900,
      },
    ],
  },
  {
    number: 18,
    slug: "chicago-hot-dog",
    name: "Portillo's Chicago Hot Dog",
    par: 3,
    signature: true,
    blurb:
      "City Mini Golf's finale is a six-foot Chicago-style dog. Mustard, relish, onions, tomato, pickle, sport peppers, celery salt. No ketchup.",
    tip: "Split the mustard bottles, climb the ramp, and follow the arrows down the mustard trail.",
    tee: v(200, 465),
    cup: v(172, 250),
    green: [v(70, 70), v(930, 70), v(930, 470), v(850, 550), v(70, 550)],
    walls: [
      { points: [v(70, 380), v(700, 380)], style: "baffle" },
      { points: [v(520, 70), v(520, 280)], style: "baffle" },
    ],
    bumpers: [
      { id: "mustard-north", x: 420, y: 418, r: 22, style: "mustard", restitution: 0.85 },
      { id: "mustard-south", x: 420, y: 512, r: 22, style: "mustard", restitution: 0.85 },
      { id: "tomato-1", x: 640, y: 170, r: 16, style: "tomato", restitution: 0.7 },
      { id: "tomato-2", x: 245, y: 130, r: 16, style: "tomato", restitution: 0.7 },
    ],
    solids: [{ id: "pickle", style: "steel", restitution: 0.7, points: ellipse(425, 300, 42, 13, 20) }],
    zones: [
      { shape: "rect", x: 700, y: 250, w: 230, h: 130, kind: "slope", accel: v(0, 200), label: "RAMP" },
      { shape: "rect", x: 70, y: 70, w: 630, h: 310, kind: "slope", accel: v(-120, 0), label: "BREAK" },
    ],
  },
];

export const coursePar = course.reduce((sum, hole) => sum + hole.par, 0);
export const frontPar = course.slice(0, 9).reduce((sum, hole) => sum + hole.par, 0);
export const backPar = course.slice(9).reduce((sum, hole) => sum + hole.par, 0);
