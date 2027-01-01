import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CELL_PAD, UNIT_TABLE_COLS, unitTablePages, unitTableRows, unitTableTextW } from '../src/render2d/unitTableSvg';
import { unitRefs } from '../src/core/unitRef';
import { hingeCount } from '../src/core/hardware';
import { frontsOf } from '../src/core/fronts2';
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

/**
 * The depth column.
 *
 * The table said what a unit was, how wide it stood and how tall, and never how deep — the one number a bench cuts a
 * side panel to. It has its own column now, taken from the 33 mm of dead space «الموضع» was carrying.
 */
test('every unit prints its depth, and a corner prints both', () => {
  const p = fixture();
  const rows = unitTableRows(p);
  const refs = unitRefs(p);
  assert.ok(rows.every((r) => r.depthMm.trim().length > 0), 'no unit leaves the depth cell blank');
  const corners = p.units.filter((u) => u.shape === 'corner');
  assert.ok(corners.length > 0, 'the fixture carries corner cabinets');
  for (const c of corners) {
    const row = rows.find((r) => r.code === refs.get(c.id))!;
    assert.match(row.depthMm, /^\d+(\.\d)?×\d+(\.\d)?$/, `corner ${c.id} prints both of its depths, not one: ${row.depthMm}`);
  }
  const pages = unitTablePages(p);
  assert.ok(pages.length > 0 && pages.every((svg) => svg.includes('العمق (مم)')), 'the header stands on every page of the table');
  // The number comes from the model, not from a constant: move the unit's depth and the cell moves with it.
  const one = p.units.find((u) => u.shape === 'straight') as { id: string; depth: number };
  const before = rows.find((r) => r.code === refs.get(one.id))!.depthMm;
  assert.equal(before, String(Math.round(one.depth)), 'the cell prints the unit\'s own depth');
  const moved = { ...p, units: p.units.map((u) => (u.id === one.id ? { ...u, depth: 111 } : u)) } as Project;
  assert.equal(unitTableRows(moved).find((r) => r.code === refs.get(one.id))!.depthMm, '111', 'the cell follows the model');
});

/**
 * A header that does not fit its column runs into its neighbour and the two titles read as one. This test passes on the
 * table as it stood before the depth column too — it guards the next column, it is not the evidence that this one was
 * needed. The evidence is the measurement on the printed page.
 */
test('every column header fits its own column with its padding', () => {
  for (const c of UNIT_TABLE_COLS) {
    const ink = unitTableTextW(c.title);
    assert.ok(ink <= c.w - CELL_PAD, `«${c.title}» prints ${ink.toFixed(1)} units of ink into a ${c.w}-unit column with ${CELL_PAD} units of padding`);
  }
  const total = UNIT_TABLE_COLS.reduce((a, c) => a + c.w, 0);
  assert.ok(total <= 2650, `the columns take ${total} units of the 2650 an A4 leaves inside the frame's margins`);
});

/** A column is paper, not pages: the table still prints three pages of 17, 17 and 14 rows. */
test('the depth column costs no page and no row', () => {
  const p = fixture();
  assert.equal(unitTableRows(p).length, 48);
  const pages = unitTablePages(p);
  assert.deepEqual(pages.map((svg) => Number(/data-rows="(\d+)"/.exec(svg)![1])), [17, 17, 14]);
});

/**
 * The hinges a unit needs.
 *
 * `hingeCount` is the trade's rule and it was already computed for the hardware rows — and printed nowhere. The owner's
 * kitchen needs 142 hinges on 48 units and the paper carried no hardware figure at all, so the fitter bought by eye.
 */
test('every unit prints the hinges it needs, and the column adds up', () => {
  const p = fixture();
  const rows = unitTableRows(p);
  const refs = unitRefs(p);
  let total = 0;
  for (const u of p.units) {
    const leaves = frontsOf(u).filter((f) => f.kind === 'leaf');
    const want = leaves.reduce((a, f) => a + hingeCount(f.height), 0);
    const row = rows.find((r) => r.code === refs.get(u.id))!;
    assert.equal(row.hinges, want > 0 ? String(want) : '—', `unit ${u.id}: ${leaves.length} leaves, ${want} hinges`);
    if (want > 0) total += want;
  }
  assert.equal(total, 142, 'the owner\'s kitchen needs 142 hinges, the same number the hardware rows count');
  assert.ok(rows.every((r) => r.hinges.trim().length > 0), 'a unit with no leaves says so instead of printing a blank');
  assert.ok(rows.some((r) => r.hinges === '—'), 'and there are units with no leaves in this kitchen');
  const pages = unitTablePages(p);
  assert.ok(pages.every((svg) => svg.includes('المفصلات')), 'the header stands on every page');
});
