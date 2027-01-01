/* م٦: orbit and zoom work in the three 3D modes, and the room cannot be lost.
 *
 * Measured on his kitchen in the browser (360x800 CSS, DPR 2): a 140 px drag turns the room - 32.5% of the pixels in the
 * drawing area change - and twelve hard pans land the camera target exactly on the room's own edge ({0, 2.8, 0} for a
 * 4100 x 3600 room), so a thumb held on the glass cannot walk the kitchen out of the frame.
 *
 * In the sheet modes there is no camera at all: the canvas is hidden and takes no pointer events, which the elevation
 * test already holds. What is held here is the clamp, the gesture, and the bounds the pinch uses.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { zoomBounds } from '../src/ui/ThreeView';

const src = () => readFileSync(new URL('../src/ui/ThreeView.tsx', import.meta.url), 'utf8');

test('the pan is clamped to the room, not left to run off the edge', () => {
  const s = src();
  assert.ok(/o\.target\.x = Math\.min\(cx \+ halfX, Math\.max\(cx - halfX, o\.target\.x\)/.test(s), 'the pan clamps x');
  assert.ok(/o\.target\.z = Math\.min\(cz \+ halfZ, Math\.max\(cz - halfZ, o\.target\.z\)/.test(s), 'the pan clamps z');
  assert.ok(/o\.target\.y = Math\.min\(cy \+ halfY, Math\.max\(0\.2, o\.target\.y\)/.test(s), 'the pan clamps y, and never goes under the floor');
});

test('the pinch is bounded by the room\'s own size, not by a constant', () => {
  const s = src();
  assert.ok(/zoomBounds\(\s*\{ w: mm\(data\.bounds\.maxX - data\.bounds\.minX\)/.test(s), 'the pinch asks zoomBounds for this room');
  assert.ok(/o\.radius = Math\.min\(zb\.max, Math\.max\(zb\.min, \(radiusStart \* pinchStart\)/.test(s), 'the radius is clamped on every pinch');
});

test('the gesture belongs to the view, not to the page', () => {
  assert.ok(/touchAction: 'none'/.test(src()), 'the canvas takes the drag instead of scrolling the tab');
});

test('the orbit stops at the arc rather than springing back, and the eye stays out of the room', () => {
  const s = src();
  assert.ok(/o\.theta = Math\.min\(Math\.max\(t, c\.min\), c\.max\)/.test(s), 'the azimuth is a hard stop');
  assert.ok(/o\.phi = Math\.min\(Math\.PI \/ 2\.02, Math\.max\(0\.05, o\.phi - dy \* 0\.006\)\)/.test(s), 'the elevation is bounded above and below');
});

test('the bounds themselves are a function of the room and the lens', () => {
  const b = zoomBounds({ w: 4.1, d: 3.6, h: 2.8 }, 55, 360 / 659);
  assert.ok(b.min > 0 && b.max > b.min, 'there is a floor and a ceiling');
  assert.ok(b.min >= 1.2, 'the floor is the fit distance, so a pinch cannot walk the eye into the room');
  const wide = zoomBounds({ w: 4.1, d: 3.6, h: 2.8 }, 55, 1.6);
  assert.ok(wide.min <= b.min, 'a wide screen stands closer than a narrow one');
});
