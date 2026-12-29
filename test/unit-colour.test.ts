import { test } from 'node:test';
import assert from 'node:assert/strict';
import { migrateProject } from '../src/model/project';
import { buildScene } from '../src/render3d/scene';
import { elevationSvg } from '../src/render2d/elevationSvg';
import { setFinish } from '../src/model/commands';

/**
 * A unit's own colour.
 *
 * The default is «زي الطبقة»: the unit follows the base or wall finish. A unit with its own colour keeps it, in the
 * 3D and on the elevation, and a change to the layer finish leaves that unit exactly as it was.
 */
const kitchen = () => migrateProject({
  version: 1, id: 'p6', name: 'unit colour', room: [{ x: 0, y: 0 }, { x: 4000, y: 0 }, { x: 4000, y: 3000 }, { x: 0, y: 3000 }],
  ceilingHeight: 2800, wallThickness: 100, openings: [], columns: [], points: [], units: [
    { shape: 'straight', id: 'b1', name: 'سفلي', category: 'base', wall: 0, along: 0, width: 900, depth: 600, height: 820, elevation: 80, doors: 2, colour: '#123456' },
    { shape: 'straight', id: 'b2', name: 'سفلي تاني', category: 'base', wall: 0, along: 1000, width: 900, depth: 600, height: 820, elevation: 80, doors: 2 },
  ],
  settings: { windowClearance: 0, minUnitWidth: 200 },
} as never);

test('the 3D draws a unit in its own colour and its neighbour in the layer colour', () => {
  const scene = buildScene(kitchen());
  const mine = scene.polygons.filter((q) => q.unitId === 'b1' && (q.cue ?? '').includes('front'));
  const theirs = scene.polygons.filter((q) => q.unitId === 'b2' && (q.cue ?? '').includes('front'));
  assert.ok(mine.length > 0 && theirs.length > 0);
  for (const q of mine) assert.equal(q.colour, '#123456', 'the unit keeps its own colour');
  for (const q of theirs) assert.equal(q.colour, undefined, 'the neighbour follows the layer');
});

test('the elevation fills the unit with its own colour', () => {
  const svg = elevationSvg(kitchen(), 0);
  assert.ok(svg.includes('#123456'), 'the unit colour is on the drawing');
});

test('changing the layer colour leaves a unit with its own colour alone', () => {
  const p = setFinish('base', { colour: '#ABCDEF' })(kitchen());
  const scene = buildScene(p);
  const mine = scene.polygons.filter((q) => q.unitId === 'b1' && (q.cue ?? '').includes('front'));
  const theirs = scene.polygons.filter((q) => q.unitId === 'b2' && (q.cue ?? '').includes('front'));
  for (const q of mine) assert.equal(q.colour, '#123456', 'its own colour survives a layer change');
  for (const q of theirs) assert.equal(q.colour, undefined, 'and the neighbour now reads the new layer colour');
});
