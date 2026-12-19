import type { Vec } from './geometry';
import { fmtMm } from './format';
import { openingRect } from './openings';
import { wallFrames } from './room';
import type { Project } from './types';
import { unitFootprint, unitFootprintParts } from './units';

/** A measurement the user took between two points of the drawing, in millimetres. */
export interface Measure {
  a: Vec;
  b: Vec;
  /** Straight-line distance, rounded to 1 mm. */
  lengthMm: number;
  /** What the drawing shows next to the line. */
  text: string;
}

const dist = (a: Vec, b: Vec): number => Math.hypot(b.x - a.x, b.y - a.y);

/**
 * Every point the tape can lock onto: room corners, every unit's own corners (both legs of an L),
 * and the jambs of every opening. Nothing is typed: these all come from the polygons themselves.
 */
export function snapCandidates(p: Project): Vec[] {
  const out: Vec[] = p.room.map((v) => ({ ...v }));
  for (const u of p.units) {
    for (const part of unitFootprintParts(p.room, u)) for (const v of part) out.push({ ...v });
    if (u.shape === 'corner') for (const v of unitFootprint(p.room, u)) out.push({ ...v });
  }
  for (const o of p.openings) for (const v of openingRect(p.room, o, p.wallThickness)) out.push({ ...v });
  for (const f of wallFrames(p.room)) out.push({ ...f.a });
  return out;
}

/** The nearest snap point to `at`, or `at` itself when nothing is within `tolMm`. Never moves further than tol. */
export function snapPoint(p: Project, at: Vec, tolMm: number): Vec {
  let best: Vec | null = null;
  let bestD = tolMm;
  for (const c of snapCandidates(p)) {
    const d = dist(at, c);
    if (d <= bestD) { best = c; bestD = d; }
  }
  return best ? { ...best } : { x: Math.round(at.x), y: Math.round(at.y) };
}

/** The measurement between two points: distance, and the words the drawing shows. */
export function measure(a: Vec, b: Vec): Measure {
  const lengthMm = Math.round(dist(a, b));
  return { a, b, lengthMm, text: `${fmtMm(lengthMm)} مم` };
}

/** Where the label sits: the middle of the line. */
export function measureLabelAt(m: Measure): Vec {
  return { x: (m.a.x + m.b.x) / 2, y: (m.a.y + m.b.y) / 2 };
}
