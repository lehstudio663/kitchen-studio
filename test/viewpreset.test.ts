import assert from 'node:assert/strict';
import { test } from 'node:test';
import { drawsBox, polygonColour, wallBoundPoly } from '../src/ui/ThreeView';
import { colourHex, DEFAULT_FINISHES, reconcileFinishes } from '../src/core/finish';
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

/**
 * A window frame is aluminium, and he picks that colour off the chart.
 *
 * The fault this pins: `kind: 'frame'` fell through to the glass leaf's own frame, so a kitchen with dark glass
 * doors drew dark window frames, and the white window he approved came out with a grey hole in it.
 */
test('the window frame takes the aluminium colour, not the glass door frame', () => {
  const fin = { ...DEFAULT_FINISHES, aluminium: { colour: '#C9A227' }, glassFrame: { colour: '#101010' } };
  assert.equal(polygonColour({ kind: 'frame' }, fin), colourHex('#C9A227'));
  // The glass leaf keeps its own channel: nothing here may rewrite it.
  assert.equal(fin.glassFrame.colour, '#101010');
});

test('a project written before the aluminium field opens on the frame colour it already had', () => {
  const old = reconcileFinishes({ glassFrame: { colour: '#3C4043' } });
  assert.equal(old.aluminium.colour, '#3C4043');
  assert.equal(old.glassFrame.colour, '#3C4043');
  assert.equal(polygonColour({ kind: 'frame' }, old), colourHex('#3C4043'));
  // And a file with neither takes today's default, so a new project is not framed in black.
  assert.equal(reconcileFinishes({}).aluminium.colour, DEFAULT_FINISHES.aluminium.colour);
});

test('the sill is stone, whatever the frame is', () => {
  const fin = { ...DEFAULT_FINISHES, aluminium: { colour: '#C9A227' }, worktop: { ...DEFAULT_FINISHES.worktop, colour: '#EFEAE1' } };
  assert.equal(polygonColour({ kind: 'sill' }, fin), colourHex('#EFEAE1'));
});

/**
 * The cutaway was written against boxes and unit ids, so the fittings that are polygons on a wall left it: with the
 * wall cut away in the corner view the window frame, its sill and the tile band stayed standing in the air.
 */
test('a wall-bound polygon is cut with its wall; a unit and the floor are not', () => {
  assert.equal(wallBoundPoly({ kind: 'frame', layer: 'wall' }), true, 'the window frame');
  assert.equal(wallBoundPoly({ kind: 'sill', layer: 'wall' }), true, 'the sill');
  assert.equal(wallBoundPoly({ kind: 'panel', layer: 'wall' }), true, 'the wall cladding');
  assert.equal(wallBoundPoly({ kind: 'floor', layer: 'floor' }), false, 'the floor is not a wall');
  assert.equal(wallBoundPoly({ kind: 'front', unitId: 'b01' }), false, 'a unit polygon has its own cut');
});
