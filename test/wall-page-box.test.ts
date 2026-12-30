import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { createProject } from '../src/model/project';
import { elevationSvg } from '../src/render2d/elevationSvg';
import { dropGroup, headerFields, wallPageSvg } from '../src/export/sheet';
import { wallFrames } from '../src/core/room';
import type { Project } from '../src/core/types';

/**
 * «عمود المناسيب مش حاجة زيادة على الرسم — هو الرسم … فهو لازم يبقى جوّه الصندوق، والصندوق هو اللي يتوسّع.»
 *
 * The wall page was cropped with a box typed in the exporter, and the box was smaller than the drawing: the level
 * captions reached past its left edge and the total past its bottom, so the ink was cut off before it was measured.
 * The page printed a wall with no heights on it, and the fit guard — which measures ink inside the box — passed it.
 *
 * These tests hold the page to the drawing's own box, and hold the box to the drawing's own ink.
 */

const reference = (): Project => {
  const raw = JSON.parse(readFileSync(new URL('./fixtures/user-kitchen-4100x3600.kcad.json', import.meta.url), 'utf8'));
  return raw.project ?? raw;
};

const viewBoxOf = (svg: string): [number, number, number, number] => {
  const m = /viewBox="(-?[\d.]+) (-?[\d.]+) ([\d.]+) ([\d.]+)"/.exec(svg);
  assert.ok(m, 'the svg declares a box');
  return [Number(m![1]), Number(m![2]), Number(m![3]), Number(m![4])];
};

test('the wall page keeps the drawing’s own box: the page and the drawing cannot disagree about where the drawing ends', () => {
  const p = reference();
  for (const f of wallFrames(p.room)) {
    const drawing = elevationSvg(p, f.index, { fontScale: 2, keyBand: 'none' });
    const page = wallPageSvg(drawing);
    assert.deepEqual(viewBoxOf(page), viewBoxOf(drawing), `wall ${f.index}: the page's box is the drawing's box`);
  }
});

test('every word on the wall page sits inside its box — the level captions and the total included', () => {
  const p = reference();
  for (const f of wallFrames(p.room)) {
    const page = wallPageSvg(elevationSvg(p, f.index, { fontScale: 2, keyBand: 'none' }));
    const [vx, vy, vw, vh] = viewBoxOf(page);
    const L = Number(/data-wall-w="([\d.]+)"/.exec(page)![1]);
    // Everything that is left is inside the mirrored drawing group, where sheet x = L − drawing x.
    const texts = [...page.matchAll(/<text[^>]*\bx="(-?[\d.]+)"[^>]*\by="(-?[\d.]+)"/g)];
    assert.ok(texts.length > 10, `wall ${f.index}: the page carries its drawing`);
    for (const t of texts) {
      const sx = L - Number(t[1]);
      const sy = Number(t[2]);
      assert.ok(sx >= vx - 1 && sx <= vx + vw + 1, `wall ${f.index}: text at x ${sx.toFixed(0)} inside ${vx.toFixed(0)}..${(vx + vw).toFixed(0)}`);
      assert.ok(sy >= vy - 1 && sy <= vy + vh + 1, `wall ${f.index}: text at y ${sy.toFixed(0)} inside ${vy.toFixed(0)}..${(vy + vh).toFixed(0)}`);
    }
  }
});

test('the wall page keeps the levels, the set-out marks and the total, and drops what belongs to other pages', () => {
  const p = reference();
  const page = wallPageSvg(elevationSvg(p, 0, { fontScale: 2, keyBand: 'none' }));
  for (const kept of ['levels', 'setout', 'chain-total']) assert.match(page, new RegExp(`data-kind="${kept}"`), `the page keeps ${kept}`);
  for (const gone of ['title-block', 'elevation-unit-schedule', 'hardware', 'alu-section', 'legend-row', 'sheet-band', 'elevation-facing', 'points-note']) {
    assert.ok(!page.includes(`data-kind="${gone}"`), `the page drops ${gone}`);
  }
});

test('a group that holds groups is dropped whole, not up to its first inner close', () => {
  const svg = '<svg><g data-kind="a"><g data-kind="b"><text>1</text></g><text>2</text></g><text>3</text></svg>';
  assert.equal(dropGroup(svg, 'a'), '<svg><text>3</text></svg>');
  // A group that is not there leaves the drawing alone.
  assert.equal(dropGroup(svg, 'zz'), svg);
});

test('the header line never prints a hole where a field was dropped', () => {
  // The plan's heading already carries the project name; the rest of the line follows it, with no leading separator.
  assert.equal(headerFields('مطبخ تجربة · 2026-12-30', 'مطبخ تجربة — بورسلين'), '2026-12-30');
  // A missing client is a hole, not a field: it does not print as a dash beside the date.
  assert.equal(headerFields('— · 2026-12-30', 'المسقط العام'), '2026-12-30');
  assert.equal(headerFields('مطبخ · — · 2026-12-30', 'المسقط العام'), 'مطبخ · 2026-12-30');
  // The wall page's title carries no project name, so the whole line prints.
  assert.equal(headerFields('مطبخ · عميل · 2026-12-30', 'حيطة 1'), 'مطبخ · عميل · 2026-12-30');
  // Nothing at all is nothing: no header band, rather than a band with a separator in it.
  assert.equal(headerFields('', 'حيطة 1'), '');
});
