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
  /** The unit width the check accepts, mm. The narrower of the study's two numbers — see `specWidthMm`. */
  unitWidthMm: { min: number; max: number };
  /**
   * The width the study prints in its size field, when that differs from what the app accepts. HK carries both: the
   * size field says 300-1000, the usage sentence says 45-100 cm. The check takes the narrower 450, because a
   * mechanism sold for a narrower range that reaches the workshop is a wrong part sold; the message prints both
   * numbers so the conflict is his to see.
   */
  specWidthMm?: { min: number; max: number };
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
    unitWidthMm: { min: 450, max: 1000 },
    specWidthMm: { min: 300, max: 1000 },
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
  return `${m.ar} (${m.catalogue}) مش بينفع للوحدة دي: العرض لازم ${m.unitWidthMm.min}–${m.unitWidthMm.max} مم، والوحدة دي ${Math.round(widthMm)} مم.${swap}${specNote(m)} المصدر: دراسة جاست توب.`;
}

/** The study's other width number, printed beside the one the check uses, so the conflict is his to see. */
function specNote(m: LiftMechanism): string {
  if (!m.specWidthMm) return '';
  return ` (خانة المقاس في الدراسة بتقول ${m.specWidthMm.min}–${m.specWidthMm.max} مم.)`;
}

export interface FlapAdvice {
  /** The mechanism the study's rule picks for this width, or null when neither covers it. */
  code: LiftCode | null;
  /** The flap's own face area, m², to two decimals — what the leaf's weight is made of. */
  areaM2: number;
  /** One line for the unit card: the mechanism, its range and load, and the flap's area. */
  text: string;
}

/**
 * What the flap on this unit will hang on, in one line he can read on the card: the mechanism the study's rule picks
 * for this width with its range and load, and the flap's own area in square metres.
 */
export function flapAdvice(widthMm: number, heightMm: number): FlapAdvice {
  const m = liftMechanismFor(widthMm);
  const areaM2 = Math.round((Math.max(0, widthMm) / 1000) * (Math.max(0, heightMm) / 1000) * 100) / 100;
  const area = `مساحة القلاب ${areaM2.toFixed(2)} م².`;
  if (!m) {
    return {
      code: null,
      areaM2,
      text: `مفيش ميكانيزم من الدراسة بيغطي العرض ده: HK ${LIFT_MECHANISMS.HK.unitWidthMm.min}–${LIFT_MECHANISMS.HK.unitWidthMm.max}${specNote(LIFT_MECHANISMS.HK)} وHL ${LIFT_MECHANISMS.HL.unitWidthMm.min}–${LIFT_MECHANISMS.HL.unitWidthMm.max} مم. ${area}`,
    };
  }
  return {
    code: m.code,
    areaM2,
    text: `${m.ar} (${m.catalogue}) — وحدة ${m.unitWidthMm.min}–${m.unitWidthMm.max} مم${specNote(m)} · ضلفة ${m.loadKg.min}–${m.loadKg.max} كجم. ${area}`,
  };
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
