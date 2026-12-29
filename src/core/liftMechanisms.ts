/**
 * The two bi-fold lift mechanisms the supplier actually sells, with the supplier's own numbers.
 *
 * Both rows come from the Just Top study (109 rows, justtopmena.com) — HK is catalogue JT217 and HL is JT216. A
 * bi-fold flap has two leaves that fold once as it rises, and which mechanism holds it is decided by the unit's
 * width, not by taste: the study's own rule is HL for 380-600 mm and HK for anything wider, and HK stops at 1000 mm.
 * Outside those ranges nothing on this list fits, and the app says so with the study's number instead of drawing a
 * flap that will not hold.
 *
 * What is NOT here: the door's weight is not computed. The study prints a 2-11 kg leaf in three classes but not where
 * the class boundaries fall, and the app carries no board density, so the class is the workshop's to pick against the
 * leaf it is actually making. The range is printed on the hardware line so it can be checked.
 */
export type LiftCode = 'HK' | 'HL';

export interface LiftMechanism {
  code: LiftCode;
  /** The supplier's catalogue code, exactly as the study prints it. */
  catalogue: string;
  ar: string;
  /** The unit width it fits, mm — the study's `size_or_spec`. */
  unitWidthMm: { min: number; max: number };
  /** The leaf weight the mechanism is sold for, kg. Three classes; the study does not print where they split. */
  loadKg: { min: number; max: number; classes: number };
  /** The mechanism body, mm: length x height x depth. */
  bodyMm: { length: number; height: number; depth: number };
  /** How far the arm travels, degrees, when the study prints it. */
  travelDeg: { from: number; to: number } | null;
  source: string;
}

export const LIFT_MECHANISMS: Record<LiftCode, LiftMechanism> = {
  HK: {
    code: 'HK',
    catalogue: 'JT217 · 273686',
    ar: 'ميكانيزم قلاب HK',
    unitWidthMm: { min: 300, max: 1000 },
    loadKg: { min: 2, max: 11, classes: 3 },
    bodyMm: { length: 370, height: 275, depth: 140 },
    travelDeg: { from: -5, to: 45 },
    source: 'https://www.justtopmena.com/product_273686.html',
  },
  HL: {
    code: 'HL',
    catalogue: 'JT216 · 273684',
    ar: 'ميكانيزم قلاب HL',
    unitWidthMm: { min: 380, max: 600 },
    loadKg: { min: 2, max: 11, classes: 3 },
    bodyMm: { length: 350, height: 275, depth: 140 },
    travelDeg: null,
    source: 'https://www.justtopmena.com/product_273684.html',
  },
};

/** Half a millimetre, for a width the plan split into fractions — not a millimetre of real slack. */
const inside = (m: LiftMechanism, widthMm: number): boolean =>
  widthMm >= m.unitWidthMm.min - 0.5 && widthMm <= m.unitWidthMm.max + 0.5;

/**
 * The mechanism that fits this unit width, by the study's own rule: HL for 380-600, HK for anything wider it covers.
 * `null` when neither fits — a 250 mm upper or a 1200 mm one is outside both, and the app then names no mechanism
 * rather than ordering one that will not hold.
 */
export function liftMechanismFor(widthMm: number): LiftMechanism | null {
  if (inside(LIFT_MECHANISMS.HL, widthMm)) return LIFT_MECHANISMS.HL;
  if (inside(LIFT_MECHANISMS.HK, widthMm)) return LIFT_MECHANISMS.HK;
  return null;
}

/**
 * Why this mechanism will not hold this unit, in the words he can act on, or null when it fits. The message carries
 * the study's own width range and the catalogue code, so the number can be checked against the study.
 */
export function liftProblem(code: LiftCode, widthMm: number): string | null {
  const m = LIFT_MECHANISMS[code];
  if (inside(m, widthMm)) return null;
  const other = liftMechanismFor(widthMm);
  const swap = other && other.code !== code ? ` اللي بيغطي العرض ده ${other.ar} (${other.catalogue}).` : '';
  return `${m.ar} (${m.catalogue}) مش بينفع للوحدة دي: العرض لازم ${m.unitWidthMm.min}–${m.unitWidthMm.max} مم، والوحدة دي ${Math.round(widthMm)} مم.${swap} المصدر: دراسة جاست توب.`;
}

/** The mechanism's own line on the hardware list: one per flap, with the study's numbers on it. */
export function liftHardwareRow(code: LiftCode, count: number): { item: string; spec: string; count: number } {
  const m = LIFT_MECHANISMS[code];
  const body = `${m.bodyMm.length}×${m.bodyMm.height}×${m.bodyMm.depth}`;
  const travel = m.travelDeg ? ` · شغل ${m.travelDeg.from}…${m.travelDeg.to}°` : '';
  return {
    item: m.ar,
    spec: `${m.catalogue} · وحدة ${m.unitWidthMm.min}–${m.unitWidthMm.max} مم · ضلفة ${m.loadKg.min}–${m.loadKg.max} كجم · جسم ${body}${travel}`,
    count,
  };
}
