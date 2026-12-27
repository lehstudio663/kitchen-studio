import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_FINISHES, reconcileFinishes } from '../src/core/finish';

// The three channels he asked to be separate: the box, the leaf, the sides. Each one changes on its own, and
// changing one must not move the other two.

test('a kitchen with no channels opens on today\'s drawing', () => {
  const f = reconcileFinishes(undefined);
  assert.equal(f.door.colour, f.base.colour, 'the leaf opens as the front did');
  assert.equal(f.carcass.colour, DEFAULT_FINISHES.carcass.colour);
  assert.equal(f.sides.colour, DEFAULT_FINISHES.sides.colour);
});

test('a file written before the leaf had a channel keeps its colour', () => {
  const f = reconcileFinishes({ base: { name: 'أخضر زيتي', colour: '#5B6B4F', face: 'panel' } });
  assert.equal(f.door.colour, '#5B6B4F');
});

test('the leaf, the box and the sides move independently', () => {
  const base = reconcileFinishes(undefined);
  const leaf = reconcileFinishes({ ...base, door: { name: 'أزرق كحلي', colour: '#2F3E52', face: 'panel' } });
  assert.equal(leaf.door.colour, '#2F3E52');
  assert.equal(leaf.carcass.colour, base.carcass.colour, 'the box did not move');
  assert.equal(leaf.sides.colour, base.sides.colour, 'the sides did not move');

  const box = reconcileFinishes({ ...base, carcass: { colour: '#FFFFFF' } });
  assert.equal(box.door.colour, base.door.colour, 'the leaf did not move');
  assert.equal(box.sides.colour, base.sides.colour);

  const sides = reconcileFinishes({ ...base, sides: { colour: '#101010' } });
  assert.equal(sides.door.colour, base.door.colour, 'the leaf did not move');
  assert.equal(sides.carcass.colour, base.carcass.colour, 'the box did not move');
});
