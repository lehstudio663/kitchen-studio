import test from 'node:test';
import assert from 'node:assert/strict';
import { drawnScaleOf, pageScaleFor, scaleNoteFor, shouldRetryPaint, viewScaleLabels } from '../src/export/sheet';
import { wallRingFallback } from '../src/render2d/planSvg';

/**
 * A view's scale is computed from the view, never typed beside it.
 *
 * The sheet used to print one page scale over every drawing on the page, and read a view's own number out of an
 * attribute that a person wrote. A 1:2 section came out labelled 1:60 because the page's scale won. A workshop
 * measures off that number, so it has to come from the geometry.
 */

const view = (name: string, mmPerUnit: number, at: string): string =>
  `<g data-view-mm="${mmPerUnit}" data-view-name="${name}" data-view-at="${at}"><rect width="10" height="10"/></g>`;

test('three views at three scales each get their own label', () => {
  // perMm is the sheet's own paper pixels per SVG unit; 10 SVG units = 10 mm of paper.
  const perMm = 1;
  // A ratio of 1:N means one paper millimetre is N millimetres of kitchen. With one SVG unit on ten of paper
  // (perMm 1), a view drawn at 0.2 world mm per unit prints at 1:2.
  const src = `<svg>${view('قطاع الضلفة', 0.2, '10,10')}${view('واجهة', 2, '200,10')}${view('مسقط', 20, '400,10')}</svg>`;
  const labels = viewScaleLabels(src, perMm);
  assert.equal(labels.length, 3);
  assert.deepEqual(labels.map((l) => l.ratio), [2, 20, 200], 'each ratio is 10 * mmPerUnit / perMm');
  assert.deepEqual(labels.map((l) => l.name), ['قطاع الضلفة', 'واجهة', 'مسقط']);
});

test('one label never serves three views', () => {
  const perMm = 1;
  const src = `<svg>${view('أ', 0.2, '0,0')}${view('ب', 2, '0,50')}${view('ج', 20, '0,100')}</svg>`;
  const labels = viewScaleLabels(src, perMm);
  assert.equal(new Set(labels.map((l) => l.ratio)).size, 3, 'three different ratios, three different labels');
});

test('a page with more than one scale prints no page scale', () => {
  const perMm = 1;
  const src = `<svg>${view('أ', 0.2, '0,0')}${view('ب', 2, '0,50')}</svg>`;
  assert.equal(pageScaleFor(src, perMm), null, 'two scales on one page: no single page scale');
});

test('a page whose views share one scale prints it once', () => {
  const perMm = 1;
  const src = `<svg>${view('أ', 2, '0,0')}${view('ب', 2, '0,50')}</svg>`;
  assert.equal(pageScaleFor(src, perMm), 20);
});

test('a table says بلا مقياس rather than nothing', () => {
  const src = '<svg><g data-no-scale="1"><text>جدول</text></g></svg>';
  assert.equal(pageScaleFor(src, 1), 0, '0 means "no scale", and the sheet prints بلا مقياس');
});

test('the note a page prints: a table says بلا مقياس, a mixed page says nothing', () => {
  const table = '<svg data-no-scale="1"><g><text>جدول الضلف</text></g></svg>';
  assert.equal(scaleNoteFor(table, 1, 20), 'بلا مقياس');
  const single = `<svg>${view('واجهة', 2, '0,0')}</svg>`;
  assert.equal(scaleNoteFor(single, 1, 20), 'مقياس الصفحة: 1:20');
  const mixed = `<svg>${view('واجهة', 2, '0,0')}${view('قطاع الضلفة', 0.2, '0,50')}</svg>`;
  assert.equal(scaleNoteFor(mixed, 1, 20), '', 'two scales: no page scale at all');
});

