import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SPLASH_GEO_Y_SHIFT, splashHoles } from '../src/ui/ThreeView';

/**
 * «السيراميك بيعدّي قدام فتحة الشباك» — the gate's first finding.
 *
 * The band behind the worktop ran across the window and then, once it was cut, it was cut from the WORKTOP up: a
 * window whose sill is 1100 took 970 mm out of a band that only has 400 mm above that sill. These tests fix the
 * vertical extent of the hole to the opening's own sill and head.
 */
const band = { along0: 0, along1: 3600, worktopTop: 970, bandTop: 1500 };

function only(holes: ReturnType<typeof splashHoles>) {
  assert.equal(holes.length, 1, `expected one hole, got ${holes.length}`);
  const h = holes[0];
  assert.ok(h);
  return h;
}

test('a window cut starts at its sill, so 400 mm comes out and not 970', () => {
  const h = only(splashHoles([{ wall: 0, along: 1300, width: 1200, sill: 1100, head: 2100 }], 0, band.along0, band.along1, band.bandTop));
  assert.equal(h.from, 1100, 'the hole must start at the sill');
  // What the cut actually removes from the band: the band ends at the wall units, the window at its head.
  const cut = Math.min(h.to, band.bandTop) - Math.max(h.from, band.worktopTop);
  assert.equal(cut, 400, `the cut is ${cut} mm of a 530 mm band, not 970`);
  assert.equal(Math.max(h.from, band.worktopTop) - band.worktopTop, 130, 'the tiles under the sill stay');
});

test('a door that reaches the floor is cut from the floor, not from the sill field being zero by accident', () => {
  const h = only(splashHoles([{ wall: 2, along: 700, width: 900, sill: 0, head: 2100 }], 2, 0, 3600, 1500));
  assert.deepEqual({ a: h.a, b: h.b, from: h.from, to: h.to }, { a: 700, b: 1600, from: 0, to: 2100 });
});

test('an opening above the band leaves no hole, and another wall is not touched', () => {
  assert.deepEqual(splashHoles([{ wall: 0, along: 200, width: 600, sill: 1500, head: 2200 }], 0, 0, 3600, 1500), []);
  assert.deepEqual(splashHoles([{ wall: 1, along: 200, width: 600, sill: 1000, head: 2200 }], 0, 0, 3600, 1500), []);
});

test('a hole is clamped to the wall it is cut in, and a sliver is dropped', () => {
  const h = only(splashHoles([{ wall: 0, along: -300, width: 900, sill: 1000, head: 2100 }], 0, 0, 3600, 1500));
  assert.deepEqual({ a: h.a, b: h.b }, { a: 0, b: 600 }, 'the hole does not run past the start of the wall');
  const t = only(splashHoles([{ wall: 0, along: 3500, width: 900, sill: 1000, head: 2100 }], 0, 0, 3600, 1500));
  assert.deepEqual({ a: t.a, b: t.b }, { a: 3500, b: 3600 }, 'the hole does not run past the end of the wall');
  assert.deepEqual(splashHoles([{ wall: 0, along: 3600, width: 900, sill: 1000, head: 2100 }], 0, 0, 3600, 1500), []);
});

test('the extruded band stands on the worktop, not 285 mm above it', () => {
  // How the mesh is placed: centre of the band. How the shape is built: 0..1 from the worktop.
  const worktopTop = 935;
  const height = 570;
  const centre = worktopTop + height / 2;
  assert.equal(centre + SPLASH_GEO_Y_SHIFT * height, worktopTop, 'the bottom edge is not on the worktop');
  assert.equal(centre + (SPLASH_GEO_Y_SHIFT + 1) * height, worktopTop + height, 'the top edge misses the trim');
});
