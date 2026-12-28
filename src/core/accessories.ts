import raw from './accessories.data.json' with { type: 'json' };

/**
 * The accessories catalogue, as the supplier's report has it.
 *
 * Every item is stored with the eighteen fields the owner asked for, unchanged, and every item carries its own
 * status. Twenty-nine of the fifty-six are marked «مش متأكد»: the motion is known, the numbers are not. Those are in
 * the catalogue so the list is complete and so nobody types them again, and they are DISABLED: no width, no load and
 * no price is invented for them, they never enter a count, a bill of materials or a quote, and the app says why on
 * the row. A number that came from nowhere in a kitchen design is a wrong kitchen, not a missing one.
 */

/** The motions the 3D has to be able to play. One item has exactly one. */
export type MotionType =
  | 'hinged_door'
  | 'push_touch_hinged'
  | 'hinged_fold'
  | 'hinged_swivel'
  | 'bi_fold_lift'
  | 'lift_up_stay'
  | 'lift_up_arc'
  | 'vertical_lift'
  | 'vertical_lower'
  | 'gas_spring_stay'
  | 'pull_out_linear'
  | 'pull_out_then_lower'
  | 'diagonal_down_forward'
  | 'rotate_in_place'
  | 'swing_out_rotate'
  | 'static';

export const MOTION_TYPES: readonly MotionType[] = [
  'hinged_door', 'push_touch_hinged', 'hinged_fold', 'hinged_swivel', 'bi_fold_lift', 'lift_up_stay',
  'lift_up_arc', 'vertical_lift', 'vertical_lower', 'gas_spring_stay', 'pull_out_linear', 'pull_out_then_lower',
  'diagonal_down_forward', 'rotate_in_place', 'swing_out_rotate', 'static',
];

/** What the supplier's own report says about a row. Only «مؤكد» may be used in a design. */
export type AccessoryStatus = 'مؤكد' | 'مش متأكد';

/** A range the report gives as {min,max}, a single number, or nothing at all. */
export type Size = number | { min: number; max: number } | null;

export interface Accessory {
  id: number;
  family: string;
  name: string;
  code: string | null;
  motionType: MotionType;
  motion: string;
  unitTypes: string[];
  minCabinetWidthMm: Size;
  cabinetHeightMm: Size;
  cabinetDepthMm: Size;
  clearance: string | null;
  loadKg: string | number | null;
  sizes: string | null;
  source: string | null;
  status: AccessoryStatus;
  evidence: string | null;
  /** The Egyptian price as the report writes it: «1100» or a range «420-535». Kept as written, never rounded. */
  priceEgp: string | null;
  notes: string | null;
}

export const ACCESSORIES: readonly Accessory[] = raw as unknown as Accessory[];

/** The rows a design may use. The unconfirmed ones are catalogued and switched off. */
export const confirmedAccessories = (): Accessory[] => ACCESSORIES.filter((a) => a.status === 'مؤكد');

/** The rows still waiting on a number from him. Shown, never counted. */
export const pendingAccessories = (): Accessory[] => ACCESSORIES.filter((a) => a.status !== 'مؤكد');

/** A row is usable in a design only when it is confirmed. Everything that builds, counts or quotes asks here. */
export const isUsable = (a: Accessory): boolean => a.status === 'مؤكد';

/** The families in the order the report lists them, each with its rows. */
export function byFamily(list: readonly Accessory[] = ACCESSORIES): Array<{ family: string; items: Accessory[] }> {
  const order: string[] = [];
  const map = new Map<string, Accessory[]>();
  for (const a of list) {
    if (!map.has(a.family)) { map.set(a.family, []); order.push(a.family); }
    map.get(a.family)!.push(a);
  }
  return order.map((family) => ({ family, items: map.get(family)! }));
}

/** What the catalogue holds, for the line at the top of the list and for the report. */
export function catalogueSummary(): { total: number; usable: number; pending: number; priced: number; withWidth: number } {
  return {
    total: ACCESSORIES.length,
    usable: confirmedAccessories().length,
    pending: pendingAccessories().length,
    priced: ACCESSORIES.filter((a) => priceRange(a) !== null).length,
    withWidth: ACCESSORIES.filter((a) => a.minCabinetWidthMm !== null).length,
  };
}

/**
 * The Egyptian price of a row, in pounds, as a range.
 *
 * The report writes «1100» or «420-535»; a range is a range, not an average, and nothing here invents the number in
 * between. Null when the row carries no price.
 */
export function priceRange(a: Accessory): { min: number; max: number } | null {
  const v = (a.priceEgp ?? '').trim();
  if (!v) return null;
  const m = /^(\d+)\s*[-–]\s*(\d+)$/.exec(v);
  if (m) return { min: Number(m[1]), max: Number(m[2]) };
  const one = /^\d+$/.exec(v);
  return one ? { min: Number(v), max: Number(v) } : null;
}

/** The narrowest and widest unit a confirmed accessory accepts, mm. Null when the report gives no width. */
export function widthRange(a: Accessory): { min: number; max: number } | null {
  if (!isUsable(a)) return null;
  const v = a.minCabinetWidthMm;
  if (v === null) return null;
  return typeof v === 'number' ? { min: v, max: v } : v;
}

/** A one-line label for a size field: a number, a range, or a dash. Never a guess. */
export const sizeLabel = (v: Size): string => {
  if (v === null) return '—';
  return typeof v === 'number' ? String(v) : `${v.min}–${v.max}`;
};
