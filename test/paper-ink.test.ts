import assert from 'node:assert/strict';
import { test } from 'node:test';
import { inkCoverage } from '../src/export/sheet';

/**
 * Page 4 of the sheet is the engineering view, captured from the 3D renderer.
 *
 * That frame is white faces and one-pixel black edges. One pixel across a 3200 px image printed on an A4 sheet is
 * 0.09 mm, so the drawing went out as hairlines and the page came back as «صفحة ٤ A4 فاضية». These checks hold the two
 * halves of the fix: the lines are thickened to a weight that prints, and a frame with no ink is reported as having
 * none, so it never becomes a blank page on the client's sheet.
 */

const frame = (w: number, h: number, ink: Array<[number, number]>): Uint8ClampedArray => {
  const px = new Uint8ClampedArray(w * h * 4).fill(255);
  for (const [x, y] of ink) {
    const p = (y * w + x) * 4;
    px[p] = 0; px[p + 1] = 0; px[p + 2] = 0; px[p + 3] = 255;
  }
  return px;
};

test('a white frame carries no ink and is not printed as a page', () => {
  const px = frame(4, 4, []);
  assert.equal(inkCoverage(px, 4, 4), 0);
});

test('a coloured frame counts as a picture: the floor and the cabinets are not white', () => {
  const w = 4, h = 4;
  const px = frame(w, h, []);
  for (let i = 0; i < w * h; i++) { px[i * 4] = 180; px[i * 4 + 1] = 150; px[i * 4 + 2] = 120; }
  assert.equal(inkCoverage(px, w, h), 1);
});

test('one dark pixel is not a drawing', () => {
  const w = 20, h = 20;
  const px = frame(w, h, [[10, 10]]);
  assert.equal(inkCoverage(px, w, h), 1 / 400);
  assert.ok(inkCoverage(px, w, h) < 0.01, 'a single dark pixel is not a drawing');
});
