import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULT_FINISHES, finishesOf, floorTileRepeat, JOINT_SIZES, jointMm, TRIM_SIZES, trimMm } from '../src/core/finish';
import { buildScene } from '../src/render3d/scene';
import { sampleKitchen } from '../src/model/sample';
import { checkProject } from '../src/core/checks';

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

test('the trim is 8, 10 or 12 mm and an old file gets 12', () => {
  assert.deepEqual([...TRIM_SIZES], [8, 10, 12]);
  assert.equal(trimMm(8), 8);
  assert.equal(trimMm(9), 12);
  assert.equal(trimMm(undefined), 12);
  const fin = finishesOf({} as never);
  assert.equal(fin.backsplash.trimMm, 12);
  assert.equal(fin.backsplash.trimColour, 'aluminium');
});

test('the floor is a slab, not a sheet, so a doorway shows a threshold', () => {
  const p = sampleKitchen();
  const scene = buildScene(p);
  const floor = scene.polygons.find((q) => q.id === 'floor');
  assert.ok(floor, 'the floor polygon exists');
  assert.equal(floor!.z1, 0);
  assert.equal(floor!.z0, -20);
});

test('the same tile in two sizes is said out loud once', () => {
  const p = sampleKitchen();
  p.finishes = {
    floor: { colour: '#EDEAE4', kind: 'tile', tileMm: 600, jointMm: 3 },
    backsplash: { colour: '#EDEAE4', kind: 'tile', tile: '600x300', jointMm: 3, trimMm: 12, trimColour: 'aluminium' },
  } as never;
  const warn = checkProject(p).filter((i) => i.code === 'TILE_MISMATCH');
  assert.equal(warn.length, 1);
  assert.equal(warn[0]!.severity, 'warning');
  assert.equal(warn[0]!.data.floorTile, 600);
  assert.equal(warn[0]!.data.wallTile, 300);

  // Two different tiles are two different tiles: no warning.
  p.finishes = { floor: { colour: '#DCD6C8', kind: 'tile', tileMm: 600, jointMm: 3 } } as never;
  assert.equal(checkProject(p).filter((i) => i.code === 'TILE_MISMATCH').length, 0);
});
