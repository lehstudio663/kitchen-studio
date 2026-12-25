import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULT_FINISHES, finishesOf, floorTileRepeat, JOINT_SIZES, jointMm } from '../src/core/finish';

/**
 * The floor's tile size was a number in the materials tab that reached nothing: the slab in the 3D was one flat
 * colour, so a 300 mm floor and a 900 mm floor were the same floor. These pin the arithmetic and the repair a stored
 * file needs before the drawing can trust its joint.
 */
test('a 4000 x 3600 room counts its tiles', () => {
  const a = floorTileRepeat(4000, 3600, 600);
  assert.ok(Math.abs(a.x - 4000 / 1200) < 1e-9, `600 x ${a.x}`);
  assert.ok(Math.abs(a.y - 3600 / 1200) < 1e-9, `600 y ${a.y}`);
  const b = floorTileRepeat(4000, 3600, 300);
  assert.ok(Math.abs(b.x - 4000 / 600) < 1e-9, `300 x ${b.x}`);
  assert.ok(b.x > a.x * 1.9, 'a 300 mm floor is nearly twice the tiles of a 600 mm one');
});

test('a tile size of zero or nothing falls back instead of dividing by it', () => {
  const r = floorTileRepeat(4000, 3600, 0);
  assert.ok(Number.isFinite(r.x) && Number.isFinite(r.y));
  assert.ok(Math.abs(r.x - 4000 / 1200) < 1e-9);
});

test('the joint is one of the three that are sold', () => {
  assert.deepEqual([...JOINT_SIZES], [2, 3, 5]);
  assert.equal(jointMm(2), 2);
  assert.equal(jointMm(5), 5);
  assert.equal(jointMm(4), 3);
  assert.equal(jointMm(undefined), 3);
});

test('an old floor opens on a 3 mm joint, and a chosen one survives', () => {
  assert.equal(finishesOf({} as never).floor.jointMm, 3);
  assert.equal(DEFAULT_FINISHES.backsplash.jointMm, 3);
  const fin = finishesOf({ finishes: { floor: { colour: '#DCD6C8', kind: 'tile', tileMm: 900, jointMm: 5 } } } as never);
  assert.deepEqual(fin.floor, { colour: '#DCD6C8', kind: 'tile', tileMm: 900, jointMm: 5 });
});
