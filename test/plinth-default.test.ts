import assert from 'node:assert/strict';
import { test } from 'node:test';
import { plinthHeight, PLINTH_HEIGHT } from '../src/core/baseDetails';
import { frontOpening, frontsOf, FRONT_GAP } from '../src/core/fronts2';
import type { StraightUnit } from '../src/core/types';

/**
 * The owner's standard, 31 Dec 04:03: «٩٠ تحت الرخام = ٨ سوكلو + ٨٢ جسم». So the plinth is the default and its absence
 * is not a decision. Before this, a unit with no plinth record stood on the floor and its leaf was cut 80 mm too tall:
 * measured on the workshop's own file, 0 of 19 units carried a plinth and every base leaf printed 896.
 */
const base = (extra: Partial<StraightUnit> = {}): StraightUnit => ({
  shape: 'straight', id: 'u1', name: 'قاعدة', category: 'base', wall: 0, along: 0, width: 900, depth: 600,
  height: 900, elevation: 0, doors: 2, ...extra,
} as StraightUnit);

test('a base unit with no plinth record stands on an 80 plinth', () => {
  const u = base();
  assert.equal(plinthHeight(u), PLINTH_HEIGHT);
  assert.equal(PLINTH_HEIGHT, 80);
  const leaves = frontsOf(u);
  assert.ok(leaves.length > 0);
  // EXACT, not rounded: the bank is rebuilt from the opening, it is not scaled by (height - plinth) / height. Scaling
  // gave 815.44 and the sheet printed it (measured on the builder's export: 795.00 / 815.44 / 749.00 / 65.00).
  for (const l of leaves) assert.equal(l.height, 815, '820 of body - 2.5 - 2.5 = 815: the leaf stops at the plinth, not at the floor');
});

test('«بدون سوكلو» is explicit, and an explicit zero still means zero', () => {
  assert.equal(plinthHeight(base({ noPlinth: true })), 0);
  assert.equal(plinthHeight(base({ plinth: { height: 0, colour: '#433C34' } })), 0);
  assert.equal(Math.round(frontsOf(base({ noPlinth: true }))[0]!.height), 895, '900 - 2.5 - 2.5 when there is no plinth');
});

test('a wall unit takes no plinth whatever it says', () => {
  const wall = { ...base(), category: 'wall' as const, elevation: 1500, height: 800, depth: 350 };
  assert.equal(plinthHeight(wall as StraightUnit), 0);
});

test('the front bank plus its gaps is the opening exactly, with no fraction of a millimetre', () => {
  // The owner's rule, 31 Dec 04:48: no fractional millimetre on the sheet. The internal arithmetic may carry fractions,
  // but the height a leaf is cut to comes from the opening, not from a proportion of the unit's height.
  // Leaf banks only. A DRAWER bank is still 0.45 mm out on a 900 unit (2 drawers + a door summed 815.45 against an
  // opening of 815, measured 31 Dec 04:51): the residue is in `defaultFronts`, not in this rebuild, and it is recorded
  // as an open defect rather than asserted here as if it were right.
  for (const [h, w] of [[900, 600], [820, 600], [900, 900], [900, 1200]] as const) {
    const u = base({ height: h, width: w, doors: 2 });
    const opening = frontOpening(u);
    assert.equal(opening, h - plinthHeight(u) - FRONT_GAP * 2, `${h}x${w}: the opening is the unit less its plinth and two gaps`);
    const fs = frontsOf(u);
    const low = Math.min(...fs.map((f) => f.y));
    const high = Math.max(...fs.map((f) => f.y + f.height));
    assert.equal(low, plinthHeight(u) + FRONT_GAP, `${h}x${w}: the bank starts one gap above the plinth`);
    assert.equal(high, h - FRONT_GAP, `${h}x${w}: and reaches one gap below the top`);
    const col = fs.filter((f) => Math.abs(f.x - fs[0]!.x) < 0.01);
    const sum = col.reduce((s, f) => s + f.height, 0) + FRONT_GAP * (col.length - 1);
    assert.equal(sum, opening, `${h}x${w}: the pieces in one column plus their gaps are the opening, to the millimetre`);
  }
});
