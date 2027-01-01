import assert from 'node:assert/strict';
import test from 'node:test';
import { pageEdgeVerdict, shouldRetryPaint } from '../src/export/sheet';

/**
 * A page with ink on its own edge does not ship.
 *
 * The export paints every page and reads four thin strips off it; the verdict on those strips is the one thing that
 * stops a sheet whose words are cut off at the paper's edge. It was written inside the painter, where no test could
 * reach it, and the painter's retry-once `catch` then swallowed it — a page shifted 1200 units past its paper exported
 * clean and the guard said nothing. The decision is a pure function now: the pixels come in, the verdict comes out.
 *
 * White is 255 on all three channels and the page is painted white before the drawing goes on it, so the strips of a
 * clean page are white end to end.
 */
const white = (n: number): number[] => Array.from({ length: n * 4 }, () => 255);

test('a clean page has no edge verdict', () => {
  assert.equal(pageEdgeVerdict([
    { side: 'top', px: white(10) },
    { side: 'bottom', px: white(10) },
    { side: 'left', px: white(10) },
    { side: 'right', px: white(10) },
  ]), null);
});

test('ink on the edge is named, with the side it is on', () => {
  const right = white(10);
  // one dark pixel in the strip: the last thing before the paper's edge
  right[8 * 4] = 40; right[8 * 4 + 1] = 40; right[8 * 4 + 2] = 40;
  const verdict = pageEdgeVerdict([
    { side: 'top', px: white(10) },
    { side: 'bottom', px: white(10) },
    { side: 'left', px: white(10) },
    { side: 'right', px: right },
  ]);
  assert.ok(verdict, 'a page with ink on its edge has a verdict');
  assert.match(verdict!, /right edge/);
  assert.match(verdict!, /printed off the paper/);
});

test('the verdict is not swallowed by the paint retry', () => {
  // `raster` retries a failed paint once. The retry may not eat the verdict, and the two are tied by this string:
  // `shouldRetryPaint` keeps anything that starts with «ink on the page» out of the retry path.
  const right = white(4);
  right[0] = 0; right[1] = 0; right[2] = 0;
  const verdict = pageEdgeVerdict([{ side: 'right', px: right }]);
  assert.ok(verdict);
  assert.equal(shouldRetryPaint(new Error(verdict!)), false, 'the verdict reaches the caller, it is not retried');
});
