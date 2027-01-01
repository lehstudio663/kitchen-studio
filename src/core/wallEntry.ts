import type { Vec } from './geometry';

/**
 * Drawing a wall by typing it, which is how the owner draws: «أحط نقطة… أكتب مقاس… وأحدد الجهة… وزاوية ٩٠».
 *
 * The finger's job is only to say WHERE and WHICH WAY. It never says how long, and it can never say "nearly square":
 * a tap is taken to the nearest of the four exact axes, so a wall drawn this way is 0°, 90°, 180° or 270° and nothing
 * else. That is the whole fix for «ما بتطلعش خط مستقيم تمام بيطلع الجنب بميل» — with a tap alone there is no angle a
 * finger can get wrong. A wall that is not square is a decision, and it is made by typing the angle.
 *
 * The length comes from a keypad in metres or centimetres and is converted to whole millimetres by integer arithmetic,
 * never by multiplying a float: «١٫٢٠ م» is 1200 mm exactly, and a 90° corner is exactly 90.000°.
 */

export type LengthUnit = 'm' | 'cm';

/** A wall shorter than this is a slip of the thumb, not a wall. */
export const MIN_WALL_MM = 100;
/** A hundred metres is not a kitchen, and a number that large is a typo. */
export const MAX_WALL_MM = 100000;

/** The four axes a tap can mean, in model degrees: 0 is +x (right), 90 is +y (down the screen). */
export const AXIS_DEGS = [0, 90, 180, 270] as const;

/** Arabic-Indic and Persian digits, and every separator he may type, as plain ASCII digits and a dot. */
function asciiDigits(text: string): string {
  return text
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٫،,]/g, '.')
    .replace(/[^\d.]/g, '');
}

/**
 * What he typed, in whole millimetres — or null when it is not a length.
 *
 * Integer arithmetic on the digits, digit by digit: the metres are multiplied by 1000 and the fraction is read as
 * millimetres from its own digits (`'1.2'` → 1000 + 200), so nothing is ever 1199.9999999999998. Anything finer than a
 * millimetre is dropped, because a millimetre is the model's unit and a tenth of one is not a number a workshop cuts to.
 */
export function parseLengthMm(text: string, unit: LengthUnit): number | null {
  const t = asciiDigits(text);
  if (!t) return null;
  const parts = t.split('.');
  if (parts.length > 2) return null;
  const wholeText = parts[0] ?? '';
  const fracText = parts[1] ?? '';
  if (wholeText === '' && fracText === '') return null;
  const whole = wholeText === '' ? 0 : Number(wholeText);
  if (!Number.isSafeInteger(whole)) return null;
  const total = unit === 'm'
    ? whole * 1000 + Number(`${fracText}000`.slice(0, 3))
    : whole * 10 + Number(`${fracText}0`.slice(0, 1));
  return total > 0 ? total : null;
}

/** A length as he would say it in metres: 1200 → «1.2», 1000 → «1», 1250 → «1.25». */
export function formatMetres(mm: number): string {
  const whole = Math.trunc(mm / 1000);
  const rest = Math.abs(mm - whole * 1000);
  if (rest === 0) return String(whole);
  return `${whole}.${String(rest).padStart(3, '0').replace(/0+$/, '')}`;
}

/** The same length in centimetres: 1200 → «120», 1255 → «125.5». */
export function formatCentimetres(mm: number): string {
  const whole = Math.trunc(mm / 10);
  const rest = Math.abs(mm - whole * 10);
  return rest === 0 ? String(whole) : `${whole}.${rest}`;
}

/** A length in the unit the keypad is set to, as the keypad should show it. */
export function formatLength(mm: number, unit: LengthUnit): string {
  return unit === 'm' ? formatMetres(mm) : formatCentimetres(mm);
}

/** 0..360, and exact for every multiple of 90. */
export function normaliseDeg(deg: number): number {
  if (!Number.isFinite(deg)) return 0;
  const d = deg % 360;
  return d < 0 ? d + 360 : d;
}

/**
 * The exact unit vector of a direction.
 *
 * The four axes come back as exact zeros and ones, never as `Math.cos(Math.PI / 2)` (which is 6.1e-17, not 0): that
 * is what keeps a 1200 mm wall exactly 1200 mm long and a 90° corner exactly 90.000° after any number of walls.
 */
