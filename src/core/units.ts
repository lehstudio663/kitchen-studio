import type { Vec } from './geometry';
import { add, clipPolygonToBox, dot, isConvex, scale, sub, unit as unitVec } from './geometry';
import { frameToWorld, interiorAngle, wallFrames } from './room';
import type { CornerUnit, Layer, Project, Span, Unit } from './types';

/**
 * How deep a layer's units stand from the wall face: the deepest unit each layer holds, so the strip test
 * covers a tall unit as well as a base one. Kept here with the geometry so the fill and the placement agree.
 */
export const LAYER_STRIP = { floor: 600, wall: 380 } as const;

/** The strip depth for a layer. */
export function stripFor(layer: Layer): number {
  return LAYER_STRIP[layer];
}

/** Units whose bottom is at or above this height belong to the wall-unit layer. */
export const WALL_LAYER_MIN_ELEVATION = 1000;

export function layerOf(u: Unit): Layer {
  return u.elevation >= WALL_LAYER_MIN_ELEVATION ? 'wall' : 'floor';
}

/**
 * How deep a unit stands from the wall it is on, whatever shape it is.
 *
 * `Unit` is a union and only a straight or a free unit carries a plain `depth`: a corner carries `depthA` and `depthB`,
 * one per leg. Reading `u.depth` compiles on a straight unit and throws a type error on the union — and a plan that
 * only ever ran on a corner-less fixture passes its tests while breaking on the first kitchen that has one. This is the
 * one place that answers «how deep is this unit», so a badge, a leader or a strip test cannot each answer it differently.
 */
export function depthOf(u: Unit): number {
  if (u.shape === 'corner') return Math.max(u.depthA, u.depthB);
  return u.depth;
}

/** [bottom, top] above the floor. */
export function unitZ(u: Unit): [number, number] {
  return [u.elevation, u.elevation + u.height];
}

