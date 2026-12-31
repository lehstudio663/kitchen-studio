/**
 * The owner's own standards (voice note, 18 Dec): base 900 incl. plinth, wall units 800 high, depths 600/380. They
 * lived in the UI layer; the checks need them too now that the wall report measures the same way the placement does, so
 * they live here and the UI re-exports them.
 *
 * The gap between the worktop and the wall units is his number and it has moved twice: 1440 until 29 Dec 2026, then 1530
 * (a 600 gap), then his final ruling the same day — wall units at **1500** and the hood at **1510**, ten millimetres above
 * them, which is its own number and not derived from anything. The worktop top is 930 (80 plinth + 820 body + 30 stone),
 * so the clear gap is 570. One number each, and every placement and every check reads them from here.
 */
/** The clear gap between the top of the worktop and the underside of the wall units, his ruling of 29 Dec 2026. */
export const WALL_GAP_MM = 570;

/**
 * The hood hangs at 1510: ten millimetres above the wall units' underside, his own number. It is NOT derived from
 * `wallElevation` — a hood and a cabinet are two different fittings and he sets each one.
 */
export const HOOD_ELEVATION = 1510;

export const STD = {
  baseHeight: 900,
  baseDepth: 600,
  // 350, not 380: the owner's numbers (31 Dec, 04:03) are base 600 / wall 350, and `sample.ts` already built its wall
  // units at 350 while this constant said 380 - a unit made from the palette came out 30 mm deeper than the same unit in
  // the sample kitchen. Readers: templates.ts:93 (a wall run), :165-166 (a wall corner's legs), ui/logic.ts:442 (a wall
  // unit from the palette), :477 (a corner from the palette), :490 (a wall corner's legs).
  wallDepth: 350,
  wallHeight: 800,
  wallElevation: 1500,
  tallDepth: 600,
  fridgeTopElevation: 1800,
  fridgeTopHeight: 440,
  windowSill: 1500,
  windowHeight: 1000,
  doorWidth: 900,
  doorHeight: 2100,
};
