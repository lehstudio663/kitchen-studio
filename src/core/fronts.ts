import type { Unit } from './types';
import { FRONT_GAP, frontOpening, frontSpan } from './fronts2';
import { PANEL_GAP, plinthHeight } from './baseDetails';
import { cornerLeaves } from './corner';

/**
 * The front of a unit, as a list of slots in unit-local millimetres (x from the left edge, y from the bottom).
 * This is the single description that the elevations, the 3D fronts and any future aluminium list read,
 * so a door leaf or a drawer is never guessed twice.
 */
export type FrontKind = 'door' | 'drawer';

export interface FrontSlot {
  kind: FrontKind;
  /** Face of this leaf: glass or panel. */
  face: 'glass' | 'panel';
  /** 0-based, left to right within its own band. */
  index: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

// ONE gap, and it is `fronts2`'s: `frontsOf()` there is the path every elevation, every 3D front, the takeoff, the
// checks and the preflight read, so this file is the corner's exception. It used to declare its own 3 while `fronts2`
// declared 2. Re-exported so the existing importers of `FRONT_GAP` keep working.
export { FRONT_GAP };

/**
 * Drop a front list that no longer matches the count it belongs to. The editor used to keep the old
 * drawerHeights when the drawer count changed, so the app could write a file its own validator refused to
 * read back: a kitchen he had drawn for an hour could not be opened. A stale list is worse than none,
 * because the equal split is what the unit actually draws, so it is dropped rather than trimmed.
 */
export function normalizeFrontCounts(u: Unit): Unit {
  let out = u;
  const drawers = Math.max(0, Math.round(u.drawers ?? 0));
  if (out.drawerHeights && out.drawerHeights.length !== drawers) out = { ...out, drawerHeights: undefined };
  const leaves = leafCount(out);
  if (out.leafWidths && out.leafWidths.length !== leaves) out = { ...out, leafWidths: undefined };
  return out;
}

/** Number of door leaves: `leaves` if set, else `doors`, else 0. */
export function leafCount(u: Unit): number {
  if (u.shape === 'corner') return 0;
  return Math.max(0, Math.round(u.leaves ?? u.doors ?? 0));
}

export function doorFace(u: Unit): 'glass' | 'panel' {
  if (u.doorType) return u.doorType;
  return u.glass ? 'glass' : 'panel';
}

/** Leaf widths in mm. Explicit widths are used as given; otherwise the clear width is split equally. */
export function leafWidths(u: Unit, gap = FRONT_GAP): number[] {
  const n = leafCount(u);
  if (n === 0 || u.shape === 'corner') return [];
  const clear = u.width - (n + 1) * gap;
  const given = u.leafWidths;
  if (given && given.length === n) return given.slice();
  const each = clear / n;
  return Array.from({ length: n }, () => each);
}

/** A broken front, as data so it can be said in either language. */
export type FrontProblemCode = 'LEAF_SUM' | 'LEAF_COUNT' | 'LEAF_ZERO' | 'TOO_MANY_DRAWERS' | 'DRAWER_COUNT' | 'DRAWER_ZERO' | 'DRAWER_SUM';
export interface FrontProblem {
  code: FrontProblemCode;
  data: Record<string, number>;
}

export function frontsProblemData(u: Unit, gap = FRONT_GAP): FrontProblem | null {
  if (u.shape === 'corner') return null;
  const n = leafCount(u);
  if (u.leafWidths && u.leafWidths.length !== n) return { code: 'LEAF_COUNT', data: { given: u.leafWidths.length, leaves: n } };
  if (u.leafWidths && u.leafWidths.some((w) => !(w > 0))) return { code: 'LEAF_ZERO', data: {} };
  if (n > 0) {
    const explicit = u.leafWidths && u.leafWidths.length === n ? u.leafWidths : null;
    const bare = (explicit ?? leafWidths(u, gap)).reduce((a, b) => a + b, 0);
    const sum = bare + (n + 1) * gap;
    const span = frontSpan(u);
    // The unit's own arithmetic is the leaves plus one reveal at each edge. Two layouts are legitimate besides
    // it, and both are how a sink unit's front is built: leaves that fill the opening outright, and leaves that
    // leave one reveal between them. Judging those by the edge reveals reported a leaf equal to its opening
    // (596 against 596) as two millimetres short of a unit it fits exactly.
    const fillsOpening = !!explicit && Math.abs(bare - span) <= 0.5;
    const sinkLayout = !!explicit && Math.abs(bare + (n - 1) * PANEL_GAP - span) <= 0.5;
    if (!fillsOpening && !sinkLayout && Math.abs(sum - u.width) > 0.5) {
      return { code: 'LEAF_SUM', data: { sum: Math.round(sum), width: u.width } };
    }
  }
  const drawers = Math.max(0, Math.round(u.drawers ?? 0));
  if (n > 0 && drawers > 0 && drawers >= Math.max(1, Math.round(u.height / 150))) {
    return { code: 'TOO_MANY_DRAWERS', data: { drawers, height: u.height } };
  }
  const dh = u.drawerHeights;
  if (dh) {
    if (dh.length !== drawers) return { code: 'DRAWER_COUNT', data: { given: dh.length, drawers } };
    if (dh.some((h) => !(h > 0))) return { code: 'DRAWER_ZERO', data: {} };
    const bank = dh.reduce((a, b) => a + b, 0) + Math.max(0, drawers - 1) * gap;
    // The room a drawer bank has is measured on the OPENING, not on the unit: a base on an 80 plinth has 820 of front,
    // and a bank that fits 820 was refused as too tall for 900. The doors take a band plus one reveal, so the 100 mm
    // margin stays as it was.
    const opening = frontOpening(u);
    const room = n > 0 ? opening - gap - 100 : opening;
    if (bank > room + 0.5) return { code: 'DRAWER_SUM', data: { sum: Math.round(bank), height: u.height } };
  }
  return null;
}

/** English text, for validation and logs. The UI formats the same problem through i18n. */
export function frontsProblem(u: Unit, gap = FRONT_GAP): string | null {
  const p = frontsProblemData(u, gap);
  if (!p) return null;
  switch (p.code) {
    case 'LEAF_COUNT': return `leafWidths has ${p.data.given} widths for ${p.data.leaves} leaves`;
    case 'LEAF_ZERO': return 'a leaf width is zero or negative';
    case 'LEAF_SUM': return `leaf widths add up to ${p.data.sum} mm, the unit is ${p.data.width} mm`;
    case 'TOO_MANY_DRAWERS': return `too many drawers (${p.data.drawers}) for a ${p.data.height} mm front`;
    case 'DRAWER_COUNT': return `${p.data.given} drawer heights for ${p.data.drawers} drawers`;
    case 'DRAWER_ZERO': return 'a drawer height is zero or less';
    case 'DRAWER_SUM': return `the drawers take ${p.data.sum} mm of a ${p.data.height} mm front, no room for the doors`;
  }
}

/**
 * Door leaves and drawer fronts, laid out bottom-up, in unit-local millimetres measured from the unit's own floor.
 *
 * The height these fronts fill is the OPENING (`frontOpening`), never the unit's full height: a base unit stands on its
 * plinth, and the fronts start above it. This path used to measure a 900 unit as 895 while `frontsOf` measured the same
 * unit as 815, so the editor showed one number and the sheet carried another for the same door. One opening, one
 * number, and the arithmetic here is the arithmetic in `fronts2` so the two paths cannot drift apart again.
 */
export function frontLayout(u: Unit, gap = FRONT_GAP): FrontSlot[] {
  if (u.shape === 'corner') return [];
  const W = u.width;
  // The opening, and the floor line the fronts sit on: the plinth plus one reveal.
  const H = frontOpening(u);
  const base = plinthHeight(u) + gap;
  const top = base + H;
  const drawers = Math.max(0, Math.round(u.drawers ?? 0));
  const leaves = leafCount(u);
  const out: FrontSlot[] = [];
  if (leaves === 0 && drawers === 0) return out;

  const explicit = u.drawerHeights && u.drawerHeights.length === drawers ? u.drawerHeights : null;
  const faceAt = (i: number): 'glass' | 'panel' => u.leafTypes?.[i] ?? doorFace(u);
  if (leaves === 0) {
    // A drawer bank: the opening less the reveals between the drawers, shared out. The two edge reveals are outside
    // the opening already, so subtracting them here as well left every drawer 1.7 mm short on a 900 unit.
    const heights = explicit ?? Array.from({ length: drawers }, () => (H - (drawers - 1) * gap) / drawers);
    let y = base;
    for (let i = 0; i < drawers; i++) {
      const h = heights[i]!;
      out.push({ kind: 'drawer', index: i, face: faceAt(i), x: gap, y, w: W - 2 * gap, h });
      y += h + gap;
    }
    return out;
  }

  // Door band and drawer band share the height: drawers get one equal share each, doors the rest.
  const shares = drawers + 1;
  const bandH = Math.max(0, (H - (shares + 1) * gap) / shares);
  const drawerTop = (u.drawerAt ?? 'top') === 'top';
  const drawerBand = explicit
    ? explicit.reduce((a, b) => a + b, 0) + Math.max(0, drawers - 1) * gap
    : drawers * bandH + Math.max(0, drawers - 1) * gap;
  // The band the doors fill is what the drawers leave, less the one reveal between the two bands: the reveals at the
  // top and the bottom are already outside the opening.
  const doorH = Math.max(0, H - drawerBand - (drawers ? gap : 0));
  const doorY = drawerTop ? base : base + drawerBand + gap;
  const widths = leafWidths(u, gap);
  let x = gap;
  widths.forEach((w, i) => {
    out.push({ kind: 'door', index: i, face: faceAt(i), x, y: doorY, w, h: doorH });
    x += w + gap;
  });
  if (drawers) {
    const heights = explicit ?? Array.from({ length: drawers }, () => bandH);
    if (drawerTop) {
      // stack the explicit heights downward from the top of the opening, so the top drawer stays at the top
      let yTop = top;
      for (let i = drawers - 1; i >= 0; i--) {
        const h = heights[i]!;
        yTop -= h;
        out.push({ kind: 'drawer', index: i, face: faceAt(i), x: gap, y: yTop, w: W - 2 * gap, h });
        yTop -= gap;
      }
    } else {
      let y = base;
      for (let i = 0; i < drawers; i++) {
        const h = heights[i]!;
        out.push({ kind: 'drawer', index: i, face: faceAt(i), x: gap, y, w: W - 2 * gap, h });
        y += h + gap;
      }
    }
  }
  return out;
}

/** One leaf of an L corner, on its own leg. */
export interface CornerLeaf {
  /** 'A' and 'B' are the two legs of a folding pair; 'face' is the single door across a 135° diagonal. */
  side: 'A' | 'B' | 'face';
  /** Face of this leaf. */
  face: 'glass' | 'panel';
  /** Distance from the corner along that leg. */
  along: number;
  width: number;
  height: number;
}

/**
 * A corner's leaves, as the sheet needs them: which side each one is on, where it starts and how big it is.
 *
 * ONE source. The mechanism module decides which leaves a corner has - the folding pair, the single door across a 135°
 * diagonal, the drawer fronts, the blind door - and how tall they are. This function used to repeat that arithmetic
 * with `u.height - 2 * gap`, so the drawn cut list, the door schedule and the unit detail printed an 895 leaf on the
 * same cabinet whose CSV, elevation and 3D printed 815: two numbers for one leaf on one sheet. It also answered a
 * single diagonal door for every corner that was not the folding pair, blind corners included.
 */
export function cornerFronts(u: Unit, gap = FRONT_GAP): CornerLeaf[] {
  if (u.shape !== 'corner') return [];
  return cornerLeaves(u, gap).map((l) => ({ side: l.side, face: l.face, along: l.along, width: l.width, height: l.height }));
}
