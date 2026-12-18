import type { Vec } from './geometry';
import { frameToWorld, interiorAngle, wallFrames } from './room';
import type { Layer, Span, Unit } from './types';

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
  const f = frames[u.vertex];
  if (!f) throw new Error(`Unit ${u.id}: no corner ${u.vertex}`);
  return [
    frameToWorld(f, 0, 0),
    frameToWorld(f, u.legA, 0),
    frameToWorld(f, u.legA, u.depthA),
    frameToWorld(f, u.depthB, u.legB),
    frameToWorld(f, 0, u.legB),
  ];
}

/** How much of each wall's length this unit consumes, as intervals in wall coordinates. */
export function unitSpans(room: Vec[], u: Unit): Span[] {
  if (u.shape === 'straight') return [{ wall: u.wall, from: u.along, to: u.along + u.width }];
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
  if (Math.abs(angle - 90) > 0.01) return `host corner is ${angle.toFixed(1)} degrees, not 90`;
  return null;
}

/** True when the chamfer is exactly 45 degrees (the classic 135-degree corner unit). */
export function isSymmetric135(u: Unit): boolean {
  return u.shape === 'corner' && Math.abs(u.legA - u.depthB - (u.legB - u.depthA)) < 1e-6;
}
