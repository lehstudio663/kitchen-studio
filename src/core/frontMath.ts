/**
 * The arithmetic of a front, with no knowledge of what a unit is.
 *
 * `splitWidths` lived in `fronts2`, which imports `baseDetails`, which imports `fronts2` back: a real cycle, kept
 * alive by one division. A width is arithmetic, so it lives on its own - and every engine that lays out a front
 * (the straight units, the sink, the corner) reads this one function instead of writing the division again.
 */

/** The reveal between two fronts, mm. The owner's decision (31 Dec, 04:18): not 2 and not 3. */
export const FRONT_GAP = 2.5;

/**
 * `n` equal fronts across `span`, with one reveal between each pair. Never negative: a unit narrower than its own
 * reveals used to come out as -1.25 a leaf on a 0 mm unit, and the arithmetic cancelled itself so the check said
 * nothing. A zero leaf is a WIDTH problem the check can see.
 */
export function splitWidths(span: number, count: number, gap = FRONT_GAP): number {
  if (count <= 0) return 0;
  return Math.max(0, (span - Math.max(0, count - 1) * gap) / count);
}
