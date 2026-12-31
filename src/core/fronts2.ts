import type { Front, Unit } from './types';
import { hasSinkBase, isSinkUnit, plinthHeight, sinkFronts } from './baseDetails';

/** Gap between fronts and at the edges, mm. Aluminium doors sit on a small reveal. */
// 2.5, the owner's decision (31 Dec, 04:18): not 2 and not 3. There were TWO constants for this - 2 here and 3 in
// fronts.ts - so one leaf measured 896 on one path and 894 on the other and the sheet carried both numbers.
export const FRONT_GAP = 2.5;
/** Tolerance for the front-layout checks, mm. */
export const FRONT_TOL = 0.5;

/**
 * The radius on a straight unit's ends, capped at half its width. A curved end has no flat face, so the doors
 * and drawers stop where the curve begins: the fronts never run round the bend.
 */
export function endRadiusOf(u: Unit, end: 'start' | 'end'): number {
  if (u.shape !== 'straight' || !u.endRadius) return 0;
  const r = u.endRadius[end] ?? 0;
  return Math.max(0, Math.min(r, u.width / 2));
}

/**
 * The height a unit's fronts have to fill: the unit's own height, less the plinth it stands on, less one gap at the top
 * and one at the bottom. ONE source for this number: the drawing, the sheet, the takeoff, the check and the 3D all read
 * it here, so no path can measure the front against the unit's full height while another measures it above the plinth.
 * 900 unit, 80 plinth, 2.5 gap: 900 - 80 - 5 = 815, exact.
 */
export function frontOpening(u: Unit): number {
  return Math.max(0, u.height - plinthHeight(u) - FRONT_GAP * 2);
}

/** Width a unit's fronts have to fill: the unit's own width less one gap at each edge, and less the curved ends. */
export function frontSpan(u: Unit): number {
  const w = u.shape === 'straight' ? u.width : u.shape === 'corner' ? Math.max(u.legA, u.legB) : u.width;
  return Math.max(0, w - FRONT_GAP * 2 - endRadiusOf(u, 'start') - endRadiusOf(u, 'end'));
}

/** Where the fronts begin across the unit: one gap in from the edge, past the curved start if there is one. */
export function frontLeft(u: Unit): number {
  return FRONT_GAP + endRadiusOf(u, 'start');
}

/**
 * The default front layout for a unit, from the data the catalogue already carries:
 * drawer units get their drawers stacked from the bottom, everything else gets equal leaves,
 * and a wall or tall unit with no leaves gets one leaf per 600 mm.
 */
