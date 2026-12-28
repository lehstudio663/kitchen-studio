import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULT_FINISHES, finishesOf, splashTileRepeat, TILE_SIZES, tileSize } from '../src/core/finish';

/**
 * Conformance item 64: the wall behind the worktop is a tile he chooses, not one colour.
 *
 * The fault this pins: the 3D band was built once with a single photo of long white tiles, so the tile row in the
 * materials tab changed the label and nothing on screen. These tests fix the arithmetic that puts the joint on the
 * size he bought, and the reconciliation that keeps an old project opening on the wall it was drawn with.
 */
test('the three sizes the owner ruled on, in millimetres', () => {
  assert.deepEqual(TILE_SIZES.map((t) => t.id), ['600x300', '600x600', '300x900']);
  assert.deepEqual(tileSize('600x300'), { w: 600, h: 300 });
  assert.deepEqual(tileSize('300x900'), { w: 300, h: 900 });
  assert.deepEqual(tileSize(undefined), { w: 600, h: 300 });
});

test('a 2400 x 600 band is counted in tiles, so the size moves the joint', () => {
  const band = { lenMm: 2400, heightMm: 600 };
  const bs = DEFAULT_FINISHES.backsplash;
  const small = splashTileRepeat(band.lenMm, band.heightMm, { ...bs, tile: '600x300' });
  const square = splashTileRepeat(band.lenMm, band.heightMm, { ...bs, tile: '600x600' });
  const tall = splashTileRepeat(band.lenMm, band.heightMm, { ...bs, tile: '300x900' });
  // Four 600 mm tiles across is one repeat of a four-tile canvas; the same band in 300 mm tiles is two.
  assert.ok(Math.abs(small.x - 1) < 1e-9, `600x300 x ${small.x}`);
  assert.ok(Math.abs(small.y - 0.5) < 1e-9, `600x300 y ${small.y}`);
  assert.ok(Math.abs(square.x - 1) < 1e-9, `600x600 x ${square.x}`);
  assert.ok(Math.abs(square.y - 0.25) < 1e-9, `600x600 y ${square.y}`);
  assert.ok(Math.abs(tall.x - 2) < 1e-9, `300x900 x ${tall.x}`);
  assert.ok(Math.abs(tall.y - 1 / 6) < 1e-9, `300x900 y ${tall.y}`);
  // A 60x30 and a 60x60 share their width and differ in height; a 30x90 differs in both. All three are distinct walls.
  const pairs = [small, square, tall].map((r) => `${r.x.toFixed(4)}x${r.y.toFixed(4)}`);
  assert.equal(new Set(pairs).size, 3, pairs.join(' '));
});

test('a plain band and a bare wall stay off the tile grid', () => {
  const plain = splashTileRepeat(2400, 600, { colour: '#EDEAE4', kind: 'plain', jointMm: 3, trimMm: 12, trimColour: 'aluminium' });
  const wall = splashTileRepeat(2400, 600, { colour: '#EDEAE4', kind: 'wall', jointMm: 3, trimMm: 12, trimColour: 'aluminium' });
  assert.deepEqual(plain, wall);
  assert.ok(Math.abs(plain.x - 1) < 1e-9);
  assert.ok(Math.abs(plain.y - 0.25) < 1e-9);
});

test('an old project opens on tiles at 60x30 rather than nothing', () => {
  const fin = finishesOf({} as never);
  assert.equal(fin.backsplash.kind, 'tile');
  assert.equal(fin.backsplash.tile, '600x300');
});

test('a chosen size and colour survive a read', () => {
  const fin = finishesOf({ finishes: { backsplash: { colour: '#C9CDD2', kind: 'tile', tile: '300x900' } } } as never);
  assert.deepEqual(fin.backsplash, { colour: '#C9CDD2', kind: 'tile', tile: '300x900', jointMm: 3, trimMm: 12, trimColour: 'aluminium' });
});
