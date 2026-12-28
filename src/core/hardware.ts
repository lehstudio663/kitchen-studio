/**
 * What a front hangs on and what a drawer runs on.
 *
 * The bars and the panes are cut from the section; the hardware is ordered from the same leaf sizes. The counts are
 * the trade's own rule of thumb, not a guess: a leaf gets one hinge per 600 mm of height up to 900, one more for
 * every 500 mm above that, and never fewer than two — a single hinge on a door is a door that drops. A drawer front
 * is one pair of runners, and a wall unit is two brackets.
 */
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
export type CornerHardware = 'bifold' | 'wide-angle' | 'swivel' | 'carousel';

export interface HardwareFront {
  kind: 'leaf' | 'drawer';
  height: number;
  elevation: number;
  flap: boolean;
  /** Corner mechanisms only: this front is hung on, or carries, one of these. */
  hardware?: CornerHardware;
}

/** The hardware for one wall's fronts, counted. */
export function hardwareRows(fronts: HardwareFront[]): HardwareRow[] {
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
  if (drawers.length) out.push({ item: 'مجرى درج', spec: 'زوج لكل درج', count: drawers.length });
  const wallUnits = fronts.filter((f) => f.elevation > 0).length;
  if (wallUnits) out.push({ item: 'كابولي', spec: 'اتنين لكل وحدة معلقة', count: wallUnits * 2 });
  const flaps = leaves.filter((f) => f.flap).length;
  if (flaps) out.push({ item: 'مسند قلاب', spec: 'زوج لكل قلاب', count: flaps * 2 });
  return out;
}
