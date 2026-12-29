/**
 * Pure 2D geometry. No DOM, no Three.js. All lengths are millimetres.
 * Coordinate system: x to the right, y DOWN (screen/SVG convention).
 */

export interface Vec {
  x: number;
  y: number;
}

export const v = (x: number, y: number): Vec => ({ x, y });
export const add = (a: Vec, b: Vec): Vec => ({ x: a.x + b.x, y: a.y + b.y });
export const sub = (a: Vec, b: Vec): Vec => ({ x: a.x - b.x, y: a.y - b.y });
export const scale = (a: Vec, k: number): Vec => ({ x: a.x * k, y: a.y * k });
export const dot = (a: Vec, b: Vec): number => a.x * b.x + a.y * b.y;
export const cross = (a: Vec, b: Vec): number => a.x * b.y - a.y * b.x;
export const length = (a: Vec): number => Math.hypot(a.x, a.y);

/**
 * A unit vector. A zero-length vector answers (0, 0) instead of throwing.
 *
 * It used to throw, and a file with a corner whose leg was exactly as long as its depth took the whole app down with
 * it: React caught nothing, the root emptied, and the owner got a white screen with no message on it. A degenerate
 * corner must draw as something wrong that can be seen and reported, never as nothing at all.
 */
export function unit(a: Vec): Vec {
  const l = length(a);
  if (l < 1e-12) return { x: 0, y: 0 };
  return { x: a.x / l, y: a.y / l };
}

export function round(n: number, decimals = 2): number {
  const f = 10 ** decimals;
  return Math.round(n * f) / f;
}

/**
 * Shoelace area. POSITIVE for polygons that run clockwise on screen (y down),
 * which is the orientation this app uses for rooms (interior on the right of travel).
 */
export function signedArea(poly: Vec[]): number {
  let s = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!;
    const b = poly[(i + 1) % poly.length]!;
    s += a.x * b.y - b.x * a.y;
  }
  return s / 2;
}

export function centroid(poly: Vec[]): Vec {
  let x = 0;
  let y = 0;
  for (const p of poly) {
    x += p.x;
    y += p.y;
  }
  return { x: x / poly.length, y: y / poly.length };
}

export function bbox(poly: Vec[]): { minX: number; minY: number; maxX: number; maxY: number } {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of poly) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }
  return { minX, minY, maxX, maxY };
}

export function isConvex(poly: Vec[]): boolean {
  let sign = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!;
    const b = poly[(i + 1) % poly.length]!;
    const c = poly[(i + 2) % poly.length]!;
    const z = cross(sub(b, a), sub(c, b));
    if (Math.abs(z) < 1e-9) continue;
    const s = Math.sign(z);
    if (sign === 0) sign = s;
    else if (s !== sign) return false;
  }
  return true;
}

export function distToSegment(p: Vec, a: Vec, b: Vec): number {
  const ab = sub(b, a);
  const l2 = dot(ab, ab);
  if (l2 < 1e-18) return length(sub(p, a));
  const t = Math.max(0, Math.min(1, dot(sub(p, a), ab) / l2));
  return length(sub(p, add(a, scale(ab, t))));
}

export function pointInPolygon(p: Vec, poly: Vec[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]!;
    const b = poly[j]!;
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) {
      inside = !inside;
    }
  }
  return inside;
}

/** 0 when the point is inside or on the boundary, otherwise the distance to the polygon. */
export function distanceOutside(p: Vec, poly: Vec[]): number {
  if (pointInPolygon(p, poly)) return 0;
  let best = Infinity;
  for (let i = 0; i < poly.length; i++) {
    best = Math.min(best, distToSegment(p, poly[i]!, poly[(i + 1) % poly.length]!));
  }
  return best;
}

/**
 * How far a polygon sticks out of a convex-ish room, measured perpendicular to the room's own edges.
 * Returns the worst overhang and which edge it is beyond, so an island out on two axes is not reported
 * as one diagonal number.
 */
/** Inside the polygon, or on its boundary (a unit sits exactly on the wall line all the time). */
export function insideOrOn(p: Vec, poly: Vec[], tol = 1e-6): boolean {
  if (pointInPolygon(p, poly)) return true;
  for (let i = 0; i < poly.length; i++) {
    if (distToSegment(p, poly[i]!, poly[(i + 1) % poly.length]!) <= tol) return true;
  }
  return false;
}