export function defaultFronts(u: Unit): Front[] {
  // A spacer carries no doors, drawers or panels: it is a filler piece, not a cabinet.
  if (u.panel) return [];
  const span = frontSpan(u);
  // The height the fronts fill and where they start: the opening, above the plinth. A default bank that was built from
  // the unit's full height and then scaled down to fit carried its own residue (2 drawers + a door on a 900 unit summed
  // 815.45 against an opening of 815). Built from the opening, the pieces plus their gaps ARE the opening.
  const height = frontOpening(u);
  const base = plinthHeight(u) + FRONT_GAP;
  const out: Front[] = [];
  // A flap: one leaf across the whole front, hinged on the top edge. It reads like a drawer front but it is a
  // door, so it keeps the door's own face, gets no drawer box, and the width rule never splits it into two.
  if (u.flap && u.category === 'wall') {
    const face = u.doorType ?? u.leafTypes?.[0] ?? 'panel';
    // A bi-fold flap is two leaves that fold once as it rises: the upper leaf is hinged on the unit, the lower one on
    // the upper. It is drawn as two fronts because that is what gets made and what the hinge count is for.
    if (u.flapMechanism === 'biFold' || u.flapMechanism === 'HK' || u.flapMechanism === 'HL') {
      const h = height / 2;
      return [
        { kind: 'leaf', x: frontLeft(u), y: base + h, width: span, height: h, face, hinge: 'top', handle: 'none' },
        { kind: 'leaf', x: frontLeft(u), y: base, width: span, height: h, face, hinge: 'top', handle: 'none' },
      ];
    }
    return [{ kind: 'leaf', x: frontLeft(u), y: base, width: span, height, face, hinge: 'top', handle: 'none' }];
  }
  // A glass front is a door, whatever the door count says. His design records 15 uppers as
  // `doorType: "glass"` with `doors: 0, drawers: 1`; read literally that is a drawer, and every one of those
  // uppers was drawn as a plain panel with no frame and no light. The stored field is the intent, so a glass
  // door type with no declared leaf gets one leaf (two where the width rule wants two) and no drawer.
  const glassDoor = (u.doorType ?? u.leafTypes?.[0]) === 'glass' && Math.max(0, Math.round(u.leaves ?? u.doors ?? 0)) === 0;
  const drawers = glassDoor ? 0 : (u.drawers ?? 0);
  // A front wider than 450 mm is never one leaf: it gets two (his rule).
  const byWidth = span > 450 ? 2 : 1;
  const leaves = glassDoor
    ? byWidth
    : (u.leaves ?? u.doors ?? (u.category === 'wall' || u.category === 'tall' ? Math.max(1, Math.round(span / 600)) : byWidth));
  const leafCount = span > 450 ? Math.max(2, leaves) : Math.max(1, leaves);
  const face = u.doorType ?? 'panel';
  // Drawers and doors on one unit: the drawers take one band (top, or the bottom where `drawerAt` says so)
  // and the doors fill the rest. This is the kitchen as it is built, and the elevation, scene.json and the
  // GLB all read it from here.
  const declaredLeaves = Math.max(0, Math.round(u.leaves ?? u.doors ?? 0));
  if (drawers > 0 && declaredLeaves > 0) {
    const shares = drawers + 1;
    // `height` is the opening, so the gaps at the top and the bottom are already outside it: only the gap between the
    // drawer band and the doors, and the gaps between the drawers, come out of it.
    const top = plinthHeight(u) + FRONT_GAP + height;
    const bandH = Math.max(0, (height - (shares + 1) * FRONT_GAP) / shares);
    const roomForBank = Math.max(0, height - FRONT_GAP);
    const explicit = u.drawerHeights && u.drawerHeights.length === drawers && drawerHeightsFit(u, u.drawerHeights, roomForBank)
      ? u.drawerHeights
      : null;
    const drawerTop = (u.drawerAt ?? 'top') === 'top';
    const drawerBand = explicit
      ? explicit.reduce((a, b) => a + b, 0) + Math.max(0, drawers - 1) * FRONT_GAP
      : drawers * bandH + Math.max(0, drawers - 1) * FRONT_GAP;
    const doorH = Math.max(0, height - drawerBand - FRONT_GAP);
    const doorY = drawerTop ? base : base + drawerBand + FRONT_GAP;
    // The same rule as a bank of leaves on its own: the gap between two leaves comes out of the opening.
    const widths = leafWidthsFor(u, leafCount);
    let x = frontLeft(u);
    for (let i = 0; i < leafCount; i++) {
      const w = widths[i]!;
      out.push({ kind: 'leaf', x, y: doorY, width: w, height: doorH, face: u.leafTypes?.[i] ?? face, hinge: u.leafHinges?.[i] ?? (i % 2 === 0 ? 'left' : 'right'), handle: 'none' });
      x += w + FRONT_GAP;
    }
    const heights = explicit ?? Array.from({ length: drawers }, () => bandH);
    if (drawerTop) {
      let yTop = top;
      for (let i = drawers - 1; i >= 0; i--) {
        yTop -= heights[i]!;
        out.push({ kind: 'drawer', x: FRONT_GAP, y: yTop, width: span, height: heights[i]!, handle: 'none' });
        yTop -= FRONT_GAP;
      }
    } else {
      let y = base;
      for (let i = 0; i < drawers; i++) {
        out.push({ kind: 'drawer', x: frontLeft(u), y, width: span, height: heights[i]!, handle: 'none' });
        y += heights[i]! + FRONT_GAP;
      }
    }
    return out;
  }
  if (drawers > 0) {
    // A drawer front takes the same gap as a leaf, between it and the one below it: the owner's 2.5 is about the gap,
    // not about a kind of front, and two drawer fronts stacked flush have no reveal to open on. It used to stack them
    // flush and only mixed banks had gaps.
    const heights = u.drawerHeights && u.drawerHeights.length === drawers && drawerHeightsFit(u, u.drawerHeights, height)
      ? u.drawerHeights
      : Array.from({ length: drawers }, () => (height - (drawers - 1) * FRONT_GAP) / drawers);
    let y = base;
    for (let i = 0; i < drawers; i++) {
      const h = heights[i]!;
      out.push({ kind: 'drawer', x: frontLeft(u), y, width: span, height: h, handle: 'none' });
      y += h + FRONT_GAP;
    }
    return out;
  }
  if (leafCount > 0) {
    // Two leaves need a gap BETWEEN them as well as at each edge: the opening is `span` and the leaves plus their gaps
    // have to add up to it. Dividing `span` by the count left the two leaves of a 730 unit at 362.5 each, which on the
    // paper printed as 363+363 = 726 in a 725 opening - the doors met in the middle with no reveal and would not shut.
    // The corner leaves were always right (802.5 - 2.5x3 = 795, over two = 397.5); the straight units were not.
    const widths = leafWidthsFor(u, leafCount);
    let x = frontLeft(u);
    for (let i = 0; i < leafCount; i++) {
      const w = widths[i]!;
      out.push({
        kind: 'leaf', x, y: base, width: w, height,
        face: u.leafTypes?.[i] ?? face, hinge: u.leafHinges?.[i] ?? (i % 2 === 0 ? 'left' : 'right'), handle: 'none',
      });
      x += w + FRONT_GAP;
    }
    return out;
  }
  return [{ kind: 'panel', x: frontLeft(u), y: FRONT_GAP, width: span, height, face }];
}

