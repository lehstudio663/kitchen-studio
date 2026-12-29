import { frontsAreDrawn, frontsOf } from './fronts2';
import { innerDepthOf } from './drawerBoxes';
import type { Project, Unit } from './types';

/**
 * «سعة التخزين: لتر لكل درج/خزانة + إجمالي» — what a client is actually buying when he pays for a kitchen.
 *
 * The number is the INSIDE of the cabinet: the unit's clear width less a board at each end, its inner depth (the carcass
 * depth less the door the app already subtracts for a drawer box), and the clear height of each compartment less a board
 * top and bottom. The board is the app's own `panelThickness`, 18 mm, the same one the drawer box is cut to. Nothing here
 * is a manufacturer's litre rating: a rating measures a box's own walls, this measures the hole the box goes in, so it
 * reads a little larger — and it says so, because a number a client checks against a brochure has to be explained.
 */

const LITRES_PER_MM3 = 1e-6;
/** The board the cabinet is built from, unless the unit names its own. */
const board = (u: Unit): number => (u as { panelThickness?: number }).panelThickness ?? 18;

export interface UnitStorage {
  unitId: string;
  name: string;
  litres: number;
  /** What the litres are made of: one line per compartment, for the schedule. */
  parts: Array<{ what: string; litres: number }>;
}

export function storageOf(p: Project): UnitStorage[] {
  const out: UnitStorage[] = [];
  for (const u of p.units) {
    if (u.shape === 'corner' || u.panel || !frontsAreDrawn(u)) continue;
    const t = board(u);
    const d = innerDepthOf(u);
    if (u.width <= 2 * t || d <= 0) continue;
    const parts: Array<{ what: string; litres: number }> = [];
    for (const f of frontsOf(u)) {
      // Each compartment is measured on its OWN width. Using the unit's width for every front counted two doors side by
      // side as two full cabinets: a 600 base read 460 L instead of the 239 L it holds.
      const w = Math.max(0, f.width - 2 * t);
      const clear = Math.max(0, f.height - 2 * t);
      if (w <= 0) continue;
      const litres = (w * d * clear) * LITRES_PER_MM3;
      if (litres <= 0) continue;
      parts.push({ what: `${f.kind === 'drawer' ? 'درج' : 'ضلفة'} ${Math.round(f.width)}×${Math.round(f.height)}`, litres: Math.round(litres) });
    }
    if (!parts.length) continue;
    out.push({ unitId: u.id, name: u.name, litres: parts.reduce((s, x) => s + x.litres, 0), parts });
  }
  return out;
}

/** The whole kitchen's storage, in litres. */
export function totalLitres(p: Project): number {
  return storageOf(p).reduce((s, u) => s + u.litres, 0);
}
