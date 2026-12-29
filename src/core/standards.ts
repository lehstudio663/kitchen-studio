/**
 * The owner's own standards (voice note, 18 Dec): base 900 incl. plinth, wall units 800 high, depths 600/380. They
 * lived in the UI layer; the checks need them too now that the wall report measures the same way the placement does, so
 * they live here and the UI re-exports them.
 *
 * The gap between the worktop and the wall units is his number and it has moved: 1440 (a 510 gap) until 29 Dec 2026, then
 * «فراغ العلوي ٦٠ سم» — 930 of worktop (80 plinth + 820 body + 30 stone) plus 600 is 1530. One number, and every
 * placement and every check reads it from here.
 */
/** The clear gap between the top of the worktop and the underside of the wall units, his ruling of 29 Dec 2026. */
export const WALL_GAP_MM = 600;

export const STD = {
  baseHeight: 900,
  baseDepth: 600,
  wallDepth: 380,
  wallHeight: 800,
  wallElevation: 1530,
  tallDepth: 600,
  fridgeTopElevation: 1800,
  fridgeTopHeight: 440,
  windowSill: 1500,
  windowHeight: 1000,
  doorWidth: 900,
  doorHeight: 2100,
};
