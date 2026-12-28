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

/** The hardware for one wall's fronts, counted. */
export function hardwareRows(fronts: Array<{ kind: 'leaf' | 'drawer'; height: number; elevation: number; flap: boolean }>): HardwareRow[] {
  const leaves = fronts.filter((f) => f.kind === 'leaf');
  const drawers = fronts.filter((f) => f.kind === 'drawer');
  const hinges = leaves.reduce((a, f) => a + hingeCount(f.height), 0);
  const out: HardwareRow[] = [];
  if (hinges) out.push({ item: 'مفصلة', spec: '٢ لكل ضلفة لحد ٩٠٠ مم · +١ كل ٥٠٠ مم · على ٨٠ مم من الحرف', count: hinges });
  if (drawers.length) out.push({ item: 'مجرى درج', spec: 'زوج لكل درج', count: drawers.length });
  const wallUnits = fronts.filter((f) => f.elevation > 0).length;
  if (wallUnits) out.push({ item: 'كابولي', spec: 'اتنين لكل وحدة معلقة', count: wallUnits * 2 });
  const flaps = leaves.filter((f) => f.flap).length;
  if (flaps) out.push({ item: 'مسند قلاب', spec: 'زوج لكل قلاب', count: flaps * 2 });
  return out;
}
