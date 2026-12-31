import assert from 'node:assert/strict';
import { test } from 'node:test';
import { plinthHeight } from '../src/core/baseDetails';
import { frontOpening, frontsOf } from '../src/core/fronts2';
import type { StraightUnit } from '../src/core/types';

/**
 * What a unit's height includes, in the one rule the app follows now.
 *
 * Two conventions live in his own files: a base written 900 with an 80 plinth, and a base written 820 standing at 80.
 * Both are the same cabinet - 820 of body on 80 of plinth, door 815 - and the app read the second one as 735 because
 * it took the elevation as a plinth as well and subtracted it twice.
 */
const u = (over: Partial<StraightUnit> = {}): StraightUnit => ({
  shape: 'straight', id: 'x', name: 'x', category: 'base', wall: 0, along: 0,
  width: 900, depth: 600, height: 900, elevation: 0, doors: 2, ...over,
});

const door = (unit: StraightUnit): number => {
  const leaf = frontsOf(unit).find((f) => f.kind === 'leaf');
  assert.ok(leaf, 'the unit has a leaf');
  return Math.round(leaf.height * 100) / 100;
};

test('a base standing at 80 carries its body in height, so the plinth is not taken out twice', () => {
  // His stored kitchen: 820 body, elevation 80, and a plinth record of 80 on the same unit. All three used to be
  // subtracted, and the door printed 735 on a cabinet whose door is 815.
  const stored = u({ height: 820, elevation: 80, plinth: { height: 80, colour: '#3a3a3a' } });
  assert.equal(plinthHeight(stored), 0);
  assert.equal(frontOpening(stored), 815);
  assert.equal(door(stored), 815);
  // The same cabinet with no plinth record at all is the same cabinet.
  const bare = u({ height: 820, elevation: 80 });
  assert.equal(plinthHeight(bare), 0);
  assert.equal(door(bare), 815);
});

test('a base on the floor takes the plinth out of its height, 80 by default', () => {
  const standard = u({ height: 900, elevation: 0 });
  assert.equal(plinthHeight(standard), 80);
  assert.equal(door(standard), 815);
  // 900 = 820 body + 80 plinth: the owner's own words, «تحت: الطول ٩٠ = ٨٢ علبه + ٨ سوكلو».
  assert.equal(900 - plinthHeight(standard), 820);
});

test('an upper keeps its own height and its own level, and the plinth never touches it', () => {
  const upper = u({ category: 'wall', height: 800, elevation: 1500, doors: 1, width: 600 });
  assert.equal(plinthHeight(upper), 0);
  assert.equal(frontOpening(upper), 795);
  assert.equal(door(upper), 795);
});

test('removing the plinth is the owner\'s own switch, and it makes the door taller', () => {
  // An explicit record of 0 on a unit standing at 80: he removed the plinth himself, so the body reaches the floor.
  const noPlinth = u({ height: 820, elevation: 80, plinth: { height: 0, colour: '#3a3a3a' } });
  assert.equal(plinthHeight(noPlinth), 0);
  assert.equal(door(noPlinth), 815);
  // A unit on the floor with the switch off: the whole 900 is body, and the door is 895.
  const off = u({ height: 900, elevation: 0, noPlinth: true } as Partial<StraightUnit>);
  assert.equal(plinthHeight(off), 0);
  assert.equal(door(off), 895);
});

test('the rule reads the stored fields and never writes them', () => {
  const stored = u({ height: 820, elevation: 80, plinth: { height: 80, colour: '#3a3a3a' } });
  const before = JSON.stringify(stored);
  plinthHeight(stored);
  frontOpening(stored);
  frontsOf(stored);
  assert.equal(JSON.stringify(stored), before, 'no field changed');
});
