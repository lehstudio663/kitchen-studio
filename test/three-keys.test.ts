import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildScene } from '../src/render3d/scene';
import { framingKey, sceneKeepIds } from '../src/render3d/keys';
import { createProject } from '../src/model/project';
import { addUnit, updateUnit } from '../src/model/commands';
import type { StraightUnit } from '../src/core/types';

/**
 * ChatGPT, panel round 1, on the 3D view. The camera framing effect depended only on the room's bounds, so
 * moving the kitchen inside an unchanged room left the camera looking at where it used to be. These pin the
 * key the effect now depends on: any move changes it, and a change that does not move the kitchen does not.
 */
const base = (id: string, along: number, width: number): StraightUnit => ({
  shape: 'straight', id, name: 'base', category: 'base', wall: 0, along, width, depth: 600, height: 900, elevation: 0,
});

test('the 3D camera re-frames when a unit moves, and only then', () => {
  const room = createProject({ name: 'three', width: 3000, length: 2400 });
  const withUnit = addUnit(base('a', 0, 600) as never)(room);
  const key0 = framingKey(buildScene(withUnit));
  const moved = updateUnit('a', { along: 1200 } as never)(withUnit);
  const key1 = framingKey(buildScene(moved));
  assert.notEqual(key1, key0, 'moving a unit must change the framing key');
  const same = framingKey(buildScene(withUnit));
  assert.equal(same, key0, 'nothing moved, nothing changes');
});

test('the 3D scene keeps its corner extrusions and marble slabs out of the clean-up', () => {
  let p = createProject({ name: 'three', width: 3000, length: 2400 });
  p = addUnit(base('a', 0, 600) as never)(p);
  const data = buildScene(p);
  const keep = sceneKeepIds(data, p);
  for (const poly of data.polygons) assert.ok(keep.has(poly.id), `polygon ${poly.id} must be kept`);
  assert.ok([...keep].some((id) => id.startsWith('worktop-')), 'the marble slabs must be kept');
});