/** World-space footprint polygon (convex). */
export function unitFootprint(room: Vec[], u: Unit, grow: { front?: number; sides?: number } = {}): Vec[] {
  const frames = wallFrames(room);
  if (u.shape === 'straight') {
    const f = frames[u.wall];
    if (!f) throw new Error(`Unit ${u.id}: no wall ${u.wall}`);
    // `grow` pushes the outline out for the worktop overhang: the front face out by `front`, the ends out by
    // `sides`. With no grow (the default) the numbers are exactly the unit's own.
    const sides = grow.sides ?? 0;
    const front = grow.front ?? 0;
    const x0 = u.along - sides;
    const x1 = u.along + u.width + sides;
    const depth = u.depth + front;
    const r0 = radiusOf(u, 'start');
    const r1 = radiusOf(u, 'end');
    // A convex quarter arc pushed out by `front` is the same arc round the same centre with a longer radius.
    const R0 = r0 > 0 ? Math.min(r0 + front, u.width / 2) : 0;
    const R1 = r1 > 0 ? Math.min(r1 + front, u.width / 2) : 0;
    if (R0 <= 0 && R1 <= 0) {
      // Square: exactly the four points every existing project, drawing and export already has.
      return [
        frameToWorld(f, x0, 0),
        frameToWorld(f, x1, 0),
        frameToWorld(f, x1, depth),
        frameToWorld(f, x0, depth),
      ];
    }
    // Rounded end: the corner is cut by a quarter arc, approximated by short segments so every consumer that
    // already handles polygons (the plan, the 3D, the GLB, the checks) reads it without a special case.
    const steps = 8;
    const pts: Vec[] = [];
    // Walk the outline once, in order: the wall face, up the end, round its arc if it has one, across the front,
    // round the start's arc if it has one, and back to the wall face.
    pts.push(frameToWorld(f, x0, 0), frameToWorld(f, x1, 0));
    if (R1 > 0) {
      const cx = u.along + u.width - r1, cy = depth - R1;
      pts.push(frameToWorld(f, x1, cy));
      for (let i = 1; i <= steps; i++) {
        const a = (Math.PI / 2) * (i / steps);
        pts.push(frameToWorld(f, cx + Math.cos(a) * R1, cy + Math.sin(a) * R1));
      }
    } else {
      pts.push(frameToWorld(f, x1, depth));
    }
    if (R0 > 0) {
      const cx = u.along + r0, cy = depth - R0;
      pts.push(frameToWorld(f, cx, depth));
      for (let i = 1; i <= steps; i++) {
        const a = Math.PI / 2 + (Math.PI / 2) * (i / steps);
        pts.push(frameToWorld(f, cx + Math.cos(a) * R0, cy + Math.sin(a) * R0));
      }
    } else {
      pts.push(frameToWorld(f, x0, depth));
    }
    return pts;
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

/** The radius of one end of a straight unit, clamped to half its width. Square is 0. */
export function radiusOf(u: Unit, end: 'start' | 'end'): number {
  if (u.shape !== 'straight' || !u.endRadius) return 0;
  const r = u.endRadius[end] ?? 0;
  return Math.max(0, Math.min(u.width / 2, r));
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

/**
 * The intervals of `wall` that these units already stand in, measured on their footprints inside the strip the
 * wall's own units would occupy (0..strip from the wall face, between the two z heights). A unit on a
 * neighbouring wall that reaches round the corner takes that piece of this wall too: the two would otherwise
 * stand in the same square, which is a real overlap.
 */
export function wallStripSpans(
  room: Vec[],
  wall: number,
  z0: number,
  z1: number,
  strip: number,
  units: Unit[],
  ignoreId?: string,
): Array<[number, number]> {
  const f = wallFrames(room)[wall];
  if (!f) return [];
  const L = f.length;
  const out: Array<[number, number]> = [];
  for (const u of units) {
    if (u.id === ignoreId || u.shape === 'free') continue;
    const [uz0, uz1] = unitZ(u);
    if (!(uz0 < z1 - 1e-9 && uz1 > z0 + 1e-9)) continue;
    const inWall = unitFootprint(room, u).map((pt) => {
      const d = sub(pt, f.a);
      return { x: dot(d, f.u), y: dot(d, f.n) };
    });
    const clipped = clipPolygonToBox(inWall, 0, L, 0, strip);
    if (clipped.length < 3) continue;
    const xs = clipped.map((pt) => pt.x);
    const from = Math.max(0, Math.min(...xs));
    const to = Math.min(L, Math.max(...xs));
    if (to - from > 0.5) out.push([from, to]);
  }
  return out.sort((a, b) => a[0] - b[0]);
}

/**
 * Units that stand in `wall`'s strip without being on it: a unit on a neighbouring wall whose body reaches
 * round the corner. Used to draw the corner as taken from both sides, and to tell him what holds it.
 */
export function wallStripIntruders(
  room: Vec[],
  wall: number,
  z0: number,
  z1: number,
  strip: number,
  units: Unit[],
): Array<{ unit: Unit; from: number; to: number }> {
  const f = wallFrames(room)[wall];
  if (!f) return [];
  const L = f.length;
  const out: Array<{ unit: Unit; from: number; to: number }> = [];
  for (const u of units) {
    if (u.shape === 'corner' || u.shape === 'free') continue;
    if (u.shape === 'straight' && u.wall === wall) continue;
    const [uz0, uz1] = unitZ(u);
    if (!(uz0 < z1 - 1e-9 && uz1 > z0 + 1e-9)) continue;
    const inWall = unitFootprint(room, u).map((pt) => {
      const d = sub(pt, f.a);
      return { x: dot(d, f.u), y: dot(d, f.n) };
    });
    const clipped = clipPolygonToBox(inWall, 0, L, 0, strip);
    if (clipped.length < 3) continue;
    const xs = clipped.map((pt) => pt.x);
    const from = Math.max(0, Math.min(...xs));
    const to = Math.min(L, Math.max(...xs));
    if (to - from > 0.5) out.push({ unit: u, from, to });
  }
  return out.sort((a, b) => a.from - b.from);
}

/** Returns a problem description (or null) for corner-unit parameters / host corner. */
export function cornerProblem(room: Vec[], u: Unit): string | null {
  if (u.shape !== 'corner') return null;
  if (!(u.legA > 0 && u.legB > 0 && u.depthA > 0 && u.depthB > 0)) return 'legs and depths must be positive';
  // A leg has to be longer than the depth it meets, or the front on that side is zero long: there is nowhere to hang
  // a door, and the geometry that builds it had a zero-length vector to normalise. A file like that took the whole
  // app down with a white screen instead of saying so.
  if (u.legA - u.depthB <= 1 || u.legB - u.depthA <= 1) {
    return `الركنة دي مقاسها غلط: الضلع ${u.legA}×${u.legB} مم والعمق ${u.depthA}×${u.depthB} مم — لازم كل ضلع يبقى أطول من العمق عشان يبقى له وش.`;
  }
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

/**
 * A unit's own size in millimetres: width, depth, height.
 *
 * Read from the model, not from the meshes: the union of everything a unit is drawn from carries its worktop and
 * plinth too, so it reported a 900-wide cooker as 620 wide and 946 tall. The numbers on the picture have to be the
 * numbers on the sheet.
 */
export function unitSizeMm(u: Unit): { w: number; d: number; h: number } {
  if (u.shape === 'corner') return { w: u.legA, d: u.legB, h: u.height };
  return { w: u.width, d: u.depth, h: u.height };
}

/**
 * A unit's own face frame: x across its width, y into its depth. Straight units are read from their wall, free units
 * from their own position and rotation, so a free-standing box has a front and a back like any other.
 *
 * It lives here, not in the 3D module, because the parts a unit is built from — an appliance's body, a pull-out box,
 * a sink bowl — are computed in core and every one of them needs the same frame. The copy in the 3D module is what a
 * free-standing appliance went without: its parts were only built for a unit on a wall, so the same water cooler that
 * was seven parts on wall 0 was one plain box in the middle of the room.
 */
export function unitFaceOf(p: Project, u: Unit): ((x: number, y: number) => Vec) | null {
  if (u.shape === 'straight') {
    const f = wallFrames(p.room)[u.wall];
    return f ? (x, y) => frameToWorld(f, u.along + x, y) : null;
  }
  if (u.shape === 'free') {
    const r = (u.rot * Math.PI) / 180;
    const ex = { x: Math.cos(r), y: Math.sin(r) };
    const ey = { x: -Math.sin(r), y: Math.cos(r) };
    const origin = {
      x: u.pos.x - (ex.x * u.width) / 2 - (ey.x * u.depth) / 2,
      y: u.pos.y - (ex.y * u.width) / 2 - (ey.y * u.depth) / 2,
    };
    return (x, y) => ({ x: origin.x + ex.x * x + ey.x * y, y: origin.y + ex.y * x + ey.y * y });
  }
  return null;
}
