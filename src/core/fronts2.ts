import type { Front, Unit } from './types';

/** Gap between fronts and at the edges, mm. Aluminium doors sit on a small reveal. */
export const FRONT_GAP = 2;
/** Tolerance for the front-layout checks, mm. */
export const FRONT_TOL = 0.5;

/** Width a unit's fronts have to fill: the unit's own width less one gap at each edge. */
export function frontSpan(u: Unit): number {
  const w = u.shape === 'straight' ? u.width : u.shape === 'corner' ? Math.max(u.legA, u.legB) : u.width;
  return Math.max(0, w - FRONT_GAP * 2);
}

/**
 * The default front layout for a unit, from the data the catalogue already carries:
 * drawer units get their drawers stacked from the bottom, everything else gets equal leaves,
 * and a wall or tall unit with no leaves gets one leaf per 600 mm.
 */
export function defaultFronts(u: Unit): Front[] {
  const span = frontSpan(u);
  const height = Math.max(0, u.height - FRONT_GAP * 2);
  const out: Front[] = [];
  const drawers = u.drawers ?? 0;
  // A front wider than 450 mm is never one leaf: it gets two (his rule).
  const byWidth = span > 450 ? 2 : 1;
  const leaves = u.leaves ?? u.doors ?? (u.category === 'wall' || u.category === 'tall' ? Math.max(1, Math.round(span / 600)) : byWidth);
  const leafCount = span > 450 ? Math.max(2, leaves) : Math.max(1, leaves);
  const face = u.doorType ?? 'panel';
  if (drawers > 0) {
    const heights = u.drawerHeights && u.drawerHeights.length === drawers
      ? u.drawerHeights
      : Array.from({ length: drawers }, () => height / drawers);
    let y = FRONT_GAP;
    for (let i = 0; i < drawers; i++) {
      const h = heights[i]!;
      out.push({ kind: 'drawer', x: FRONT_GAP, y, width: span, height: h, handle: 'bar' });
      y += h;
    }
    return out;
  }
  if (leafCount > 0) {
    const widths = u.leafWidths && u.leafWidths.length === leafCount
      ? u.leafWidths
      : Array.from({ length: leafCount }, () => span / leafCount);
    let x = FRONT_GAP;
    for (let i = 0; i < leafCount; i++) {
      const w = widths[i]!;
      out.push({
        kind: 'leaf', x, y: FRONT_GAP, width: w, height,
        face: u.leafTypes?.[i] ?? face, hinge: i % 2 === 0 ? 'left' : 'right', handle: 'bar',
      });
      x += w;
    }
    return out;
  }
  return [{ kind: 'panel', x: FRONT_GAP, y: FRONT_GAP, width: span, height, face }];
}

/** The fronts the model should be read from: the explicit layout if there is one, otherwise the defaults. */
export function frontsOf(u: Unit): Front[] {
  return u.fronts && u.fronts.length ? u.fronts : defaultFronts(u);
}

export interface FrontProblem {
  code: 'WIDTH' | 'OVERLAP' | 'HEIGHT' | 'OUTSIDE';
  message: string;
  value: number;
}

/** Every way a front layout can disagree with its unit, with the exact millimetres. */
export function frontProblems(u: Unit): FrontProblem[] {
  const fronts = frontsOf(u);
  const out: FrontProblem[] = [];
  const span = frontSpan(u);
  const usable = u.height - FRONT_GAP * 2;
  const top = u.height - FRONT_GAP;
  const totalW = fronts.reduce((sum, f) => sum + f.width, 0);
  // widths across the unit (only meaningful for a full-height bank; leaves and drawers are compared separately)
  const leafRow = fronts.filter((f) => f.kind !== 'drawer');
  if (leafRow.length) {
    const leafTotal = leafRow.reduce((sum, f) => sum + f.width, 0);
    if (Math.abs(leafTotal - span) > FRONT_TOL) {
      out.push({ code: 'WIDTH', message: `leaves ${leafTotal.toFixed(1)} mm, opening ${span.toFixed(1)} mm`, value: leafTotal - span });
    }
  }
  const drawerTotal = fronts.filter((f) => f.kind === 'drawer').reduce((sum, f) => sum + f.height, 0);
  if (drawerTotal > 0 && Math.abs(drawerTotal - usable) > FRONT_TOL) {
    out.push({ code: 'HEIGHT', message: `drawers ${drawerTotal.toFixed(1)} mm, height ${usable.toFixed(1)} mm`, value: drawerTotal - usable });
  }
  for (let i = 0; i < fronts.length; i++) {
    const a = fronts[i]!;
    if (a.x < FRONT_GAP - FRONT_TOL || a.y < FRONT_GAP - FRONT_TOL || a.x + a.width > FRONT_GAP + span + FRONT_TOL || a.y + a.height > top + FRONT_TOL) {
      out.push({ code: 'OUTSIDE', message: `front ${i + 1} at ${a.x.toFixed(0)},${a.y.toFixed(0)} ${a.width.toFixed(0)}x${a.height.toFixed(0)} leaves the unit`, value: 0 });
    }
    for (let j = i + 1; j < fronts.length; j++) {
      const b = fronts[j]!;
      const ox = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
      const oy = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
      if (ox > FRONT_TOL && oy > FRONT_TOL) {
        out.push({ code: 'OVERLAP', message: `fronts ${i + 1} and ${j + 1} overlap ${Math.min(ox, oy).toFixed(1)} mm`, value: Math.min(ox, oy) });
      }
    }
  }
  return out;
}
