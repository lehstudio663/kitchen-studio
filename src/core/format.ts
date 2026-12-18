/** Millimetres for display: integers stay integers, geometry-derived values get one decimal. */
export function fmtMm(n: number): string {
  const r = Math.round(n * 10) / 10;
  return Number.isInteger(r) ? String(r) : r.toFixed(1);
}
