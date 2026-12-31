import assert from 'node:assert/strict';
import { test } from 'node:test';
import { plinthHeight, PLINTH_HEIGHT } from '../src/core/baseDetails';
import { frontsOf } from '../src/core/fronts2';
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
  for (const l of leaves) assert.equal(Math.round(l.height), 815, '820 of body - 2.5 - 2.5 = 815: the leaf stops at the plinth, not at the floor');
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
