/** Millimetres for display: integers stay integers, geometry-derived values get one decimal. */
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
  return text.replace(/[A-Za-z0-9#._-]+/g, (run) => `\u2066${run}\u2069`);
}