export function overhangsOutside(poly: Vec[], room: Vec[]): Array<{ by: number; wall: number }> {
  // The inward normal below is only inward for one winding, so the room is normalised first: a room drawn
  // the other way round (or a wall that runs toward -x) would otherwise report inside points as outside.
  const loop = signedArea(room) < 0 ? [...room].reverse() : room;
  const per: Array<{ by: number; wall: number }> = [];
  for (const p of poly) {
    // A vertex inside the room is not past anything, whatever the extended edge lines say. This is what
    // keeps an L room's notch edges from flagging units that are plainly inside the room.
    if (insideOrOn(p, loop)) continue;
    let best: { by: number; wall: number } | null = null;
    // A vertex can be outside the room yet beyond the end of every wall's strip (a corner of a notch, for
    // one). It is still outside, so the wall it is most clearly past is kept as a fallback: no vertex of an
    // out-of-room shape is ever silently dropped.
    let fallback: { by: number; wall: number } | null = null;
    for (let i = 0; i < loop.length; i++) {
      const a = loop[i]!;
      const b = loop[(i + 1) % loop.length]!;
      const d = sub(b, a);
      const len = length(d);
      if (len < 1e-9) continue;
      const u = scale(d, 1 / len);
      const n = { x: -u.y, y: u.x }; // inward for a clockwise loop
      const rel = sub(p, a);
      const t = dot(rel, u);
      const out = -dot(rel, n);
      if (out > 0 && (!fallback || out > fallback.by)) fallback = { by: out, wall: i };
      if (t < -1e-6 || t > len + 1e-6) continue;
      if (out > 0 && (!best || out < best.by)) best = { by: out, wall: i };
    }
    const hit = best ?? fallback;
    if (hit && hit.by > 0) per.push(hit);
  }
  // one line per wall, with the worst vertex on it
  const byWall = new Map<number, number>();
  for (const x of per) byWall.set(x.wall, Math.max(byWall.get(x.wall) ?? 0, x.by));
  return [...byWall.entries()].map(([wall, by]) => ({ wall, by })).sort((a, b) => b.by - a.by);
}

export function intersectLines(p1: Vec, d1: Vec, p2: Vec, d2: Vec): Vec | null {
  const den = cross(d1, d2);
  if (Math.abs(den) < 1e-12) return null;
  const t = cross(sub(p2, p1), d2) / den;
  return add(p1, scale(d1, t));
}

/**
 * Offset every edge by `d` and re-intersect neighbours (miter joins).
 * Positive `d` moves INWARD for a polygon with positive signedArea; negative moves outward.
 */
export function offsetPolygon(poly: Vec[], d: number): Vec[] {
  const n = poly.length;
  const dirs: Vec[] = [];
  const bases: Vec[] = [];
  for (let i = 0; i < n; i++) {
    const u = unit(sub(poly[(i + 1) % n]!, poly[i]!));
    dirs.push(u);
    bases.push(add(poly[i]!, scale({ x: -u.y, y: u.x }, d)));
  }
  const out: Vec[] = [];
  for (let i = 0; i < n; i++) {
    const prev = (i - 1 + n) % n;
    const hit = intersectLines(bases[prev]!, dirs[prev]!, bases[i]!, dirs[i]!);
    out.push(hit ?? bases[i]!);
  }
  return out;
}

function project(poly: Vec[], axis: Vec): [number, number] {
  let min = Infinity;
  let max = -Infinity;
  for (const p of poly) {
    const d = dot(p, axis);
    if (d < min) min = d;
    if (d > max) max = d;
  }
  return [min, max];
}

/**
 * Separating-axis test for two CONVEX polygons.
 * Returns the minimum penetration depth in mm, or 0 when they are disjoint or merely touching.
 */
export function convexPenetration(a: Vec[], b: Vec[]): number {
  let min = Infinity;
  for (const poly of [a, b]) {
    for (let i = 0; i < poly.length; i++) {
      const e = sub(poly[(i + 1) % poly.length]!, poly[i]!);
      if (length(e) < 1e-9) continue;
      const axis = unit({ x: -e.y, y: e.x });
      const [a0, a1] = project(a, axis);
      const [b0, b1] = project(b, axis);
      const overlap = Math.min(a1, b1) - Math.max(a0, b0);
      if (overlap <= 1e-9) return 0;
      if (overlap < min) min = overlap;
    }
  }
  return min === Infinity ? 0 : min;
}

/**
 * Sutherland–Hodgman clip of a convex polygon to an axis-aligned box. Used to find how much of a wall's strip
 * a neighbouring unit takes up: the clipped polygon's x-extent is the span it blocks on that wall.
 */
export function clipPolygonToBox(poly: Vec[], minX: number, maxX: number, minY: number, maxY: number): Vec[] {
  const cutX = (a: Vec, b: Vec, x: number): Vec => ({ x, y: a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x) });
  const cutY = (a: Vec, b: Vec, y: number): Vec => ({ x: a.x + ((b.x - a.x) * (y - a.y)) / (b.y - a.y), y });
  const pass = (pts: Vec[], inside: (p: Vec) => boolean, cut: (a: Vec, b: Vec) => Vec): Vec[] => {
    const out: Vec[] = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i]!;
      const b = pts[(i + 1) % pts.length]!;
      const ai = inside(a);
      const bi = inside(b);
      if (ai) out.push(a);
      if (ai !== bi) out.push(cut(a, b));
    }
    return out;
  };
  let pts = pass(poly, (p) => p.x >= minX, (a, b) => cutX(a, b, minX));
  if (pts.length < 3) return [];
  pts = pass(pts, (p) => p.x <= maxX, (a, b) => cutX(a, b, maxX));
  if (pts.length < 3) return [];
  pts = pass(pts, (p) => p.y >= minY, (a, b) => cutY(a, b, minY));
  if (pts.length < 3) return [];
  pts = pass(pts, (p) => p.y <= maxY, (a, b) => cutY(a, b, maxY));
  return pts.length < 3 ? [] : pts;
}
