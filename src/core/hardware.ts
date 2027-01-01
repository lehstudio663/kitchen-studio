/**
 * What a front hangs on and what a drawer runs on.
 *
 * The bars and the panes are cut from the section; the hardware is ordered from the same leaf sizes. The counts are
 * the trade's own rule of thumb, not a guess, and the rule is the one `hingeCount` below implements: two hinges on any
 * leaf up to 900 mm of height, one more for every 500 mm above that, and never fewer than two — a single hinge on a
 * door is a door that drops. (This comment used to say «one hinge per 600 mm up to 900», which is not what the code
 * does and not what a workshop does.) A drawer front is one pair of runners, and a wall unit is two brackets.
 */
import { liftHardwareRow } from './liftMechanisms';

export interface HardwareRow {
  item: string;
  spec: string;
  count: number;
}

/** Hinges on a leaf of this height, mm. Two is the floor: one hinge is a door that drops. */
export function hingeCount(leafHeightMm: number): number {
  if (leafHeightMm <= 900) return 2;
  if (leafHeightMm <= 1400) return 3;
  if (leafHeightMm <= 1900) return 4;
  return 5;
}

/** Where the hinges sit, as heights above the leaf's bottom edge, mm. Top and bottom are set in 80 mm. */
export function hingeHeights(leafHeightMm: number, count = hingeCount(leafHeightMm)): number[] {
  const inset = Math.min(80, leafHeightMm / 4);
  if (count <= 1) return [leafHeightMm / 2];
  const first = inset;
  const last = leafHeightMm - inset;
  if (count === 2) return [first, last];
  const step = (last - first) / (count - 1);
  return Array.from({ length: count }, (_, i) => first + step * i);
}

/**
 * A corner's own mechanism, when the wall's list carries one: the bi-fold hinge that joins the two leaves, the
 * wide-angle hinge the carcass leaf hangs on, the swivel arm of a Le Mans or a Magic Corner, and the post a carousel
 * turns on. Without these the drawing shows a folding door and the list orders hinges for a flat one.
 */
import { DRAWER_BOXES, type DrawerBoxId } from './drawerBoxes';

export type CornerHardware = 'bifold' | 'wide-angle' | 'swivel' | 'carousel';

export interface HardwareFront {
  kind: 'leaf' | 'drawer';
  /** The unit this front belongs to. Brackets are counted per UNIT, not per front: a two-door wall unit hangs on two. */
  unit?: string;
  height: number;
  elevation: number;
  flap: boolean;
  /** The flap's mechanism, when it has one. Left out is his own: a lift-up flap with a pair of stays. */
  flapMechanism?: 'lift' | 'stay' | 'biFold' | 'HK' | 'HL';
  /** Corner mechanisms only: this front is hung on, or carries, one of these. */
  hardware?: CornerHardware;
  /** The drawer box this front runs on, when the unit names one. Absent is the app's plain slide line. */
  drawerBox?: DrawerBoxId;
}

/** The hardware for one wall's fronts, counted. */
export function hardwareRows(fronts: HardwareFront[], wallUnitsOnWall?: number): HardwareRow[] {
  const plain = fronts.filter((f) => !f.hardware);
  const leaves = plain.filter((f) => f.kind === 'leaf');
  const drawers = plain.filter((f) => f.kind === 'drawer');
  const hinges = leaves.reduce((a, f) => a + hingeCount(f.height), 0);
  const out: HardwareRow[] = [];
  const bifold = fronts.filter((f) => f.hardware === 'bifold');
  const wide = fronts.filter((f) => f.hardware === 'wide-angle');
  if (bifold.length) {
    out.push({ item: 'مفصلة طيّة', spec: '٦٠° بين الضلفتين — الطيّة الأول وبعدها اللف', count: bifold.reduce((a, f) => a + hingeCount(f.height), 0) });
  }
  if (wide.length) {
    out.push({ item: 'مفصلة واسعة', spec: '١٥٥/١٧٠° للضلفة المتوصلة بالجسم', count: wide.reduce((a, f) => a + hingeCount(f.height), 0) });
  }
  const swivel = fronts.filter((f) => f.hardware === 'swivel').length;
  if (swivel) out.push({ item: 'دراع لف', spec: 'طقم لو مانس / ماجيك كورنر', count: swivel });
  const carousel = fronts.filter((f) => f.hardware === 'carousel').length;
  if (carousel) out.push({ item: 'عمود كاروسيل', spec: 'عمود وقاعدة دوران', count: carousel });
  if (hinges) out.push({ item: 'مفصلة', spec: '٢ لكل ضلفة لحد ٩٠٠ مم · +١ كل ٥٠٠ مم · على ٨٠ مم من الحرف', count: hinges });
  // A drawer that names its box is ordered by that box: the study's own code, its load and its length. A drawer that
  // names none keeps the app's plain slide line, so a file written before the boxes existed reads as it always did.
  if (drawers.length) {
    const plainDrawers = drawers.filter((f) => !f.drawerBox).length;
    for (const box of DRAWER_BOXES) {
      const count = drawers.filter((f) => f.drawerBox === box.id).length;
      if (!count) continue;
      out.push({ item: box.nameAr, spec: `${box.code} · تحميل ${box.loadKg} كجم · ${box.noteAr}`, count });
    }
    if (plainDrawers) out.push({ item: 'مجرى درج', spec: 'زوج لكل درج', count: plainDrawers });
  }
  // Brackets are per UNIT, not per front. Counting fronts hung a two-door wall unit on four brackets: the owner's
  // kitchen came to 84 where the practice is two per unit, and the two numbers were never the same quantity.
  const wallUnitIds = new Set<string>();
  fronts.forEach((f, i) => { if (f.elevation > 0) wallUnitIds.add(f.unit ?? `front-${i}`); });
  const wallUnits = wallUnitsOnWall ?? wallUnitIds.size;
  if (wallUnits) out.push({ item: 'كابولي', spec: 'اتنين لكل وحدة معلقة', count: wallUnits * 2 });
  // A flap is held by a stay, and the mechanism he picked decides which one is ordered. His own design is a lift-up
  // flap on a pair of stays; a single Lift-Up Stay is one per leaf; a bi-fold carries a pair on the upper leaf.
  const liftFlaps = leaves.filter((f) => f.flap && (f.flapMechanism ?? 'lift') === 'lift').length;
  const stayFlaps = leaves.filter((f) => f.flap && f.flapMechanism === 'stay').length;
  const biFoldFlaps = leaves.filter((f) => f.flap && f.flapMechanism === 'biFold').length;
  if (liftFlaps) out.push({ item: 'مسند قلاب', spec: 'زوج لكل قلاب', count: liftFlaps * 2 });
  if (stayFlaps) out.push({ item: 'Lift-Up Stay', spec: 'واحد لكل ضلفة قلاب', count: stayFlaps });
  if (biFoldFlaps) out.push({ item: 'مسند قلاب مزدوج', spec: 'زوج لكل قلاب bi-fold', count: biFoldFlaps });
  // HK and HL are a named mechanism, one per flap: the study sells it as a single arm that folds the leaf in two. The
  // row carries the catalogue code and the study's own width and weight, so the workshop orders the right one.
  // A flap on HK or HL is always two leaves (fronts2), so the leaves are halved back into flaps: one mechanism holds
  // one flap, and ordering two for a single flap is a part he pays for and never fits.
  for (const code of ['HK', 'HL'] as const) {
    const leafCount = leaves.filter((f) => f.flap && f.flapMechanism === code).length;
    if (leafCount) out.push(liftHardwareRow(code, Math.ceil(leafCount / 2)));
  }
  return out;
}
