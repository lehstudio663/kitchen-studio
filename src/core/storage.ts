import { applianceKindOf } from './applianceNames';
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
 *
 * Cabinets and appliances are TWO numbers, never one. A fridge standing in a 700 gap is not 748 litres of cabinet the
 * client is buying, and a hood has no carcass at all: 39% of the first total was appliances. The cabinet figure is the one
 * that answers «قد إيه تخزين؟»; the appliance figure is what stands in the room, named one by one. A sink unit is a
 * cabinet — the bowl sits on top of it.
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

/** True for a unit that is a bought appliance standing in the run rather than a cabinet. A sink unit is a cabinet. */
export const isApplianceUnit = (u: Unit): boolean => {
  const kind = applianceKindOf(u);
  return kind !== null && kind !== 'sink' && kind !== 'duct' && kind !== 'hood';
};

/** Whether this unit is storage the client is buying: a cabinet, not an appliance, and one that is drawn with fronts. */
export const countsAsCabinet = (u: Unit): boolean =>
  u.shape !== 'corner' && !u.panel && frontsAreDrawn(u) && frontsOf(u).length > 0 && !isApplianceUnit(u);

export function storageOf(p: Project): UnitStorage[] {
  const out: UnitStorage[] = [];
  for (const u of p.units) {
    if (u.shape === 'corner' || u.panel || !frontsAreDrawn(u)) continue;
    // An appliance is not storage, and a hood has no carcass at all.
    if (isApplianceUnit(u)) continue;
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

/** The cabinets' storage, in litres: the number that answers «قد إيه تخزين؟». */
export function totalLitres(p: Project): number {
  return storageOf(p).reduce((s, u) => s + u.litres, 0);
}

/**
 * What stands in the room, in litres, one line per appliance — a separate figure that is never added to the cabinets'.
 * Measured on the same inside rule so the two numbers can be read side by side, and named so a client can see which is
 * which: «تلاجة 748» is a fridge, not a cupboard.
 */
export function applianceVolumes(p: Project): UnitStorage[] {
  const out: UnitStorage[] = [];
  for (const u of p.units) {
    if (u.shape !== 'straight' || u.panel) continue;
    const kind = applianceKindOf(u);
    // A hood has no carcass and holds nothing: it is not storage and it is not a box either.
    if (!kind || kind === 'sink' || kind === 'duct' || kind === 'hood') continue;
    const t = board(u);
    const w = Math.max(0, u.width - 2 * t);
    const d = innerDepthOf(u);
    const h = Math.max(0, u.height - 2 * t);
    if (w <= 0 || d <= 0 || h <= 0) continue;
    out.push({ unitId: u.id, name: u.name, litres: Math.round(w * d * h * LITRES_PER_MM3), parts: [] });
  }
  return out;
}

/** The appliances' total, in litres — reported beside the cabinets', never as part of it. */
export function totalApplianceLitres(p: Project): number {
  return applianceVolumes(p).reduce((s, u) => s + u.litres, 0);
}
