import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { fitPage, wallPageSvg } from '../src/export/sheet';
import { elevationSvg } from '../src/render2d/elevationSvg';
import { planSvg } from '../src/render2d/planSvg';
import { unitDetailSvg } from '../src/render2d/unitDetailSvg';
import { wallFrames } from '../src/core/room';
import type { Project } from '../src/core/types';

/**
 * «الصفحة تطبع السلّم اللي رُسمت بيه فعلًا.»
 *
 * A printed scale is a promise: a fitter with a rule measures 10 mm on the paper, multiplies by ten and cuts. A page
 * that says 1:10 over a drawing at 1:20 halves every number he takes off it, and a kitchen cut to half size is not a
 * defect, it is a rebuild. The scale the page declares, the transform it placed the drawing with, and the drawing's
 * own units per millimetre have to be the same number - the page has no other way to be right.
 */

const reference = (): Project => {
  const raw = JSON.parse(readFileSync(new URL('./fixtures/user-kitchen-4100x3600.kcad.json', import.meta.url), 'utf8'));
  return raw.project ?? raw;
};

/** The scale the page prints, and the scale its own geometry is drawn at. */
function scalesOf(page: string, src: string): { printed: number; drawn: number } {
  const printed = Number(/\sdata-scale="([\d.]+)"/.exec(page)?.[1] ?? 0);
  const transform = Number(/scale\(([\d.]+)\)/.exec(page)?.[1] ?? 0);
  const upm = Number(/\sdata-unit-per-mm="([\d.]+)"/.exec(src)?.[1] ?? '1') || 1;
  return { printed, drawn: transform > 0 ? 10 / (transform * upm) : 0 };
}

const check = (name: string, page: string, src: string): void => {
  const { printed, drawn } = scalesOf(page, src);
  assert.ok(printed > 0, `${name}: the page declares no scale and prints no number`);
  assert.ok(drawn > 0, `${name}: the page has no transform, so nothing is drawn`);
  assert.ok(Math.abs(drawn - printed) / printed <= 0.01,
    `${name}: the page prints 1:${printed} and is drawn at 1:${drawn.toFixed(2)} - ${(Math.abs(drawn - printed) / printed * 100).toFixed(0)}% out`);
};

test('every page that states a scale is drawn at that scale, within 1%', async () => {
  const p = reference();
  check('المسقط العام', await fitPage(planSvg(p, { fontScale: 2, legend: false }), 'المسقط العام'), planSvg(p, { fontScale: 2, legend: false }));
  for (const f of wallFrames(p.room)) {
    const raw = wallPageSvg(elevationSvg(p, f.index, { fontScale: 2, keyBand: 'none' }));
    check(`واجهة حيطة ${f.index + 1}`, await fitPage(raw, `واجهة حيطة ${f.index + 1}`), raw);
  }
  let details = 0;
  for (const u of p.units) {
    const raw = unitDetailSvg(p, u.id);
    if (!raw) continue;
    details += 1;
    check(`تفصيل ${u.id} (${u.name})`, await fitPage(raw, `تفصيل ${u.name}`), raw);
  }
  assert.ok(details > 30, `every cabinet has a detail page (${details} built)`);
});

test('a table states no scale, and says «بلا مقياس» on its face instead', async () => {
  const p = reference();
  const { doorSchedulePages } = await import('../src/render2d/doorScheduleSvg');
  const pages = doorSchedulePages(p);
  assert.ok(pages.length > 0, 'the schedule has pages');
  for (const raw of pages) {
    const page = await fitPage(raw, 'جدول الضلف');
    assert.equal(Number(/\sdata-scale="([\d.]+)"/.exec(page)?.[1] ?? -1), 0, 'a table declares no scale');
    assert.ok(/بلا مقياس/.test(page.replace(/[\u200e\u200f\u061c\u202a-\u202e\u2066-\u2069]/g, '')), 'and it says so where the scale would be');
  }
});