/**
 * The clear width of each door leaf. ONE function: n leaves and the n-1 reveals between them fill the front span,
 * and the two edge reveals are already outside it. The sheet used to divide the span by the count, which gave a 730
 * unit two 362.5 leaves that met in the middle with no reveal (printed 363 + 363 = 726 in a 725 opening) and cut every
 * leaf 1.25 mm long. `fronts.ts` had the right arithmetic; now both read this.
 */
export function leafWidthsFor(u: Unit, count: number, gap = FRONT_GAP): number[] {
  if (count <= 0) return [];
  const span = frontSpan(u);
  const each = (span - Math.max(0, count - 1) * gap) / count;
  const given = u.leafWidths;
  // A stored array is only used when it adds up on THIS unit: a list written for the old 3 mm gap, or for another
  // leaf count, would draw a front the workshop cannot hang. `sum + reveals = span`, or it is ignored.
  if (given && given.length === count && given.every((w) => w > 0) && Math.abs(given.reduce((a, b) => a + b, 0) + (count - 1) * gap - span) <= 0.5) {
    return given.slice();
  }
  return Array.from({ length: count }, () => each);
}

/**
 * A stored drawer bank is used only when it fits the room it has. `[300,300,300]` in an 815 opening drew a door of
 * height 0 and `Math.max(0, …)` hid the overrun; the unit then dropped out of the takeoff instead of being reported.
 */
export function drawerHeightsFit(u: Unit, heights: number[], room: number, gap = FRONT_GAP): boolean {
  if (!heights.length || heights.some((h) => !(h > 0))) return false;
  const bank = heights.reduce((a, b) => a + b, 0) + Math.max(0, heights.length - 1) * gap;
  return bank <= room + 0.5;
}

