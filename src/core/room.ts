import { add, bbox, cross, dot, length, scale, signedArea, sub, unit, type Vec } from './geometry';

/** Local frame of one wall: x along the wall, y = inward normal (into the room). */
export interface WallFrame {
  index: number;
  a: Vec;
  b: Vec;
  length: number;
  u: Vec;
  n: Vec;
}

export function frameToWorld(f: WallFrame, x: number, y: number): Vec {
  return add(f.a, add(scale(f.u, x), scale(f.n, y)));
}

/** Make the polygon clockwise-on-screen (interior on the right of travel) and drop duplicate points. */
export function normalizeRoom(poly: Vec[]): Vec[] {
  const pts = poly.filter((p, i) => {
    const q = poly[(i + 1) % poly.length]!;
    return length(sub(p, q)) > 1e-6;
  });
  if (pts.length < 3) throw new Error('A room needs at least 3 distinct corners');
  return signedArea(pts) < 0 ? [...pts].reverse() : pts;
}

export function wallFrames(room: Vec[]): WallFrame[] {
  return room.map((a, index) => {
    const b = room[(index + 1) % room.length]!;
    const d = sub(b, a);
    const len = length(d);
    const u = unit(d);
    // "+ 0" turns -0 into 0 so exact comparisons and JSON output stay clean
    return { index, a, b, length: len, u, n: { x: -u.y + 0, y: u.x + 0 } };
  });
}

export function rectRoom(width: number, depth: number): Vec[] {
  return [
    { x: 0, y: 0 },
    { x: width, y: 0 },
    { x: width, y: depth },
    { x: 0, y: depth },
  ];
}

/**
 * A room with one wall that is not square to the others.
 *
 * Real rooms are not always rectangles: a chimney breast, a splayed corner, a room that meets the stair. The corner at
 * (width, depth) is cut off with a straight wall between (width - cutW, depth) and (width, depth - cutD), so the wall
 * that replaces it runs at an angle and every length on it is its true length, not the bounding box's.
 */
export function slantedRoom(width: number, depth: number, cutW: number, cutD: number): Vec[] {
  const cw = Math.max(1, Math.min(cutW, width - 100));
  const cd = Math.max(1, Math.min(cutD, depth - 100));
  return [
    { x: 0, y: 0 },
    { x: width, y: 0 },
    { x: width, y: depth - cd },
    { x: width - cw, y: depth },
    { x: 0, y: depth },
  ];
}

/** L-shaped room: bounding box width x depth with the bottom-right cutW x cutD removed. */
export function lRoom(width: number, depth: number, cutW: number, cutD: number): Vec[] {
  return [
    { x: 0, y: 0 },
    { x: width, y: 0 },
    { x: width, y: depth - cutD },
    { x: width - cutW, y: depth - cutD },
    { x: width - cutW, y: depth },
    { x: 0, y: depth },
  ];
}

/** U-shaped room: a notch notchW wide and notchD deep removed from the middle of the bottom edge. */
export function uRoom(width: number, depth: number, notchW: number, notchD: number): Vec[] {
  const a = (width - notchW) / 2;
  return [
    { x: 0, y: 0 },
    { x: width, y: 0 },
    { x: width, y: depth },
    { x: width - a, y: depth },
    { x: width - a, y: depth - notchD },
    { x: a, y: depth - notchD },
    { x: a, y: depth },
    { x: 0, y: depth },
  ];
}

export function boundingSize(room: Vec[]): { width: number; length: number } {
  const b = bbox(room);
  return { width: b.maxX - b.minX, length: b.maxY - b.minY };
}

/** Interior angle in degrees at vertex k (90 for a normal rectangular corner, > 180 for reflex). */
export function interiorAngle(room: Vec[], k: number): number {
  const n = room.length;
  const prev = room[(k - 1 + n) % n]!;
  const cur = room[k]!;
  const next = room[(k + 1) % n]!;
  const uIn = unit(sub(cur, prev));
  const uOut = unit(sub(next, cur));
  const turn = (Math.atan2(cross(uIn, uOut), dot(uIn, uOut)) * 180) / Math.PI;
  return 180 - turn;
}

/**
 * Change the length of wall `i` by sliding the next wall along wall i's direction.
 * Works for rectilinear rooms (adjacent walls perpendicular). All angles are preserved.
 */
export function setWallLength(room: Vec[], i: number, newLength: number): Vec[] {
  if (!(newLength > 0)) throw new Error('طول الحيطة لازم يبقى أكبر من صفر.');
  const n = room.length;
  const frames = wallFrames(room);
  const w = frames[i];
  const next = frames[(i + 1) % n];
  if (!w || !next) throw new Error(`مفيش حيطة رقم ${i + 1}.`);
  if (Math.abs(dot(w.u, next.u)) > 1e-6) {
    // A slanted wall is not a length to type: changing it moves the corner and every wall after it. Say so in his own
    // words and leave the room exactly as it was, instead of throwing an English sentence at a workshop screen.
    throw new Error('الحيطة دي مايلة، ومش بتنفع تغيّر طولها من هنا — الحيطة المايلة بتتغيّر من رأس الركنة اللي بعدها. المقاس زي ما هو.');
  }
  const shift = scale(w.u, newLength - w.length);
  const out = room.map((p) => ({ ...p }));
  out[(i + 1) % n] = add(out[(i + 1) % n]!, shift);
  out[(i + 2) % n] = add(out[(i + 2) % n]!, shift);
  return out;
}