/**
 * The number a page prints is the number it is drawn at.
 *
 * `printedScale` and the drawing's placement are two numbers written from one variable, which is the kind of pair that
 * drifts: the page once said 1:10 while the drawing inside was placed at 1:13.1, and a workshop that measured with the
 * printed number was 31% out on every piece. The export now refuses to build a page whose two numbers disagree; these
 * are the two sides of that check, read off a page string the way the export reads them.
 */
const page = (dataScale: number, transform: number, unitPerMm = 1): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2970 2100" width="297.0mm" height="210.0mm"`
  + ` data-scale="${dataScale}" data-page-units-per-mm="10" data-unit-per-mm="${unitPerMm}">`
  + `<g transform="translate(120.00 90.00) scale(${transform.toFixed(6)}) translate(-0.00 -0.00)"><rect x="0" y="0" width="700" height="600"/></g></svg>`;

test('the drawn scale of a page equals the scale it prints', () => {
  // A 1:30 page is drawn at 10/(30 x 1) = 0.3333 page units per drawing unit.
  assert.equal(Number((drawnScaleOf(page(30, 10 / 30)) ?? NaN).toFixed(2)), 30);
  // A detail page draws at 1.5 units per millimetre of cabinet: the same 1:30 needs a different transform, and the
  // function reads the unit count rather than assuming one.
  assert.equal(Number((drawnScaleOf(page(30, 10 / (30 * 1.5), 1.5)) ?? NaN).toFixed(2)), 30);
  assert.equal(drawnScaleOf('<svg viewBox="0 0 1 1"></svg>'), null, 'no transform, no claim');
});

test('a page whose two numbers drift apart is caught', () => {
  // The shape of the old fault: the footer says 1:30 and the drawing is placed as if it were 1:20.
  const drifted = page(30, 10 / 20);
  const drawn = drawnScaleOf(drifted) ?? NaN;
  assert.equal(Number(drawn.toFixed(2)), 20);
  assert.ok(Math.abs(drawn - 30) > 30 * 0.005, 'the export throws on this page: 1:30 printed, 1:20 drawn');
  // And the other direction, the one the sheet actually shipped once: printed smaller than drawn.
  const other = page(10, 10 / 13.1);
  assert.ok(Math.abs((drawnScaleOf(other) ?? NaN) - 10) > 0.05);
});

/**
 * The paint retry may not eat a verdict.
 *
 * `raster` retries a failed paint once, for the canvas that could not be allocated. That catch also swallowed the
 * verdict that a page prints off its own edge: a page shifted 1200 units past its paper exported clean and the guard
 * said nothing. A check whose failure is caught is a check that reports «fine» without looking.
 */
test('the paint retry keeps the verdict and retries only the allocation', () => {
  assert.equal(shouldRetryPaint(new Error('ink on the page\'s right edge at 542 — something is printed off the paper')), false);
  assert.equal(shouldRetryPaint(new Error('Failed to execute \'drawImage\' on \'CanvasRenderingContext2D\'')), true);
  assert.equal(shouldRetryPaint('boom'), true);
});

/**
 * A wall's number steps FURTHER from its wall when there is no gap, never nearer.
 *
 * The rule lived as `Math.max(off, ...depths)` inside the search, where it was right for the numbers it saw and read
 * wrong to anyone else: a `Math.max` over a negative start returns the nearer value, so a caller who passed a distance
 * on the other side of the wall would have got the opposite of the name. The direction is the function now.
 */
test('the wall-ring fallback only ever moves the ring away from its wall', () => {
  assert.equal(wallRingFallback(250, [600, 400], 55), 745, 'past the deepest cabinet plus the ring and a gap');
  assert.equal(wallRingFallback(900, [600], 55), 900, 'a ring already further out than any cabinet stays put');
  assert.equal(wallRingFallback(250, [], 55), 250, 'a wall with no cabinets keeps its distance');
  // The direction, stated: whatever the start, the answer is never nearer the wall than the start.
  for (const start of [-400, -50, 0, 120, 2000]) {
    assert.ok(wallRingFallback(start, [600], 55) >= start, `start ${start} must not come back nearer`);
  }
});
