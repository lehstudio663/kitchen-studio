import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { ALU_SECTION, cutRows, leafSash } from '../src/core/aluminium';
import { cutListRows, cutListSvg } from '../src/render2d/cutListSvg';
import { elevationSvg } from '../src/render2d/elevationSvg';
import { migrateProject } from '../src/model/project';

/**
 * The cut list is a page of its own, and the drawing keeps its size.
 *
 * It stood under each elevation for one build. 44 rows of bars under a 4.1 m wall pushed the sheet from 1:50 to
 * 1:75 — and a workshop measures on the drawing, while the bars are cut at the bench. So the bars get their own page
 * and the elevation is back to 1:50 on his own kitchen.
 */
const fixture = JSON.parse(readFileSync(new URL('./fixtures/user-kitchen-4100x3600.kcad.json', import.meta.url), 'utf8'));
const project = migrateProject(fixture);

test('the elevation carries no cut table, and it is back at 1:50', () => {
  const page = elevationSvg(project, 0, { date: new Date('2026-12-28T00:00:00Z') });
  assert.ok(!page.includes('alu-cut-list'), 'the cut table is not on the elevation any more');
  const scale = /data-scale="(\d+)"/.exec(page);
  assert.equal(Number(scale![1]), 50, 'the elevation is drawn at 1:50 on his kitchen');
});

test('the pane is cut to the rebate, not to the opening', () => {
  const sash = leafSash(300, 800);
  const rows = cutRows(300, 800, 'ضلفة 1');
  const glass = rows.find((r) => r.bar === 'زجاج');
  assert.ok(glass, 'the list carries the pane');
  assert.equal(glass!.widthMm, Math.round(sash.pane.w));
  assert.equal(glass!.lengthMm, Math.round(sash.pane.h));
  assert.ok(sash.pane.w > sash.opening.w, 'the pane runs behind the bars');
  assert.equal(sash.pane.w - sash.opening.w, ALU_SECTION.rebate * 2, 'it gains one rebate on each side');
});

test('the page groups by size: a workshop orders quantities, not leaves', () => {
  const rows = cutListRows(project);
  assert.ok(rows.length > 0);
  const keys = rows.map((r) => `${r.bar}|${r.lengthMm}|${r.widthMm ?? ''}|${r.endCut}`);
  assert.equal(new Set(keys).size, keys.length, 'no size appears twice');
  const total = rows.reduce((a, r) => a + r.count, 0);
  assert.ok(total > rows.length, 'the counts add up to more pieces than there are sizes');
  // every row names how many leaves need it
  for (const r of rows) assert.ok(r.leaves >= 1);
});

test('the page fits one A3 landscape sheet', () => {
  const svg = cutListSvg(project, { date: new Date('2026-12-28T00:00:00Z') });
  const w = /width="([\d.]+)mm"/.exec(svg);
  const h = /height="([\d.]+)mm"/.exec(svg);
  assert.ok(w && h);
  assert.ok(Number(w![1]) <= 420.5, 'no wider than A3 landscape');
  assert.ok(Number(h![1]) <= 297.5, 'no taller than A3 landscape');
});
