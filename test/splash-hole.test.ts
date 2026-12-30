import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SPLASH_GEO_X_SHIFT, SPLASH_GEO_Y_SHIFT, splashAlongFromShape, splashBandShape, splashHoles, trimSegments } from '../src/ui/ThreeView';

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

/**
 * The gate's finding: the hole was in the right y and the wrong place in x — under the window sill the wall showed
 * bare plaster with no joints in it, while the band's joints showed beside the sink.
 *
 * The extruded shape starts at its own corner, so a mesh placed at the wall's midpoint drew the band from the middle
 * of the wall outwards. These tests map a shape coordinate back to millimetres ALONG the wall and compare it with the
 * opening's own place in the plan, on every wall, instead of trusting the pure hole function on its own.
 */
const walls = [
  { index: 0, length: 3600 },
  { index: 1, length: 3000 },
  { index: 2, length: 3600 },
  { index: 3, length: 3000 },
];

test('the band covers its wall end to end, from the corner and not from the middle', () => {
  assert.equal(SPLASH_GEO_X_SHIFT, -0.5, 'the shape is placed by its centre or the band walks off the wall');
  for (const w of walls) {
    assert.equal(splashAlongFromShape(0, 0, w.length), 0, `wall ${w.index}: the band starts at the corner`);
    assert.equal(splashAlongFromShape(1, 0, w.length), w.length, `wall ${w.index}: the band ends at the far corner`);
  }
});

test('a window at 1300..2500 is cut at 1300..2500 on every wall, measured back from the shape', () => {
  // What the drawing code puts in the shape, for a 3600 mm wall.
  const W = 3600;
  const [h] = splashHoles([{ wall: 0, along: 1300, width: 1200, sill: 1100, head: 2100 }], 0, 0, W, 1500);
  assert.ok(h);
  const x0 = (h.a - 0) / W;
  const x1 = (h.b - 0) / W;
  assert.equal(splashAlongFromShape(x0, 0, W), 1300, 'the near edge of the hole is at the near jamb');
  assert.equal(splashAlongFromShape(x1, 0, W), 2500, 'the far edge of the hole is at the far jamb');
  // And the same window carried to a 3000 mm wall keeps its own place, not the wall's middle.
  const [h3] = splashHoles([{ wall: 3, along: 1300, width: 1200, sill: 1100, head: 2100 }], 3, 0, 3000, 1500);
  assert.ok(h3);
  assert.equal(splashAlongFromShape((h3.a - 0) / 3000, 0, 3000), 1300, 'wall 3');
  assert.equal(splashAlongFromShape((h3.b - 0) / 3000, 0, 3000), 2500, 'wall 3');
});

test('the trim stops at the window instead of running across it', () => {
  // The bar was one piece the length of the wall, so it crossed the glass as a thick black line.
  const holes = splashHoles([{ wall: 0, along: 1300, width: 1200, sill: 1100, head: 2100 }], 0, 0, 3600, 1500);
  assert.deepEqual(trimSegments(0, 3600, holes), [{ from: 0, to: 1300 }, { from: 2500, to: 3600 }]);
  // A wall with no opening is still one bar, and a sliver beside a jamb is not a piece of trim.
  assert.deepEqual(trimSegments(0, 3600, []), [{ from: 0, to: 3600 }]);
  assert.deepEqual(trimSegments(0, 3600, [{ a: 10, b: 2500 }]), [{ from: 2500, to: 3600 }]);
});

test('an opening at the very start of the wall does not step the outline twice', () => {
  // The gate's second finding: with the window at along 0 the outline came back to (0, 1) twice, and the extruded
  // side wall of that zero-width spike drew a bright line — the same defect, moved to the band's corner.
  const pts = splashBandShape(0, 3600, 930, 570, [{ a: 0, b: 1200, from: 1100, to: 2100 }]).getPoints();
  for (let i = 1; i < pts.length; i += 1) {
    const p = pts[i], q = pts[i - 1];
    assert.ok(p && q);
    assert.ok(Math.abs(p.x - q.x) > 1e-9 || Math.abs(p.y - q.y) > 1e-9,
      `point ${i} repeats the one before it at (${p.x}, ${p.y})`);
  }
  // And a window in the middle still leaves the band whole at both ends.
  const mid = splashBandShape(0, 3600, 930, 570, [{ a: 1300, b: 2500, from: 1100, to: 2100 }]).getPoints();
  assert.ok(mid.some((v) => Math.abs(v.x - 1300 / 3600) < 1e-9));
  assert.ok(mid.some((v) => Math.abs(v.x - 2500 / 3600) < 1e-9));
});

test('a notch at the very start does not walk the left edge twice', () => {
  const pts = splashBandShape(0, 3600, 930, 570, [{ a: 0, b: 850, from: 1100, to: 2200 }]).getPoints();
  const onLeft = pts.filter((v) => Math.abs(v.x) < 1e-9);
  // Bottom corner, the notch's own start, and nothing else: a third point means the outline went up and came back.
  // The closing point repeats the first, so count the distinct heights: the bottom corner and the notch start.
  const heights = new Set(onLeft.map((v) => v.y.toFixed(6)));
  assert.equal(heights.size, 2, `heights on x = 0: ${[...heights].join(', ')}`);
});
