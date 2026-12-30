import test from 'node:test';
import assert from 'node:assert/strict';
import { pageScaleFor, viewScaleLabels } from '../src/export/sheet';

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
