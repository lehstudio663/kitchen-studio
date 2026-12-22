import assert from 'node:assert/strict';
import { test } from 'node:test';
import { drawsBox, polygonColour } from '../src/ui/ThreeView';
import type { ViewPreset } from '../src/ui/ThreeView';

const o = (preset: ViewPreset, showCeiling = true, showWalls = true) => ({ preset, showCeiling, showWalls });

test('looking down into the room never draws the ceiling', () => {
  assert.equal(drawsBox({ kind: 'ceiling' }, o('top')), false);
});

test('the ceiling switch means the same thing in every preset', () => {
  // It used to be forced off in the corner view, so the switch did nothing in the default preset. The switch is the
  // user's, not the preset's: on means on, everywhere. «من فوق» is the one exception, where a slab over the room
  // covers the whole picture.
  assert.equal(drawsBox({ kind: 'ceiling' }, o('corner')), true);
  assert.equal(drawsBox({ kind: 'ceiling' }, o('top')), false);
});

test('the eye and elevation views draw the ceiling when the toggle is on', () => {
  assert.equal(drawsBox({ kind: 'ceiling' }, o('eye')), true);
  assert.equal(drawsBox({ kind: 'ceiling' }, o('front0')), true);
});

test('the ceiling and wall toggles still win', () => {
  assert.equal(drawsBox({ kind: 'ceiling' }, o('eye', false)), false);
  assert.equal(drawsBox({ kind: 'wall' }, o('eye', true, false)), false);
  assert.equal(drawsBox({ kind: 'wall' }, o('eye')), true);
});

test('units are drawn in every preset', () => {
  assert.equal(drawsBox({ kind: 'unit' }, o('top')), true);
  assert.equal(drawsBox({ kind: 'unit' }, o('corner', false, false)), true);
});

test('a base cabinet front is drawn in the base finish, not the floor colour', () => {
  const fin = { base: { name: 'بنّي', colour: '#8C7A55', face: 'panel' }, wall: { name: 'أوف وايت', colour: '#FFFDF6', face: 'panel' } } as never;
  // the layer is called 'floor' for the base run: that name must not reach the floor's colour
  assert.equal(polygonColour({ kind: 'unit', layer: 'floor' }, fin), 0x8c7a55);
  assert.equal(polygonColour({ kind: 'unit', layer: 'wall' }, fin), 0xfffdf6);
  assert.equal(polygonColour({ kind: 'floor', layer: 'floor' }, fin), 0xefe9dd);
  assert.equal(polygonColour({ kind: 'unit', layer: 'floor', colour: '#123456' }, fin), 0x123456);
});
