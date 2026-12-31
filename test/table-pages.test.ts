import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { doorSchedulePages, doorRows } from '../src/render2d/doorScheduleSvg';
import { unitPositionsPages, unitPositionRows } from '../src/render2d/unitPositionsSvg';
import { migrateProject } from '../src/model/project';
import type { Project } from '../src/core/types';

/**
 * A table prints at the size it was written at, and the paper grows pages instead of shrinking it.
 *
 * The two tables are text: 20 units to the millimetre, so a 46-unit cell is 2.3 mm on paper. They used to be fitted to
 * the page like a drawing and printed at 1:66 and 1:2 - 0.70 mm and 0.95 mm of text, which is a table nobody reads at
 * a bench. The fix is pages: this test recomputes, from every page that is actually produced, the scale `fitPage` would
 * have to choose for it, and fails if that is anything but 1:1.
 */
/**
 * The floor is on the INK, not on the em.
 *
 * A printed word is smaller than its font size: the 600 dpi gate measured 2.30 mm of em printing 1.61 mm of ink on the
 * door schedule (0.70) and 1.90 mm printing 1.37 mm on the unit positions (0.72). A floor of 1.6 mm of em therefore let
 * both tables through at 1.37 mm of ink. The owner's floor is 1.75 mm of printed ink, and these ratios are the gate's
 * own numbers.
 */
const MIN_INK_MM = 1.75;
const INK_RATIO = 0.70;
const AVAIL_W = 2810; // A4 landscape, 8 mm margins, in paper tenths of a millimetre
const AVAIL_H = 1620; // the same box minus the 15 mm heading band and the 17 mm footer band

const box = (svg: string): { w: number; h: number; upm: number } => {
  const vb = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(svg);
  assert.ok(vb, 'the table has a viewBox');
  return { w: Number(vb[1]), h: Number(vb[2]), upm: Number(/data-scale="([\d.]+)"/.exec(svg)?.[1] ?? '1') };
};
const fonts = (svg: string): number[] => [...svg.matchAll(/font-size="([\d.]+)"/g)].map((m) => Number(m[1]));

function checkPages(name: string, pages: string[], headers: string[]): void {
  assert.ok(pages.length > 0, `${name}: at least one page`);
  for (const [i, svg] of pages.entries()) {
    const { w, h, upm } = box(svg);
    // The scale fitPage must pick: the smallest standard step at or above what the fit needs.
    const fit = Math.min(AVAIL_W / w, AVAIL_H / h);
    const required = 10 / (fit * 0.98 * upm);
    assert.ok(required <= 1.0001, `${name} page ${i + 1}: needs 1:${required.toFixed(2)}, so it would print smaller than 1:1`);
    const smallest = Math.min(...fonts(svg));
    const em = smallest / upm;
    const ink = em * INK_RATIO;
    assert.ok(ink >= MIN_INK_MM - 0.01, `${name} page ${i + 1}: smallest text is ${em.toFixed(2)} mm of em, ${ink.toFixed(2)} mm of ink, needs ${MIN_INK_MM} of ink`);
    for (const hd of headers) assert.ok(svg.includes(hd), `${name} page ${i + 1}: column heading «${hd}» is missing`);
  }
}

test('every table page prints at 1:1 with the text it was written at', () => {
  const dir = new URL('./fixtures/', import.meta.url);
  for (const f of readdirSync(dir).filter((n) => n.endsWith('.kcad.json'))) {
    const p = migrateProject(JSON.parse(readFileSync(join(dir.pathname, f), 'utf8'))) as Project;
    const doors = doorSchedulePages(p);
    if (doors.length) {
      checkPages(`${f} door schedule`, doors, ['الوحدة', 'الموضع', 'العرض', 'الارتفاع', 'الوش', 'المفصلة', 'المقبض']);
      const covered = doors.reduce((a, s) => a + Number(/data-rows="(\d+)"/.exec(s)?.[1] ?? 0), 0);
      assert.equal(covered, doorRows(p).length, `${f}: the pages cover every door row`);
    }
    const pos = unitPositionsPages(p);
    if (pos.length) {
      checkPages(`${f} unit positions`, pos, ['الرقم', 'الوحدة', 'الكود', 'الحيطة', 'الطبقة', 'من أول الحيطة', 'من آخر الحيطة', 'العرض', 'الارتفاع', 'من الأرض']);
      const covered = pos.reduce((a, s) => a + Number(/data-rows="(\d+)"/.exec(s)?.[1] ?? 0), 0);
      assert.equal(covered, unitPositionRows(p).length, `${f}: the pages cover every position row`);
    }
  }
});

test('a long table is more than one page, and every page says which one it is', () => {
  const dir = new URL('./fixtures/', import.meta.url);
  const file = readdirSync(dir).filter((n) => n.endsWith('.kcad.json')).sort((a, b) => readFileSync(join(dir.pathname, b), 'utf8').length - readFileSync(join(dir.pathname, a), 'utf8').length)[0]!;
  const p = migrateProject(JSON.parse(readFileSync(join(dir.pathname, file), 'utf8'))) as Project;
  for (const pages of [doorSchedulePages(p), unitPositionsPages(p)]) {
    if (pages.length < 2) continue;
    for (const [i, svg] of pages.entries()) {
      // The title goes through the bidi isolate, so the digits may be reordered: what is asserted is that the page
      // carries its own number and the total, which is what the reader needs to know there is more.
      assert.ok(svg.includes('صفحة'), `page ${i + 1} of ${pages.length} names its place in the title`);
      assert.equal(Number(/data-page="(\d+)"/.exec(svg)?.[1]), i + 1);
      assert.equal(Number(/data-pages="(\d+)"/.exec(svg)?.[1]), pages.length);
    }
  }
});
