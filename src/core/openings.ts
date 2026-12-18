import type { Vec } from './geometry';
import { frameToWorld, wallFrames } from './room';
import type { Opening } from './types';

/** Rectangle of the opening in the room, `depth` mm into the room (world coordinates). */
export function openingRect(room: Vec[], o: Opening, depth: number): Vec[] {
  const f = wallFrames(room)[o.wall];
  if (!f) throw new Error(`Opening ${o.id}: no wall ${o.wall}`);
  return [
    frameToWorld(f, o.along, 0),
    frameToWorld(f, o.along + o.width, 0),
    frameToWorld(f, o.along + o.width, depth),
    frameToWorld(f, o.along, depth),
  ];
}

/** Hinge point of a door (world). */
export function hingePoint(room: Vec[], o: Opening): Vec {
  const f = wallFrames(room)[o.wall];
  if (!f) throw new Error(`Opening ${o.id}: no wall ${o.wall}`);
  return frameToWorld(f, o.hinge === 'end' ? o.along + o.width : o.along, 0);
}

/**
 * Quarter-disc swept by a door leaf opening 90 degrees INTO the room (convex polygon, world coordinates),
 * or null for windows and doors that swing outward.
 */
export function doorSwingPolygon(room: Vec[], o: Opening, steps = 16): Vec[] | null {
  if (o.kind !== 'door' || o.swing === 'out') return null;
  const f = wallFrames(room)[o.wall];
  if (!f) throw new Error(`Opening ${o.id}: no wall ${o.wall}`);
  const r = o.width;
  const hingeEnd = o.hinge === 'end';
  const cx = hingeEnd ? o.along + o.width : o.along;
  const pts: Vec[] = [frameToWorld(f, cx, 0)];
  for (let k = 0; k <= steps; k++) {
    const t = ((Math.PI / 2) * k) / steps;
    const dx = Math.cos(t) * r;
    pts.push(frameToWorld(f, hingeEnd ? cx - dx : cx + dx, Math.sin(t) * r));
  }
  return pts;
}

/**
 * The two numbers the user types: how far the opening starts above the floor, and how tall it is.
 * The model keeps the top (head), so these two convert in one place and cannot drift apart.
 */
export function openingHeight(o: Opening): number {
  return o.head - o.sill;
}

/** Set the opening's own height, keeping its bottom where it is. */
export function withOpeningHeight(o: Opening, height: number): Opening {
  return { ...o, head: o.sill + height };
}
