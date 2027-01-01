import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { migrateProject } from '../src/model/project';
import { planSvg } from '../src/render2d/planSvg';

/**
 * A point mark and a unit's width line read one register.
 *
 * The mark is placed against `takenLabels` before any unit is drawn; the width line was placed against `roomLabels`,
 * which the mark never wrote to. So the two never met, and on the 2400 fixture the water point's «م» printed under
 * «700» — a symbol the reader could not see, on the page that tells him where the water comes from. A unit's width
 * is on its elevation and in the table; the mark is on the plan once. When they meet, the width steps aside.
 *
 * The boxes here are the ones the drawing works with, not a raster: the mark's circle plus its ring, the width's
 * counted text box. The shipped-page check (ink, in the browser) is the one that decides; this keeps it from coming
 * back.
 */
const plan = (): string => {
  const p = migrateProject(JSON.parse(readFileSync(new URL('./fixtures/user-kitchen-2400x2100.kcad.json', import.meta.url), 'utf8')));
  return planSvg(p, { fontScale: 2, legend: false });
};

const num = (tag: string, k: string): number => Number(new RegExp(`${k}="(-?[\\d.]+)"`).exec(tag)?.[1] ?? NaN);

test('a unit width line never lands on a point mark', () => {
  const svg = plan();
  const marks: Array<{ x0: number; y0: number; x1: number; y1: number }> = [];
  for (const g of svg.matchAll(/<g data-kind="point"[\s\S]*?<\/g>/g)) {
    const circle = /<circle [^>]*>/.exec(g[0])?.[0] ?? '';
    const cx = num(circle, 'cx'), cy = num(circle, 'cy'), r = num(circle, 'r'), sw = num(circle, 'stroke-width');
    const reach = r + sw / 2;
    marks.push({ x0: cx - reach, y0: cy - reach, x1: cx + reach, y1: cy + reach });
  }
  const sizes = [...svg.matchAll(/<text [^>]*data-kind="unit-size"[^>]*>/g)].map((m) => m[0]);
  assert.ok(marks.length > 0, 'the fixture carries point marks — a test that finds none proves nothing');
  // The width is not allowed to be solved by deleting it: it is on this page or the page lost a number.
  assert.ok(/data-kind="unit-size"[^>]*>700</.test(svg), 'the 700 unit beside the water point still prints its width');
  for (const tag of sizes) {
    const fs = num(tag, 'font-size'), x = num(tag, 'x'), y = num(tag, 'y');
    const w = 6 * fs * 0.6, h = fs;
    const box = { x0: x - w / 2, y0: y - h, x1: x + w / 2, y1: y + h * 0.3 };
    for (const m of marks) {
      const hit = box.x0 < m.x1 && box.x1 > m.x0 && box.y0 < m.y1 && box.y1 > m.y0;
      assert.ok(!hit, `a width line at ${x.toFixed(0)},${y.toFixed(0)} lands on a point mark`);
    }
  }
});
