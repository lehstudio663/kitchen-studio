import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { migrateProject } from '../src/model/project';
import { wallFrames } from '../src/core/room';
import { unitPositionRows, unitPositionsPages, unitPositionsSvg } from '../src/render2d/unitPositionsSvg';

/**
 * Where every unit stands: one page with the wall, the offset from each end, the width, the height and the height off
 * the floor. The page is only worth printing if its numbers are the ones the elevations draw, so the test holds the
 * two together instead of trusting the table.
 */
const kitchen = () => migrateProject(JSON.parse(readFileSync(new URL('./fixtures/user-kitchen-4100x3600.kcad.json', import.meta.url), 'utf8')));

test('every unit in his kitchen has a row, and a straight unit is measured on its own wall', () => {
  const p = kitchen();
  const frames = wallFrames(p.room);
  const rows = unitPositionRows(p);
  const straight = p.units.filter((u) => u.shape === 'straight');
  assert.ok(straight.length > 5, `the kitchen has units (${straight.length})`);
  for (const u of straight) {
    const row = rows.find((r) => r.unitId === u.id);
    assert.ok(row, `${u.name}: a row on wall ${u.wall} at ${u.along}`);
    const L = frames[u.wall]!.length;
    assert.equal(row.fromEndMm, Math.round(Math.max(0, L - (u.along + u.width))), `${u.name}: the far end is the wall less its far edge`);
    assert.equal(row.heightMm, Math.round(u.height));
    assert.equal(row.fromFloorMm, Math.round(u.elevation));
  }
});

test('a corner is two rows, one on each of its walls, and neither is invented', () => {
  const p = kitchen();
  const rows = unitPositionRows(p);
  const corners = p.units.filter((u) => u.shape === 'corner');
  assert.ok(corners.length > 0, 'the kitchen has a corner');
  for (const c of corners) {
    const own = rows.filter((r) => r.unitId === c.id);
    assert.equal(own.length, 2, `${c.name}: a leg per wall`);
    const a = own.find((r) => r.wall === c.vertex)!;
    const prev = (c.vertex - 1 + p.room.length) % p.room.length;
    // Leg B ends at the previous wall's far end, so «من آخر الحيطة» is what is left after it, not the leg's own length:
    // the four corners that close on the wall end read 0, where they used to read 1000 and 700 (defect 4).
    const b = own.find((r) => r.wall === prev)!;
    assert.ok(a && b, `${c.name}: leg A on wall ${c.vertex} and leg B on ${prev}`);
    assert.equal(a.widthMm, Math.round(c.legA));
    assert.equal(b.widthMm, Math.round(c.legB));
    // Leg A starts at the vertex wall's first end; leg B ends at the previous wall's last end.
    assert.equal(a.fromStartMm, 0);
    // The check that can fail: the row's own numbers have to reach the wall's end. Asserting `fromEndMm === 0` for
    // every corner proved nothing - the expression was algebraically zero.
    const frames = wallFrames(p.room);
    assert.equal((b.fromStartMm ?? 0) + b.widthMm, Math.round(frames[prev]!.length), `${c.name}: leg B ends at the wall end`);
  }
});

test('a free body has no wall, and the page says so instead of inventing a distance', () => {
  const p = kitchen();
  const u = p.units.find((x) => x.shape === 'free');
  if (!u) return;
  const row = unitPositionRows(p).find((r) => r.unitId === u.id);
  assert.ok(row);
  assert.equal(row.wall, null);
  assert.equal(row.fromStartMm, null);
  assert.equal(row.fromEndMm, null);
  assert.equal(row.widthMm, Math.round(u.width));
});

test('every page declares its scale and lists one row per unit leg', () => {
  const p = kitchen();
  const pages = unitPositionsPages(p);
  assert.ok(pages.length >= 1);
  let names = 0;
  for (const svg of pages) {
    assert.match(svg, /data-kind="unit-positions"/);
    assert.match(svg, /data-scale="20"/);
    assert.ok(svg.includes('موقع كل وحدة'));
    names += (svg.match(/data-kind="position-name"/g) ?? []).length;
  }
  // The table is as many pages as the rows need at 1:1; the pages together carry every leg.
  assert.equal(names, unitPositionRows(p).length);
});

test('every block on every page carries its own header row', () => {
  const p = kitchen();
  for (const svg of unitPositionsPages(p)) {
    const rows = Number(/data-rows="(\d+)"/.exec(svg)![1]);
    assert.ok(rows > 0);
    // Two blocks to a page, and a block that carries rows carries its own header row: the last page can have one.
    const headers = (svg.match(/الوحدة<\/text>/g) ?? []).length;
    assert.ok(headers === 1 || headers === 2, `a header row per block, got ${headers}`);
    if (headers === 1) assert.ok(rows <= 22, 'a single block only when the rest of the rows fit in one');
  }
});