/** The fronts the model should be read from: the explicit layout if there is one, otherwise the defaults. */
export function frontsOf(u: Unit): Front[] {
  // Every sink unit, dedicated or an older appliance named «حوض», reads the strip-and-two-doors front.
  if (isSinkUnit(u)) return sinkFronts(u, frontLeft(u), frontSpan(u));
  const stored = !!(u.fronts && u.fronts.length);
  const raw = stored ? u.fronts! : defaultFronts(u);
  const h = plinthHeight(u);
  // A stored bank was drawn against the unit's full height, so it is rebuilt above the plinth. A default bank is
  // already built there and exact, and rebuilding it would only scale it again.
  if (!h || !stored) return raw;
  /**
   * Rebuild the bank above the plinth instead of scaling it. Scaling by (height - plinth) / height multiplied the gaps
   * too, so a 900 unit's leaf came out 815.44 instead of 815 and every leaf on every sheet carried a fraction of a
   * millimetre. The top of the bank stays where it is; the bottom moves up by the plinth; the height that is left is
   * shared out exactly. The bank's own span is used, not the unit's, so an explicit layout that does not reach the top
   * edge keeps its shape.
   */
  const minY = Math.min(...raw.map(f => f.y));
  const maxY = Math.max(...raw.map(f => f.y + f.height));
  // A bank that already reaches both edges is fitted to the opening exactly, so the pieces plus their gaps ARE the
  // opening: the raw layout carries its own residue (a drawer bank came out 0.67 mm over on a 900 unit) and that
  // residue has no business on a cutting list. A bank that deliberately stops short keeps its own shape and only
  // moves up by the plinth.
  const full = Math.abs(minY - FRONT_GAP) <= FRONT_TOL && Math.abs(maxY - (u.height - FRONT_GAP)) <= FRONT_TOL;
  if (!full) return raw.map(f => ({ ...f, y: f.y + h }));
  const target = u.height - h - FRONT_GAP * 2;
  const ratio = target / (maxY - minY);
  return raw.map(f => ({ ...f, y: h + FRONT_GAP + (f.y - minY) * ratio, height: f.height * ratio }));
}

export interface FrontProblem {
  code: 'WIDTH' | 'OVERLAP' | 'HEIGHT' | 'OUTSIDE';
  message: string;
  value: number;
}


/**
 * Whether this unit's leaves are drawn at all.
 *
 * One answer for the whole app: an open bay (a niche, an open basket column, an open shelf column) has no front, and
 * the 3D, the elevation and the cut list all have to say so together. They did not: the 3D dropped the doors and the
 * cut list still cut two full leaves, so the workshop cut a door that is not on the drawing.
 */
export function frontsAreDrawn(u: Unit): boolean {
  if (u.panel) return false;
  if (u.niche || u.baskets?.open || u.openShelves) return false;
  return true;
}

