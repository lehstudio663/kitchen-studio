import { test } from 'node:test';
import assert from 'node:assert/strict';
import { migrateProject } from '../src/model/project';
import { checkProject } from '../src/core/checks';
import { buildScene } from '../src/render3d/scene';
import { elevationSvg } from '../src/render2d/elevationSvg';
import { cutListRows } from '../src/render2d/cutListSvg';

/**
 * A corner whose leg is exactly as long as its depth has no front to hang a door on. The geometry had a zero-length
 * vector to normalise, `unit()` threw, React caught nothing and the root emptied: the owner got a white screen with
 * no message on it. A broken file must draw something wrong and say so, never take the app down.
 */
const bad = {
  version: 1, id: 'p1', name: 'bad corner', room: [{ x: 0, y: 0 }, { x: 4000, y: 0 }, { x: 4000, y: 3000 }, { x: 0, y: 3000 }],
  ceilingHeight: 2800, wallThickness: 100, openings: [], columns: [], points: [], units: [{
    shape: 'corner', id: 'c1', name: 'ركنة', category: 'base', vertex: 1, cornerKind: 'chamfer135',
    legA: 600, legB: 600, depthA: 600, depthB: 600, height: 820, elevation: 80, doors: 2, along: 0, depth: 600, width: 600, wall: 1,
  }],
  settings: { windowClearance: 0, minUnitWidth: 200 },
};

test('a zero-front corner is reported as a bad size instead of throwing', () => {
  const p = migrateProject(JSON.parse(JSON.stringify(bad)));
  const issues = checkProject(p);
  assert.ok(issues.some((i) => i.code === 'BAD_CORNER_UNIT'), 'the file says the corner is wrong');
  assert.doesNotThrow(() => buildScene(p), 'the 3D still builds');
  assert.doesNotThrow(() => elevationSvg(p, 1), 'the elevation still draws');
  assert.doesNotThrow(() => cutListRows(p), 'the cut list still comes out');
});

test('unit() answers a zero vector instead of throwing, so one bad unit cannot empty the screen', () => {
  const p = migrateProject(JSON.parse(JSON.stringify(bad)));
  const scene = buildScene(p);
  assert.ok(scene.polygons.length + scene.boxes.length >= 0);
});
