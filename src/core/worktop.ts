import type { Vec } from './geometry';
import { wallFrames } from './room';
import type { Project, Unit } from './types';
import { radiusOf, unitFootprint } from './units';
import { isSinkUnit, sinkModel } from './baseDetails';

/**
 * The marble on top of the base run: one field in the model, read by the plan, the elevations,
 * the scene export and the 3D — so no two of them invent a different slab.
 * Thickness is his own range (20 / 25 / 40 mm) with 30 mm as the working value.
 */
export interface Worktop {
  /** Slab thickness, mm. */
  thickness: number;
  /** How far the slab reaches past the unit's front face, mm. */
  frontOverhang: number;
  /** How far it reaches past the ends of a run, mm. */
  sideOverhang: number;
}

export const DEFAULT_WORKTOP: Worktop = { thickness: 30, frontOverhang: 20, sideOverhang: 0 };

/** The worktop the project uses: its own if it has one, otherwise the default. */
export function worktopOf(p: Project): Worktop {
  const w = p.worktop;
  return {
    thickness: w?.thickness ?? DEFAULT_WORKTOP.thickness,
    frontOverhang: w?.frontOverhang ?? DEFAULT_WORKTOP.frontOverhang,
    sideOverhang: w?.sideOverhang ?? DEFAULT_WORKTOP.sideOverhang,
  };
}

/**
 * True for the units a worktop actually sits on: base units and base corner units, never wall or tall ones.
 * A sink carries one too, whichever catalogue row it came from — an older «حوض» is an appliance, and leaving
 * it out is what put an open 800 mm gap in his counter instead of a cut-out.
 */
export function carriesWorktop(u: Unit): boolean {
  if (u.panel || u.elevation >= 1000) return false;
  return u.category === 'base' || isSinkUnit(u);
}

export interface WorktopSlab {
  /** The unit it belongs to. */
  unitId: string;
  /** Plan polygon in mm, overhang included. */
  points: Vec[];
  holes?: Vec[][];
  /** Bottom and top of the slab above the floor, mm. */
  z0: number;
  z1: number;
}

/**
 * The slab over one unit: its own footprint, pushed out by the overhang on the faces that are free.
 * A straight unit gets its front pushed out and its two ends pushed out by the side overhang;
 * a free-standing unit (island) is pushed out on all four sides; a corner unit keeps its own
 * chamfered footprint because its two fronts already meet the runs beside it.
 */
export function slabFor(p: Project, u: Unit): WorktopSlab | null {
  if (!carriesWorktop(u)) return null;
  const w = worktopOf(p);
  const z0 = u.elevation + u.height;
  const z1 = z0 + w.thickness;
  const sink = sinkModel(p, u);
  const cut = sink ? { holes: [sink.hole] } : {};
  if (u.shape === 'corner') return { unitId: u.id, points: unitFootprint(p.room, u), z0, z1, ...cut };
  if (u.shape === 'free') {
    const pts = unitFootprint(p.room, u);
    const cx = pts.reduce((s, q) => s + q.x, 0) / pts.length;
    const cy = pts.reduce((s, q) => s + q.y, 0) / pts.length;
    const push = (q: Vec): Vec => {
      const d = Math.hypot(q.x - cx, q.y - cy) || 1;
      return { x: q.x + ((q.x - cx) / d) * w.frontOverhang, y: q.y + ((q.y - cy) / d) * w.frontOverhang };
    };
    return { unitId: u.id, points: pts.map(push), z0, z1, ...cut };
  }
  const f = wallFrames(p.room)[u.wall];
  if (!f) return null;
  const at = (along: number, out: number): Vec => ({
    x: f.a.x + f.u.x * along + f.n.x * out,
    y: f.a.y + f.u.y * along + f.n.y * out,
  });
  if (radiusOf(u, 'start') > 0 || radiusOf(u, 'end') > 0) {
    // A curved end: the slab follows the curve, pushed out by the same overhang the square slab uses.
    return {
      unitId: u.id,
      points: unitFootprint(p.room, u, { front: w.frontOverhang, sides: w.sideOverhang }),
      z0,
      z1,
      ...cut,
    };
  }
  const a0 = u.along - w.sideOverhang;
  const a1 = u.along + u.width + w.sideOverhang;
  return {
    unitId: u.id,
    points: [at(a0, 0), at(a1, 0), at(a1, u.depth + w.frontOverhang), at(a0, u.depth + w.frontOverhang)],
    z0,
    z1,
    ...cut,
  };
}

/** Every slab in the project, in unit order. */
export function worktopSlabs(p: Project): WorktopSlab[] {
  return p.units.map((u) => slabFor(p, u)).filter((s): s is WorktopSlab => s !== null);
}
