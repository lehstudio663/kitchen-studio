import { test } from 'node:test';
import assert from 'node:assert/strict';
import { migrateProject } from '../src/model/project';
import { buildScene } from '../src/render3d/scene';
import { applianceKindOf } from '../src/core/applianceNames';

/**
 * The glass display row, from his own kitchens: it sits ON TOP of the wall cabinet, never instead of it — a plain white
 * leaf, then a display row 350-400 mm with a black frame, dark glass and a warm LED at its top, then a thin box
 * 150-200 mm. The proportions are his: 2.25 : 2.25 : 1.
 */
const kitchen = (patch: Record<string, unknown> = {}) => migrateProject({
  version: 1, id: 'p9', name: 'display', room: [{ x: 0, y: 0 }, { x: 4000, y: 0 }, { x: 4000, y: 3000 }, { x: 0, y: 3000 }],
  ceilingHeight: 3000, wallThickness: 100, openings: [], columns: [], points: [], units: [{
    shape: 'straight', id: 'w1', name: 'علوي', category: 'wall', wall: 0, along: 0, width: 900, depth: 350,
    height: 700, elevation: 1450, doors: 2, displayRow: { heightMm: 380, led: true }, topBox: { heightMm: 180 },
    ...patch,
  }],
  settings: { windowClearance: 0, minUnitWidth: 200 },
} as never);

test('the display row and the box stand on top of the cabinet, not instead of it', () => {
  const scene = buildScene(kitchen());
  const cab = scene.polygons.filter((q) => q.unitId === 'w1' && (q.cue ?? '').includes('front'));
  assert.ok(cab.length > 0, 'the cabinet doors are still drawn');
  const row = scene.polygons.find((q) => q.cue === 'display-row');
  const box = scene.polygons.find((q) => q.cue === 'top-box');
  assert.ok(row && box, 'both are in the scene');
  assert.equal(row!.z0, 1450 + 700, 'the row starts where the cabinet ends');
  assert.equal(row!.z1, 1450 + 700 + 380, 'and is 380 tall');
  assert.equal(box!.z0, row!.z1, 'the box starts where the row ends');
  assert.equal(box!.z1, row!.z1 + 180, 'and is 180 tall');
  assert.ok(scene.polygons.some((q) => q.cue === 'led-strip'), 'the warm LED is in the row');
});

test('a cabinet with no display row has no row and no box', () => {
  const scene = buildScene(kitchen({ displayRow: undefined, topBox: undefined }));
  assert.equal(scene.polygons.filter((q) => q.cue === 'display-row').length, 0);
  assert.equal(scene.polygons.filter((q) => q.cue === 'top-box').length, 0);
});

test('a niche has no front: shelves and a warm LED inside instead', () => {
  const scene = buildScene(kitchen({ niche: true, displayRow: undefined, topBox: undefined }));
  const fronts = scene.polygons.filter((q) => q.unitId === 'w1' && (q.cue ?? '').includes('front'));
  assert.equal(fronts.length, 0, 'an open bay has no doors');
  assert.ok(scene.polygons.some((q) => q.cue === 'led-strip'), 'and it is lit');
  assert.ok(scene.polygons.filter((q) => q.cue === 'shelf').length >= 1, 'with shelves inside');
});

test('a water cooler and an appliance column are appliances the app recognises by name', () => {
  // The kind is read off a unit of the appliance category, which is what an appliance is in the model.
  for (const name of ['مبرد مياه', 'كولر', 'water cooler']) {
    assert.equal(applianceKindOf({ name, category: 'appliance' } as never), 'cooler', `${name} is a water cooler`);
  }
  for (const name of ['عمود اجهزه', 'appliance column']) {
    assert.equal(applianceKindOf({ name, category: 'appliance' } as never), 'column', `${name} is an appliance column`);
  }
  // And a cooler is an appliance, not a cabinet: it is drawn as an appliance, with no kitchen door in front of it.
  assert.equal(applianceKindOf({ name: 'مبرد مياه', category: 'appliance' } as never), 'cooler');
});
