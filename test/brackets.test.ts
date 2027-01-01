import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hardwareRows, type HardwareFront } from '../src/core/hardware';

/**
 * «٨٤ و٧٠ رقمين مختلفين لنفس المشروع» — brackets were counted per FRONT: a two-door wall unit hung on four brackets,
 * and a unit whose front is a fixed panel hung on none. The practice is two per unit, so the count is the units.
 */
const front = (over: Partial<HardwareFront> = {}): HardwareFront => ({ kind: 'leaf', height: 700, elevation: 1400, flap: false, unit: 'u1', ...over });
const brackets = (rows: ReturnType<typeof hardwareRows>): number => rows.find((r) => r.item === 'كابولي')?.count ?? 0;

test('a two-door wall unit hangs on two brackets, not four', () => {
  const twoDoors = [front({ unit: 'u1' }), front({ unit: 'u1' })];
  assert.equal(brackets(hardwareRows(twoDoors, 1)), 2, 'the unit count is what decides');
  // And the fallback, when no unit count is given, still counts distinct units rather than fronts.
  assert.equal(brackets(hardwareRows(twoDoors)), 2);
});

test('a base unit takes none, and a wall unit whose front is a panel still takes two', () => {
  assert.equal(brackets(hardwareRows([front({ elevation: 0 })], 0)), 0);
  assert.equal(brackets(hardwareRows([], 1)), 2, 'one wall unit, no front drawn: still two brackets');
});

test('the count is two per wall unit on the owner\'s kitchen', () => {
  // 42 wall units, two each: the number the practice gives, and the number the drawing now prints.
  assert.equal(brackets(hardwareRows([], 42)), 84);
});
