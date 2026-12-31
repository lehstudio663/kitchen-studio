import { wallFrames } from '../core/room';
import type { Project } from '../core/types';
import type { Vec } from '../core/geometry';

/**
 * The wall a finger landed on.
 *
 * A plan is read by walls: «الحيطة دي ٣٠٠٠» is the first question, and the app had no way to ask it — tapping empty floor
 * cleared the selection and tapping a unit selected the unit, so a wall could not be chosen at all. This is the picking
 * rule on its own, so the answer can be checked without a screen: the nearest wall's line, and only within reach of it.
 */
export interface WallHit { wall: number; distance: number }

/** Distance from a point to a wall's inner face, in millimetres. */
export function distanceToWall(p: Project, wall: number, at: Vec): number {
  const f = wallFrames(p.room)[wall];
  if (!f) return Number.POSITIVE_INFINITY;
  const dx = at.x - f.a.x;
  const dy = at.y - f.a.y;
  const along = dx * f.u.x + dy * f.u.y;
  const out = dx * f.n.x + dy * f.n.y; // positive is into the room, so the wall's face is at 0
  // beyond either end of the wall, the distance is to its corner
  if (along < 0) return Math.hypot(along, out);
  if (along > f.length) return Math.hypot(along - f.length, out);
  return Math.abs(out);
}

/**
 * The wall under `at`, or null when the tap is too far from any of them.
 *
 * `reachMm` is a thumb, not a measurement: 300 mm is about a finger's width on a phone at the plan's default scale, and
 * a tap in the middle of the floor belongs to the floor.
 */
export function nearestWall(p: Project, at: Vec, reachMm = 300): WallHit | null {
  let best: WallHit | null = null;
  for (let i = 0; i < p.room.length; i += 1) {
    const d = distanceToWall(p, i, at);
    if (!best || d < best.distance) best = { wall: i, distance: d };
  }
  if (!best || best.distance > reachMm) return null;
  return best;
}