/** Every way a front layout can disagree with its unit, with the exact millimetres. */
export function frontProblems(u: Unit): FrontProblem[] {
  const fronts = frontsOf(u);
  const out: FrontProblem[] = [];
  const span = frontSpan(u);
  // The height the fronts fill, from the one source: not a proportion of the unit's height, which carried the fraction.
  const usable = frontOpening(u);
  const top = u.height - FRONT_GAP;
  const totalW = fronts.reduce((sum, f) => sum + f.width, 0);
  // widths across the unit (only meaningful for a full-height bank; leaves and drawers are compared separately)
  const leafRow = fronts.filter((f) => isSinkUnit(u) ? f.kind === 'leaf' : f.kind !== 'drawer');
  if (leafRow.length) {
    // Leaves that stack on the same width are one width, not two. A bi-fold flap is drawn as an upper and a lower
    // leaf, each the full front, one above the other: adding their widths accused every flap of being a whole leaf
    // too wide. Distinct x-intervals are what crosses the opening; leaves side by side each add their own.
    const columns = new Map<string, number>();
    for (const f of leafRow) {
      const key = `${Math.round(f.x * 10)}:${Math.round(f.width * 10)}`;
      columns.set(key, f.width);
    }
    const leafTotal = [...columns.values()].reduce((a, b) => a + b, 0);
    // A sink unit's leaves are separated by one reveal each and take none at the edges, so the reveal owed is
    // one per gap between leaves — zero for a single leaf. Charging a flat FRONT_GAP accused a one-leaf sink of
    // being 2 mm wide of an opening it fills exactly. A leaf larger than its opening still fails.
    // Every row of leaves owes one reveal per gap between them, sink or not: with the split fixed, n leaves take the
    // span less n-1 reveals. Charging only the sink unit's rows accused every ordinary two-door cabinet of being
    // 2.5 mm narrow of an opening it fills exactly.
    const owed = FRONT_GAP * Math.max(0, columns.size - 1);
    // A stored width list that does not add up is not drawn (the computed split is), but it is still WRONG and the
    // workshop has to hear it: the check reads the stored array, not the fallback.
    const stored = u.leafWidths;
    const storedSum = stored && stored.length === columns.size ? stored.reduce((a, b) => a + b, 0) : null;
    const reported = storedSum ?? leafTotal;
    const reportedOwed = storedSum === null ? owed : FRONT_GAP * Math.max(0, stored!.length - 1);
    if (Math.abs(reported - span + reportedOwed) > FRONT_TOL) {
      out.push({ code: 'WIDTH', message: `الضلف بعرض ${reported.toFixed(1)} مم والفتحة ${span.toFixed(1)} مم`, value: reported - span });
    }
  }
  const drawerFronts = fronts.filter((f) => f.kind === 'drawer');
  // The drawers in a stack have a gap between them like every other pair of fronts, so the band they fill is their
  // heights PLUS those gaps. Comparing the bare sum accused a correct three-drawer stack of being 5 mm short.
  const drawerTotal = drawerFronts.reduce((sum, f) => sum + f.height, 0) + Math.max(0, drawerFronts.length - 1) * FRONT_GAP;
  const hasLeaves = fronts.some((f) => f.kind === 'leaf' || f.kind === 'panel');
  // A full drawer bank has to fill the front on its own. A unit with doors above the drawers does not: the
  // drawers take their band and the doors take the rest, so comparing the drawers with the whole front was a
  // warning on every ordinary drawer-under-doors unit — his sink and his cleaner's tall unit among them.
  if (drawerTotal > 0 && !hasLeaves && Math.abs(drawerTotal - usable) > FRONT_TOL) {
    out.push({ code: 'HEIGHT', message: `الأدراج ${drawerTotal.toFixed(1)} مم والارتفاع ${usable.toFixed(1)} مم`, value: drawerTotal - usable });
  }
  // Whatever the mix, the fronts together have to reach from the bottom gap to the top of the unit.
  if (fronts.length) {
    const low = Math.min(...fronts.map((f) => f.y));
    const high = Math.max(...fronts.map((f) => f.y + f.height));
    // The bottom of the front is the top of the plinth, not the floor.
    const baseY = plinthHeight(u) + FRONT_GAP;
    if (low > baseY + FRONT_TOL || high < top - FRONT_TOL) {
      out.push({ code: 'HEIGHT', message: `الواجهة من ${low.toFixed(1)} لـ ${high.toFixed(1)} مم في ارتفاع ${usable.toFixed(1)} مم`, value: high - top });
    }
  }
  for (let i = 0; i < fronts.length; i++) {
    const a = fronts[i]!;
    if (a.x < FRONT_GAP - FRONT_TOL || a.y < FRONT_GAP - FRONT_TOL || a.x + a.width > FRONT_GAP + span + FRONT_TOL || a.y + a.height > top + FRONT_TOL) {
      out.push({ code: 'OUTSIDE', message: `الضلفة ${i + 1} عند ${a.x.toFixed(0)}،${a.y.toFixed(0)} بمقاس ${a.width.toFixed(0)}×${a.height.toFixed(0)} طالعة برة الوحدة`, value: 0 });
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
