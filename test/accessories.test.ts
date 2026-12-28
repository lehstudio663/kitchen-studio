import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  ACCESSORIES, MOTION_TYPES, byFamily, catalogueSummary, confirmedAccessories, isUsable, pendingAccessories,
  priceRange, widthRange,
} from '../src/core/accessories';

/**
 * The catalogue is the supplier's report, and the report's own caution is the rule.
 *
 * 29 of the 56 rows say «مش متأكد»: the motion is known, the numbers are not. They are in the app so the list is
 * complete, and they are switched off so nothing is built from a number nobody wrote down. This file is the fence
 * around that: if a later change lets a pending row into a count, a width or a price, it fails here.
 */
test('the catalogue holds every row of the report, with its status', () => {
  assert.equal(ACCESSORIES.length, 56);
  const s = catalogueSummary();
  assert.equal(s.total, 56);
  assert.equal(s.usable, 27, '27 rows the report confirms');
  assert.equal(s.pending, 29, '29 rows still waiting on a number');
});

test('no row outside the confirmed list is usable', () => {
  for (const a of confirmedAccessories()) assert.ok(isUsable(a), `${a.name} must be usable`);
  for (const a of pendingAccessories()) {
    assert.equal(isUsable(a), false, `${a.name} is not confirmed and must stay switched off`);
    assert.equal(widthRange(a), null, `${a.name} must not answer a width question`);
  }
});

test('a width is only ever the one the report gives: 8 rows have one, the rest say nothing', () => {
  const withWidth = ACCESSORIES.filter((a) => a.minCabinetWidthMm !== null);
  assert.equal(withWidth.length, 8, 'exactly the eight documented rows');
  for (const a of withWidth) {
    const r = widthRange(a);
    assert.ok(r, `${a.name} has a width`);
    assert.ok(r!.min > 0 && r!.max >= r!.min, `${a.name}: ${r!.min}–${r!.max}`);
  }
  // and no other row carries an invented number
  for (const a of ACCESSORIES) {
    if (a.minCabinetWidthMm === null) assert.equal(widthRange(a), null);
  }
});

test('a price is only ever the one the report gives, as a range', () => {
  const priced = ACCESSORIES.filter((a) => priceRange(a) !== null);
  assert.equal(priced.length, 6, 'six rows carry an Egyptian price');
  for (const a of priced) {
    const r = priceRange(a)!;
    assert.ok(r.min > 0 && r.max >= r.min, `${a.name}: ${a.priceEgp}`);
  }
  // a range is never averaged into a single invented number
  const fan = ACCESSORIES.find((a) => a.priceEgp === '420-535')!;
  assert.deepEqual(priceRange(fan), { min: 420, max: 535 });
});

test('every row has one motion, and it is one the 3D can play', () => {
  for (const a of ACCESSORIES) {
    assert.ok(MOTION_TYPES.includes(a.motionType), `${a.name}: motion «${a.motionType}» is not in the enum`);
  }
  // the set in the data is the set in the enum: nothing is silently dropped or invented
  const used = new Set(ACCESSORIES.map((a) => a.motionType));
  assert.deepEqual([...used].sort(), [...MOTION_TYPES].sort());
});

test('the families are the report\'s own, and none of the 56 is lost between them', () => {
  const groups = byFamily();
  const total = groups.reduce((n, g) => n + g.items.length, 0);
  assert.equal(total, 56);
  assert.ok(groups.length >= 6);
  for (const g of groups) assert.ok(g.items.every((i) => i.family === g.family));
});
