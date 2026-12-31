/** Millimetres for display: integers stay integers, geometry-derived values get one decimal. */
/**
 * A printed millimetre to the half millimetre. The workshop measures with a tape that reads in halves, and a leaf that
 * comes out of `(width - 3 x 2.5) / 2` at 361.25 printed as «361.3» on the sheet: a number nobody can cut to, on 48
 * rows of his own kitchen. The reveal stays 2.5 - it is the leaf's width that is rounded, and the LAST leaf of a row
 * takes the difference so the row still adds up to the cabinet it belongs to.
 */
export const roundHalfMm = (n: number): number => Math.round(n * 2) / 2;

/** The widths of one row, each to the half millimetre, with the last one carrying the rounding so the total is exact. */
export function roundRowToHalf(widths: number[]): number[] {
  if (widths.length <= 1) return widths.map(roundHalfMm);
  const total = widths.reduce((a, b) => a + b, 0);
  const out = widths.map((w, i) => (i === widths.length - 1 ? w : roundHalfMm(w)));
  const head = out.slice(0, -1).reduce((a, b) => a + b, 0);
  out[out.length - 1] = Math.round((total - head) * 10) / 10;
  return out;
}

export function fmtMm(n: number): string {
  const r = Math.round(n * 10) / 10;
  return Number.isInteger(r) ? String(r) : r.toFixed(1);
}

/**
 * Wrap the Latin and digit runs of a mixed string in Unicode isolates.
 *
 * A page title like «مطبخ تجربة AA0A6 · علبة #F1EFEA» printed on an RTL sheet reorders in the bidi algorithm: the id
 * and the hex colour jump to the wrong end of the line and the title reads as gibberish. An isolate around each run
 * pins it in place. The characters are invisible in print; they only stop the reordering.
 */
export function bidi(text: string): string {
  // Latin, Western digits and Arabic-Indic digits, WITH the separators that join them, are one left-to-right run:
  // «3600×3000», «1:20», «2026-12-29», «60.5×121». Isolating only the pieces and leaving the × or the colon between
  // them still reorders the pieces, which is how the sheet printed «1:20» as «20:1» and a room size back to front.
  return text.replace(/[A-Za-z0-9\u0660-\u0669#._\-\/:,×]+/g, (run) => `\u2066${run}\u2069`);
}

/**
 * One numeral system on the sheet: Western digits.
 *
 * The pages mixed the two — a corner's name carried «ركنة ١٣٥°» in Arabic-Indic digits while every dimension around it
 * was Western — and a workshop reading a sheet does not want to switch systems between the title and the dimension
 * chain. The model keeps whatever it was named; the paper prints Western, everywhere, so the drawn scale bar and the
 * printed numbers are the same system.
 */
export function westernDigits(text: string): string {
  return text.replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660));
}
