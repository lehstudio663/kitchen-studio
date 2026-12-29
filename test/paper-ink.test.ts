import assert from 'node:assert/strict';
import { test } from 'node:test';
import { thickenInk } from '../src/export/sheet';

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

test('a white frame carries no ink and is left alone', () => {
  const px = frame(4, 4, []);
  assert.equal(thickenInk(px, 4, 4), 0);
  assert.deepEqual([...px].filter((v, i) => i % 4 === 0), [255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255]);
});

test('a one-pixel line is thickened to three, which is 0.28 mm on the sheet', () => {
  const w = 9, h = 9;
  const px = frame(w, h, [[4, 4]]);
  const ink = thickenInk(px, w, h, 1);
  assert.equal(ink, 1 / 81);
  const dark = (x: number, y: number): boolean => px[(y * w + x) * 4] === 0;
  // the single pixel became the 3x3 block round it, and nothing beyond
  assert.equal([dark(3, 3), dark(4, 3), dark(5, 3), dark(3, 4), dark(4, 4), dark(5, 4), dark(3, 5), dark(4, 5), dark(5, 5)].filter(Boolean).length, 9);
  assert.equal(dark(2, 4), false);
  assert.equal(dark(4, 2), false);
});

test('a long line grows sideways only, so the drawing does not smear', () => {
  const w = 11, h = 5;
  const px = frame(w, h, Array.from({ length: 7 }, (_, i) => [2 + i, 2] as [number, number]));
  thickenInk(px, w, h, 1);
  const dark = (x: number, y: number): boolean => px[(y * w + x) * 4] === 0;
  assert.equal(dark(5, 1), true);
  assert.equal(dark(5, 3), true);
  assert.equal(dark(5, 0), false);
  assert.equal(dark(5, 4), false);
});

test('the window pane is a surface, not ink: a blue-grey fill keeps its colour', () => {
  const w = 3, h = 3;
  const px = frame(w, h, []);
  // 0xC6D6DE, the pane the technical view paints
  for (let i = 0; i < w * h; i++) {
    px[i * 4] = 0xc6; px[i * 4 + 1] = 0xd6; px[i * 4 + 2] = 0xde;
  }
  assert.equal(thickenInk(px, w, h), 0);
  assert.deepEqual([px[0], px[1], px[2]], [0xc6, 0xd6, 0xde]);
});
