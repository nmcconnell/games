import { basculeOpen, ringArcs, trainCars } from "./physics";
import type { Hole } from "./types";

function angleGap(a: number, b: number) {
  let d = Math.abs(a - b) % (Math.PI * 2);
  if (d > Math.PI) d = Math.PI * 2 - d;
  return d;
}

/** Whether a spinning ring's rim blocks the line from the tee side into the cup. */
function ringBlocksApproach(hole: Hole, t: number) {
  const ring = hole.movers?.find((m) => m.kind === "ring");
  if (!ring || ring.kind !== "ring") return false;
  const approach = Math.atan2(hole.tee.y - ring.cy, hole.tee.x - ring.cx);
  return ringArcs(ring, t).some((arc) => {
    const start = arc.from;
    const end = arc.to;
    const span = end - start;
    let rel = (approach - start) % (Math.PI * 2);
    if (rel < 0) rel += Math.PI * 2;
    return rel <= span;
  });
}

function spokeBlocksLane(hole: Hole, t: number) {
  const rotor = hole.movers?.find((m) => m.kind === "rotor");
  if (!rotor || rotor.kind !== "rotor") return false;
  const lane = Math.atan2(hole.cup.y - rotor.cy, hole.cup.x - rotor.cx);
  const base = t * rotor.omega;
  for (let i = 0; i < rotor.spokes; i++) {
    const a = base + (i / rotor.spokes) * Math.PI * 2;
    if (angleGap(a, lane) < 0.28 || angleGap(a, lane + Math.PI) < 0.28) return true;
  }
  return false;
}

function trainOnCrossing(hole: Hole, t: number) {
  const train = hole.movers?.find((m) => m.kind === "train");
  if (!train || train.kind !== "train") return false;
  return trainCars(train, t).some((car) => car.y2 > 120 && car.y1 < 480);
}

/** Short timing read for holes whose obstacles move. */
export function timingCue(hole: Hole, t: number): string | null {
  const bridge = hole.movers?.find((m) => m.kind === "bascule");
  if (bridge && bridge.kind === "bascule") {
    const open = basculeOpen(bridge, t);
    if (open === 0) return "Bridge down — cross now";
    if (open >= 1) return "Bridge up — wait, or take a bank";
    return "Bridge moving — wait";
  }
  if (hole.movers?.some((m) => m.kind === "rotor")) {
    return spokeBlocksLane(hole, t) ? "Pinwheel across the lane — wait" : "Lane open — putt now";
  }
  if (hole.movers?.some((m) => m.kind === "ring")) {
    return ringBlocksApproach(hole, t) ? "Wheel closed — wait for a gap" : "Gap open — putt through";
  }
  if (hole.movers?.some((m) => m.kind === "train")) {
    return trainOnCrossing(hole, t) ? "Train on the tracks — wait" : "Tracks clear — cross now";
  }
  return null;
}
