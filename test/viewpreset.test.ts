import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ceilingVisible, drawsBox, outwardPoint, polygonColour, wallBoundPoly } from '../src/ui/ThreeView';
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

test('a window frame opens in light wood, and the glass door keeps its own frame', () => {
  // عبده's spec: the black went. The frame opens on the honey of his window, and the glass leaf's own frame is a
  // separate channel that this must not touch.
  const old = reconcileFinishes({ glassFrame: { colour: '#3C4043' } });
  assert.equal(old.aluminium.colour, DEFAULT_FINISHES.aluminium.colour);
  assert.equal(old.glassFrame.colour, '#3C4043');
  assert.equal(polygonColour({ kind: 'frame' }, old), colourHex(DEFAULT_FINISHES.aluminium.colour));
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
  assert.equal(wallBoundPoly({ kind: 'wall', layer: 'wall' }), true, 'the wall cladding');
  // An appliance's parts are pushed as `kind: 'unit'` and inherit their unit's layer, so a hood on the wall layer
  // was cut away with the wall and the hood came back as a plain box.
  assert.equal(wallBoundPoly({ kind: 'unit', layer: 'wall' }), false, 'a hood canopy on a wall cabinet is not wall');
  assert.equal(wallBoundPoly({ kind: 'floor', layer: 'floor' }), false, 'the floor is not a wall');
  assert.equal(wallBoundPoly({ kind: 'front', unitId: 'b01' }), false, 'a unit polygon has its own cut');
});

/**
 * The second half of the corner fault: the fitting was cut by the right rule and the wrong point. A window frame
 * stands 22 mm inside its wall, so `isNearWall` on the frame itself answers from the frame's place ALONG the wall —
 * 100 mm off the room's middle on wall 0 — and the frame survived while its wall was cut away.
 */
test('a fitting is decided by its wall, not by the 22 mm it stands inside it', () => {
  const midX = 1800, midY = 1500;
  // Wall 0 carries the window at 1300..2500: its frame's centre is (1900, 22) — 22 mm into the room.
  const out = outwardPoint(1900, 22, midX, midY);
  assert.ok(out.y < -100, `pushed out past the wall, got y ${out.y}`);
  assert.ok(Math.abs(out.x - 1900) < 40, `the push is outward, not along the wall: x ${out.x}`);
  // A point on the far wall is pushed the other way, so a fitting on the wall behind the kitchen stays drawn.
  const far = outwardPoint(1900, 2980, midX, midY);
  assert.ok(far.y > 3100, `the far wall's fitting goes the other way, got y ${far.y}`);
  // Dead centre of the room has no outward direction: the guard must not divide by zero.
  const c = outwardPoint(midX, midY, midX, midY);
  assert.deepEqual(c, { x: midX, y: midY });
});

test('the ceiling is in the picture under the eye, and out of it above the ceiling plane', () => {
  // The ceiling used to be off by default, so every ceiling spot was hidden with it: the room was lit by a surface
  // that was never drawn, and a measurement of "the ceiling" landed on whatever was behind it. Below the ceiling it
  // is drawn; at or above it the slab would cover the room, so it comes off.
  const base = { showCeiling: true, ceilingHeight: 2.7 };
  assert.equal(ceilingVisible({ ...base, preset: 'front1', cameraY: 1.6 }), true);
  assert.equal(ceilingVisible({ ...base, preset: 'eye', cameraY: 1.6 }), true);
  assert.equal(ceilingVisible({ ...base, preset: 'corner', cameraY: 2.7 }), false);
  assert.equal(ceilingVisible({ ...base, preset: 'corner', cameraY: 3.4 }), false);
  assert.equal(ceilingVisible({ ...base, preset: 'front1', cameraY: 2.75 }), false);
  assert.equal(ceilingVisible({ ...base, preset: 'top', cameraY: 0.5 }), false);
  assert.equal(ceilingVisible({ ...base, preset: 'front1', cameraY: 1.6, showCeiling: false }), false);
  // A camera whose height is not known yet is not above the ceiling: the first build must not drop the slab.
  assert.equal(ceilingVisible({ showCeiling: true, preset: 'front1', cameraY: null, ceilingHeight: 2.7 }), true);
});
