import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DOOR_FINISHES } from '../src/core/catalogue';
import { doorColourFor, finishesOf, colourHex } from '../src/core/finish';
import { sampleKitchen } from '../src/model/sample';
import { setFinish, setFinishes } from '../src/model/commands';
import { buildScene } from '../src/render3d/scene';
import { polygonColour } from '../src/ui/ThreeView';
import { planSvg } from '../src/render2d/planSvg';
import { layerOf } from '../src/core/units';

function frontFor(p: ReturnType<typeof sampleKitchen>, layer: 'floor' | 'wall') {
  return buildScene(p).polygons.find((q) => q.layer === layer && (q.cue ?? '').includes('front') && !q.colour);
}

test('default door records follow the base and wall run colours in 3D', () => {
  let p = sampleKitchen();
  p = setFinish('base', { name: 'base-test', colour: '#E71D36' })(p);
  p = setFinish('wall', { name: 'wall-test', colour: '#246BCE' })(p);
  const fin = finishesOf(p);
  const base = frontFor(p, 'floor');
  const wall = frontFor(p, 'wall');
  assert.ok(base, 'the sample has a base front');
  assert.ok(wall, 'the sample has an upper front');
  assert.equal(polygonColour(base, fin), colourHex('#E71D36'));
  assert.equal(polygonColour(wall, fin), colourHex('#246BCE'));
});

test('base and upper run colours reach their own plan fills', () => {
  let p = sampleKitchen();
  p = setFinish('base', { name: 'base-test', colour: '#E71D36' })(p);
  p = setFinish('wall', { name: 'wall-test', colour: '#246BCE' })(p);
  const svg = planSvg(p, { showWallUnits: true, showLabels: false, showDimensions: false });
  const base = p.units.find((u) => layerOf(u) === 'floor' && u.category !== 'appliance' && u.category !== 'tall');
  const wall = p.units.find((u) => layerOf(u) === 'wall');
  assert.ok(base, 'the sample has a base unit');
  assert.ok(wall, 'the sample has an upper unit');
  assert.match(svg, new RegExp(`fill="#E71D36"[^>]*data-id="${base.id}"`));
  assert.match(svg, new RegExp(`fill="#246BCE"[^>]*data-id="${wall.id}"`));
});

test('an explicitly chosen door product remains distinct from the run finish', () => {
  for (const door of DOOR_FINISHES) {
    const p = setFinishes({
      door: {
        name: door.nameAr,
        colour: door.colour,
        face: door.family === 'glass' ? 'glass' : 'panel',
        finishId: door.id,
      },
    })(setFinish('base', { name: 'base-test', colour: '#E71D36' })(sampleKitchen()));
    const fin = finishesOf(p);
    assert.equal(doorColourFor(fin, 'floor'), door.colour, `${door.nameAr} is the selected door product`);
    const front = frontFor(p, 'floor');
    assert.ok(front, 'the sample has a base front');
    assert.equal(polygonColour(front, fin), colourHex(door.colour), `${door.nameAr} reaches the 3D front`);
  }
});
