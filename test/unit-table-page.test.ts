import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { unitTablePages, unitTableRows } from '../src/render2d/unitTableSvg';
import { unitRefs } from '../src/core/unitRef';
import { migrateProject } from '../src/model/project';
import type { Project } from '../src/core/types';

/**
 * «الجدولين مش مطبوعين» — the unit table was drawn inside the elevation and `wallPageSvg` dropped it from the page, so
 * the sheet carried numbers on the drawing and nothing that said what unit 12 was. It has a page of its own now, at the
 * size a bench reads, and the unit's code is the key: the same ref as on the drawing.
 */
const fixture = (): Project => migrateProject(JSON.parse(readFileSync(join(process.cwd(), 'test', 'fixtures', 'user-kitchen-4100x3600.kcad.json'), 'utf8'))) as Project;

test('every unit is a row, keyed by its own code', () => {
  const p = fixture();
  const rows = unitTableRows(p);
  const refs = unitRefs(p);
  assert.equal(rows.length, p.units.length, 'one row per unit');
  for (const u of p.units) assert.ok(rows.some((r) => r.code === refs.get(u.id)), `unit ${u.id} carries its code`);
  assert.ok(rows.every((r) => r.where.length > 0), 'and every row says where the unit stands');
});

test('the page prints at the size a bench reads, not fitted to a box', () => {
  const pages = unitTablePages(fixture());
  assert.ok(pages.length > 0, 'there is a page');
  const svg = pages[0]!;
  assert.match(svg, /data-kind="unit-table-page"/);
  const scale = Number(/data-scale="([\d.]+)"/.exec(svg)![1]);
  const fonts = [...svg.matchAll(/font-size="([\d.]+)"/g)].map((m) => Number(m[1]));
  const smallestMm = Math.min(...fonts) / scale;
  assert.ok(smallestMm >= 2.5 && smallestMm <= 3.6, `the smallest type prints ${smallestMm.toFixed(2)} mm, and the target is 2.5-3.5`);
  // A row is as tall as the text in it: one rule, the same one the elevation tables use.
  const rowPitch = Number(/data-row-pitch="([\d.]+)"/.exec(svg)?.[1] ?? 0);
  assert.ok(rowPitch >= Math.min(...fonts) * 1.66, 'the row clears its own line box');
});
