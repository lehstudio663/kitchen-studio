import assert from 'node:assert/strict';
import { test } from 'node:test';
import { drawsBox } from '../src/ui/ThreeView';
import type { ViewPreset } from '../src/ui/ThreeView';

const o = (preset: ViewPreset, showCeiling = true, showWalls = true) => ({ preset, showCeiling, showWalls });

test('looking down into the room never draws the ceiling', () => {
  assert.equal(drawsBox({ kind: 'ceiling' }, o('top')), false);
  assert.equal(drawsBox({ kind: 'ceiling' }, o('corner')), false);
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
