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
  // Latin and Western digits, AND the Arabic-Indic digits with the separators between them. «٣٦٠٠×٣٠٠٠» is a run of
  // its own: isolating only the Latin side left every room size to reorder on the sheet, and a size printed
  // backwards builds a room backwards.
  return text
    // A size is ONE run: «3600×3000» isolated as two runs with a bare × between them still swapped on the paper,
    // which is what the room line printed back to front. The × joins the run it sits in.
    .replace(/[A-Za-z0-9#._-]+(?:×[A-Za-z0-9#._-]+)*/g, (run) => `\u2066${run}\u2069`)
    .replace(/[\u0660-\u0669\u06F0-\u06F9][\u0660-\u0669\u06F0-\u06F9×xX*.,:/ -]*[\u0660-\u0669\u06F0-\u06F9]/g, (run) => `\u2066${run.trimEnd()}\u2069${run.match(/\s*$/)?.[0] ?? ''}`);
}
