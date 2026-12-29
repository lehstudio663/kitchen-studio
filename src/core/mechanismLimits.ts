/**
 * What the supplier's own catalogue says a mechanism will fit.
 *
 * These are published numbers with a page number each, taken from the 324-page catalogue report, not from a rule of
 * thumb. A mechanism outside its range is not a design choice: the flap will not hold, the tray will not turn, and
 * the kitchen comes back. So the app refuses it and says which number is out and what the catalogue allows.
 *
 * Nothing here is inferred. A row whose range the catalogue does not publish carries no bound, and the app then says
 * nothing about that side instead of guessing one.
 */
export interface MechanismLimit {
  /** The catalogue code, exactly as the supplier prints it. */
  code: string;
  /** The name on the row, in Arabic, as a workshop would say it. */
  ar: string;
  /** The page of the catalogue the numbers come from. */
  page: number;
  /** The unit width it fits, mm. `null`: the catalogue gives no width. */
  widthMm: { min: number; max: number } | { exact: number } | null;
  /** The unit height it fits, mm. */
  heightMm: { min: number; max: number } | null;
  /** The least clear inside depth it needs, mm. */
  minDepthMm: number | null;
}

export const MECHANISM_LIMITS: readonly MechanismLimit[] = [
  { code: 'JT25', ar: 'قلاب باب بيطبق', page: 95, widthMm: { min: 400, max: 1200 }, heightMm: { min: 600, max: 1300 }, minDepthMm: 220 },
  { code: 'JT26', ar: 'قلاب باب بيطبق قابل للضبط', page: 94, widthMm: { min: 600, max: 1000 }, heightMm: { min: 700, max: 1300 }, minDepthMm: null },
  { code: 'JT33', ar: 'بستم قوي فتح بالدفع', page: 102, widthMm: { min: 0, max: 1000 }, heightMm: { min: 350, max: 700 }, minDepthMm: 261 },
  { code: 'JT34', ar: 'بستم ستوب حر رفيع', page: 103, widthMm: { min: 300, max: 1800 }, heightMm: null, minDepthMm: null },
  { code: 'JT130AL900', ar: 'سلة ركنة دوارة', page: 108, widthMm: { exact: 900 }, heightMm: { min: 600, max: 750 }, minDepthMm: null },
  { code: 'JT56AL', ar: 'سلة مرتبطة', page: 112, widthMm: { min: 900, max: 1000 }, heightMm: null, minDepthMm: 500 },
  { code: 'JTU43AL-B', ar: 'سلة دوارة', page: 132, widthMm: { min: 564, max: 564 }, heightMm: null, minDepthMm: 500 },
  { code: 'JTT39AL', ar: 'سلة رفع كهربائية', page: 208, widthMm: { min: 500, max: 600 }, heightMm: null, minDepthMm: null },
  { code: 'S218', ar: 'دولاب علوي بلمس كهربائي', page: 222, widthMm: { min: 1310, max: 1620 }, heightMm: null, minDepthMm: null },
];

export const mechanismLimit = (code: string): MechanismLimit | undefined =>
  MECHANISM_LIMITS.find((m) => m.code === code);

const num = (n: number): string => String(Math.round(n));

/** A width the catalogue prints as a single size, as it prints it. */
const widthOk = (w: { min: number; max: number } | { exact: number }, mm: number): boolean =>
  'exact' in w ? Math.abs(mm - w.exact) <= 1 : mm >= w.min - 1 && mm <= w.max + 1;

/**
 * Why this mechanism will not fit this opening, in the words he can act on, or null when it fits.
 *
 * The message carries the catalogue's own range and its page, so the number can be checked against the book rather
 * than taken from the app.
 */
export function mechanismProblem(
  code: string,
  dims: { widthMm: number; heightMm: number; depthMm?: number },
): string | null {
  const m = mechanismLimit(code);
  if (!m) return null;
  const out: string[] = [];
  if (m.widthMm && !widthOk(m.widthMm, dims.widthMm)) {
    out.push('exact' in m.widthMm
      ? `الوحدة لازم تكون ${num(m.widthMm.exact)} مم عرض، والوحدة دي ${num(dims.widthMm)} مم`
      : `العرض لازم ${num(m.widthMm.min)}–${num(m.widthMm.max)} مم، والوحدة دي ${num(dims.widthMm)} مم`);
  }
  if (m.heightMm && !(dims.heightMm >= m.heightMm.min - 1 && dims.heightMm <= m.heightMm.max + 1)) {
    out.push(`الارتفاع لازم ${num(m.heightMm.min)}–${num(m.heightMm.max)} مم، والوحدة دي ${num(dims.heightMm)} مم`);
  }
  if (m.minDepthMm !== null && dims.depthMm !== undefined && dims.depthMm < m.minDepthMm - 1) {
    out.push(`العمق الصافي لازم ${num(m.minDepthMm)} مم على الأقل، والوحدة دي ${num(dims.depthMm)} مم`);
  }
  if (!out.length) return null;
  return `${m.ar} (${m.code}) مش بينفع للوحدة دي: ${out.join(' · ')}. الكتالوج صفحة ${m.page}.`;
}
