import type { Unit } from './types';

/** The widest a leaf may stand open, in degrees. Past this the door is off its hinge, not open. */
export const DOOR_OPEN_MAX = 90;

/**
 * How far this unit's leaves stand open, in degrees, 0-90.
 *
 * One reader for one field. The number is stored on the unit (see `UnitBase.openAngle`), and an old project that
 * has never had the field answers 0 — closed — which is what every unit was before it existed. A stored number
 * outside the range is clamped rather than trusted: a hand-edited file with 400 in it must not build a leaf that
 * has gone through its own carcass.
 *
 * The sheet does NOT call this. A drawing of a cabinet is a drawing of it shut, whatever the view is doing.
 */
export function doorOpenAngle(u: Pick<Unit, 'openAngle'>): number {
  const v = u.openAngle;
  if (typeof v !== 'number' || !Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(DOOR_OPEN_MAX, v));
}
