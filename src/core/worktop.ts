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
  /**
   * The edge of the stone. `round` is the eased nose his kitchens have — the edge is rounded off over about 8 mm, so
   * the light runs along it instead of stopping on a razor line. `square` is a plain arris, for a top that is cut and
   * polished flat.
   */
  edge: 'round' | 'square';
}

/** How far a rounded edge is eased, mm. The radius a mason puts on a stone nose. */
export const WORKTOP_EDGE_ROUND_MM = 8;

/** The 45° joint across a corner slab: two runs of stone meet on the diagonal, never on a butt joint. */
export const STONE_JOINT_ANGLE = 45;

export const DEFAULT_WORKTOP: Worktop = { thickness: 30, frontOverhang: 20, sideOverhang: 0, edge: 'round' };

/**
 * The upstand — «البازة» — where the worktop meets the wall, mm high and mm thick. 100 mm high and 20 thick is what his
 * own kitchens have: a stone skirt standing on the counter, not a tile line. It is part of the worktop, not a wall
 * finish, so it is drawn with the slab.
 */
export const WORKTOP_UPSTAND = { heightMm: 100, thicknessMm: 20 } as const;

/** How far the worktop reaches past a SINK unit's front face, mm: his own number, less than the run's 20. */
export const SINK_OVERHANG_MM = 15;

/** The upstands of one wall: merged spans of the units that carry a worktop, in the wall's own along-axis. */
export function worktopUpstands(p: Project, wall: number): Array<{ from: number; to: number; z0: number; z1: number }> {
  const units = p.units
    .filter((u): u is Extract<Unit, { shape: 'straight' }> => u.shape === 'straight' && u.wall === wall && carriesWorktop(u))
    .sort((a, b) => a.along - b.along);
  const spans: Array<{ from: number; to: number; z0: number; z1: number }> = [];
  for (const u of units) {
    // Two millimetres into the slab, not exactly on top of it: two faces meeting on the same plane leave a hairline
    // that reads as a gap at phone size, and a stone upstand is bedded on the slab anyway, not balanced on it.
    const z0 = u.elevation + u.height + worktopOf(p).thickness - 2;
    const z1 = z0 + WORKTOP_UPSTAND.heightMm;
    const last = spans[spans.length - 1];
    if (last && u.along - last.to <= 30 && last.z0 === z0) last.to = Math.max(last.to, u.along + u.width);
    else spans.push({ from: u.along, to: u.along + u.width, z0, z1 });
  }
  return spans;
}

/** The worktop the project uses: its own if it has one, otherwise the default. */
export function worktopOf(p: Project): Worktop {
  const w = p.worktop;
  return {
    thickness: w?.thickness ?? DEFAULT_WORKTOP.thickness,
    frontOverhang: w?.frontOverhang ?? DEFAULT_WORKTOP.frontOverhang,
    sideOverhang: w?.sideOverhang ?? DEFAULT_WORKTOP.sideOverhang,
    edge: w?.edge === 'square' ? 'square' : 'round',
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
  // A sink unit's slab reaches 15 mm past its front, not the run's 20: his own number, and the one that leaves the
  // sink's front sitting slightly proud instead of buried under a lip of stone.
  const front = isSinkUnit(u) ? SINK_OVERHANG_MM : w.frontOverhang;
  return {
    unitId: u.id,
    points: [at(a0, 0), at(a1, 0), at(a1, u.depth + front), at(a0, u.depth + front)],
    z0,
    z1,
    ...cut,
  };
}

/** Every slab in the project, in unit order. */
export function worktopSlabs(p: Project): WorktopSlab[] {
  return p.units.map((u) => slabFor(p, u)).filter((s): s is WorktopSlab => s !== null);
}
