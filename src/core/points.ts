import type { ServicePoint, Project } from './types';
import type { Vec } from './geometry';
import { wallFrames } from './room';

/** The three things he measures on site: water, gas and electricity. */
export const POINT_KINDS: Array<{ key: ServicePoint['kind']; ar: string; en: string; short: string; colour: string }> = [
  { key: 'water', ar: 'ميه', en: 'Water', short: 'م', colour: '#0e7490' },
  { key: 'gas', ar: 'غاز', en: 'Gas', short: 'غ', colour: '#b45309' },
  { key: 'electric', ar: 'كهربا', en: 'Electric', short: 'ك', colour: '#6d28d9' },
];

export function pointKindOf(kind: ServicePoint['kind']): { ar: string; en: string; short: string; colour: string } {
  return POINT_KINDS.find((k) => k.key === kind) ?? POINT_KINDS[0]!;
}

/** Every point in the project, or an empty list for a file written before points existed. */
export function pointsOf(p: Project): ServicePoint[] {
  return p.points ?? [];
}

/**
 * The two distances that place a point along its wall: from the wall's start corner, and from its end
 * corner. A point has no width, so the two always add up to the wall length exactly.
 */
export function pointEnds(p: Project, pt: ServicePoint): { fromStart: number; fromEnd: number } {
  const f = wallFrames(p.room)[pt.wall];
  if (!f) throw new Error(`Point ${pt.id}: no wall ${pt.wall}`);
  const round = (n: number): number => Math.round(n * 10) / 10;
  return { fromStart: round(pt.along), fromEnd: round(f.length - pt.along) };
}

/** Where the point sits on the plan, in world mm: on the wall's face. */
export function pointAt(p: Project, pt: ServicePoint): Vec {
  const f = wallFrames(p.room)[pt.wall];
  if (!f) throw new Error(`Point ${pt.id}: no wall ${pt.wall}`);
  return { x: f.a.x + f.u.x * pt.along, y: f.a.y + f.u.y * pt.along };
}
