import type { Vec } from './geometry';
import { add, dot, isConvex, scale, sub, unit as unitVec } from './geometry';
import { frameToWorld, interiorAngle, wallFrames } from './room';
import type { CornerUnit, Layer, Span, Unit } from './types';

/** Units whose bottom is at or above this height belong to the wall-unit layer. */
export const WALL_LAYER_MIN_ELEVATION = 1000;

export function layerOf(u: Unit): Layer {
  return u.elevation >= WALL_LAYER_MIN_ELEVATION ? 'wall' : 'floor';
}

/** [bottom, top] above the floor. */
export function unitZ(u: Unit): [number, number] {
  return [u.elevation, u.elevation + u.height];
}

/** World-space footprint polygon (convex). */
export function unitFootprint(room: Vec[], u: Unit): Vec[] {
  const frames = wallFrames(room);
  if (u.shape === 'straight') {
    const f = frames[u.wall];
    if (!f) throw new Error(`Unit ${u.id}: no wall ${u.wall}`);
    const x0 = u.along;
    const x1 = u.along + u.width;
    return [
      frameToWorld(f, x0, 0),
      frameToWorld(f, x1, 0),
      frameToWorld(f, x1, u.depth),
      frameToWorld(f, x0, u.depth),
    ];
  }
  if (u.shape === 'free') return freeFootprint(u);
  if (u.cornerKind === 'lFold') return lCornerFootprint(room, u);
  const f = frames[u.vertex];
  if (!f) throw new Error(`Unit ${u.id}: no corner ${u.vertex}`);
  const n = frames.length;
  const prev = frames[(u.vertex - 1 + n) % n]!;
  // Corner frame: x along wall `vertex`, y its inward normal. The previous wall arrives at the vertex from
  // direction `back`; its inward normal is `nPrev`. For a 90-degree corner back = (0,1) and nPrev = (1,0),
  // which is the classic pentagon; for any other angle the same five points still join both runs' fronts.
  const backWorld = unitVec(sub(prev.a, f.a));
  const toLocal = (w: Vec): Vec => ({ x: dot(w, f.u), y: dot(w, f.n) });
  const back = toLocal(backWorld);
  const nPrev = toLocal(prev.n);
  const p5 = scale(back, u.legB);
  const chamfer = add(scale(back, u.legB), scale(nPrev, u.depthB));
  return [
    frameToWorld(f, 0, 0),
    frameToWorld(f, u.legA, 0),
    frameToWorld(f, u.legA, u.depthA),
    frameToWorld(f, chamfer.x, chamfer.y),
    frameToWorld(f, p5.x, p5.y),
  ];
}

/**
 * The L corner body in the corner frame (x along wall `vertex`, y its inward normal, which is the previous
 * wall's direction at a square corner): leg A is x in [0,legA], y in [0,depthA]; leg B is x in [0,depthB],
 * y in [depthA,legB]. Concave at (depthB, depthA), so collision uses `unitFootprintParts`.
 */
export function lCornerFootprint(room: Vec[], u: CornerUnit): Vec[] {
  const f = wallFrames(room)[u.vertex];
  if (!f) throw new Error(`Unit ${u.id}: no corner ${u.vertex}`);
  const p = (x: number, y: number) => frameToWorld(f, x, y);
  return [p(0, 0), p(u.legA, 0), p(u.legA, u.depthA), p(u.depthB, u.depthA), p(u.depthB, u.legB), p(0, u.legB)];
}

/** Convex parts for collision: one for every unit, two for the L corner. */
export function unitFootprintParts(room: Vec[], u: Unit): Vec[][] {
  if (u.shape !== 'corner' || u.cornerKind !== 'lFold') return [unitFootprint(room, u)];
  const f = wallFrames(room)[u.vertex];
  if (!f) throw new Error(`Unit ${u.id}: no corner ${u.vertex}`);
  const p = (x: number, y: number) => frameToWorld(f, x, y);
  const legA = [p(0, 0), p(u.legA, 0), p(u.legA, u.depthA), p(0, u.depthA)];
  const legB = [p(0, u.depthA), p(u.depthB, u.depthA), p(u.depthB, u.legB), p(0, u.legB)];
  return [legA, legB];
}

/** Rotated rectangle centred on `pos`: width along local x, depth along local y. */
export function freeFootprint(u: { pos: Vec; rot: number; width: number; depth: number }): Vec[] {
  const r = (u.rot * Math.PI) / 180;
  const ex = { x: Math.cos(r), y: Math.sin(r) };
  const ey = { x: -Math.sin(r), y: Math.cos(r) };
  const at = (sx: number, sy: number): Vec => ({
    x: u.pos.x + (ex.x * sx * u.width) / 2 + (ey.x * sy * u.depth) / 2,
    y: u.pos.y + (ex.y * sx * u.width) / 2 + (ey.y * sy * u.depth) / 2,
  });
  return [at(-1, -1), at(1, -1), at(1, 1), at(-1, 1)];
}

/** How much of each wall's length this unit consumes, as intervals in wall coordinates. */
export function unitSpans(room: Vec[], u: Unit): Span[] {
  if (u.shape === 'straight') return [{ wall: u.wall, from: u.along, to: u.along + u.width }];
  if (u.shape === 'free') return [];
  const frames = wallFrames(room);
  const n = frames.length;
  const prev = frames[(u.vertex - 1 + n) % n];
  if (!prev) throw new Error(`Unit ${u.id}: no corner ${u.vertex}`);
  return [
    { wall: u.vertex, from: 0, to: u.legA },
    { wall: prev.index, from: prev.length - u.legB, to: prev.length },
  ];
}

/** Returns a problem description (or null) for corner-unit parameters / host corner. */
export function cornerProblem(room: Vec[], u: Unit): string | null {
  if (u.shape !== 'corner') return null;
  if (!(u.legA > 0 && u.legB > 0 && u.depthA > 0 && u.depthB > 0)) return 'legs and depths must be positive';
  if (u.depthA > u.legB + 1e-6 || u.depthB > u.legA + 1e-6) return 'depth larger than the opposite leg';
  const angle = interiorAngle(room, u.vertex);
  if (u.cornerKind === 'lFold' && Math.abs(angle - 90) > 0.01) {
    return `host corner is ${angle.toFixed(1)} degrees; the L corner needs a square corner`;
  }
  if (angle < 45 || angle > 179.9) return `host corner is ${angle.toFixed(1)} degrees; a corner unit needs 45 to 180`;
  if (u.cornerKind !== 'lFold' && !isConvex(unitFootprint(room, u))) return `the corner unit would fold over itself at ${angle.toFixed(1)} degrees`;
  return null;
}

/** True when the chamfer is exactly 45 degrees (the classic 135-degree corner unit). */
export function isSymmetric135(u: Unit): boolean {
  return u.shape === 'corner' && Math.abs(u.legA - u.depthB - (u.legB - u.depthA)) < 1e-6;
}