export function dirVec(deg: number): Vec {
  const d = normaliseDeg(deg);
  if (d === 0) return { x: 1, y: 0 };
  if (d === 90) return { x: 0, y: 1 };
  if (d === 180) return { x: -1, y: 0 };
  if (d === 270) return { x: 0, y: -1 };
  const r = (d * Math.PI) / 180;
  return { x: Math.cos(r), y: Math.sin(r) };
}

/**
 * Which way a tap points, as one of the four axes.
 *
 * A finger that lands 7° off square, or 40° off, still means "that way": the answer is the nearest axis, not a splayed
 * wall. The tie at exactly 45° goes to the horizontal, because a wall drawn across the screen is what a room's front
 * usually is.
 */
export function axisDegFrom(from: Vec, at: Vec): number {
  const dx = at.x - from.x;
  const dy = at.y - from.y;
  if (dx === 0 && dy === 0) return 0;
  if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? 0 : 180;
  return dy >= 0 ? 90 : 270;
}

/**
 * Where a wall of `lenMm` in direction `deg` ends, in whole millimetres.
 *
 * On an axis the answer is exactly `from ± lenMm`: the corner of a typed 1200 mm wall is 1200 mm away to the
 * millimetre, not 1199.9999999. Off an axis the corner is rounded to the millimetre, which is the finest the model holds.
 */
export function wallEnd(from: Vec, deg: number, lenMm: number): Vec {
  const u = dirVec(deg);
  return { x: Math.round(from.x + u.x * lenMm), y: Math.round(from.y + u.y * lenMm) };
}

/** The direction a wall runs in, in degrees, as drawn. */
export function wallDeg(a: Vec, b: Vec): number {
  return normaliseDeg((Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI);
}

/**
 * The corner angle between the wall arriving at `at` and the wall leaving it: 90 is a square corner.
 *
 * This is the number the keypad shows him before he commits a wall, so «الزاوية ٩٠» is something he reads, not
 * something he hopes for.
 */
export function cornerDeg(before: Vec, at: Vec, after: Vec): number {
  const inX = at.x - before.x, inY = at.y - before.y;
  const outX = after.x - at.x, outY = after.y - at.y;
  if ((inX === 0 && inY === 0) || (outX === 0 && outY === 0)) return 180;
  const turn = (Math.atan2(inX * outY - inY * outX, inX * outX + inY * outY) * 180) / Math.PI;
  const deg = 180 - turn;
  return deg <= 0 ? deg + 360 : deg;
}

/**
 * Closing the outline.
 *
 * Three square corners are a rectangle missing one corner, so they are completed into one: the fourth corner is the
 * only point that keeps both walls square, and a room drawn corner by corner gets its fourth wall without him having
 * to think about it. Anything else closes by joining the last corner back to the first, which is what a five-sided room
 * with a chimney breast needs.
 */
export function closeOutline(corners: Vec[]): Vec[] | null {
  if (corners.length < 3) return null;
  if (corners.length === 3) {
    const [a, b, c] = corners as [Vec, Vec, Vec];
    const abx = b.x - a.x, aby = b.y - a.y;
    const bcx = c.x - b.x, bcy = c.y - b.y;
    const square = abx * bcx + aby * bcy === 0 && (abx !== 0 || aby !== 0) && (bcx !== 0 || bcy !== 0);
    if (square) {
      const d = { x: a.x + (c.x - b.x), y: a.y + (c.y - b.y) };
      // A zero-length fourth wall means the three points already close on themselves.
      if (d.x !== a.x || d.y !== a.y) return [a, b, c, d];
    }
  }
  return [...corners];
}

/** One press on the keypad. The text it produces is the whole of what the keypad holds. */
export function applyKey(text: string, key: string): string {
  if (key === 'back') return text.slice(0, -1);
  if (key === '.') {
    if (text.includes('.')) return text;
    return text === '' ? '0.' : `${text}.`;
  }
  if (!/^\d$/.test(key)) return text;
  if (text.replace('.', '').length >= 7) return text;
  // A leading zero is not a number: «0» then «3» is 3, not 03.
  if (text === '0') return key === '0' ? text : key;
  return text + key;
}

/** Whether the text can be committed as a wall right now, and why not when it cannot. */
export function entryProblem(text: string, unit: LengthUnit): string | null {
  if (text.trim() === '') return 'اكتب الطول';
  const mm = parseLengthMm(text, unit);
  if (mm === null) return 'الرقم مش مقاس';
  if (mm < MIN_WALL_MM) return `أقل من ${MIN_WALL_MM} مم`;
  if (mm > MAX_WALL_MM) return `أكبر من ${MAX_WALL_MM} مم`;
  return null;
}
