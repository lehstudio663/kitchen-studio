import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { migrateProject } from '../src/model/project';
import { doorRows, doorSchedulePages, doorScheduleSvg } from '../src/render2d/doorScheduleSvg';
import { applianceKindOf } from '../src/core/applianceNames';
import { isSinkUnit } from '../src/core/baseDetails';

/**
 * The door schedule: every leaf and drawer front, one row each — which unit, where on it, the size, the face, the hinge
 * side and the handle. The cut list says how many bars; this says which leaf each one belongs to.
 */
const kitchen = () => migrateProject(JSON.parse(readFileSync(new URL('./fixtures/user-kitchen-4100x3600.kcad.json', import.meta.url), 'utf8')));

test('every leaf in his kitchen has a row, with its size and its handle', () => {
  const p = kitchen();
  const rows = doorRows(p);
  assert.ok(rows.length > 10, `the kitchen has leaves (${rows.length})`);
  for (const r of rows) {
    assert.ok(r.widthMm > 0 && r.heightMm > 0, `${r.unit} ${r.where}: a leaf has a size`);
    assert.ok(['بانل', 'زجاج'].includes(r.face));
    assert.ok(r.handle.length > 0);
  }
  // The schedule is as many pages as the rows need at 1:1, so the count is stated per page and the pages together
  // carry every leaf (test/table-pages.test.ts owns the page count and the print size).
  const pages = doorSchedulePages(p);
  assert.ok(pages.length >= 1);
  const listed = pages.reduce((a, x) => a + Number(/data-rows="(\d+)"/.exec(x)![1]), 0);
  assert.equal(listed, rows.length, 'the pages together state how many leaves are listed');
  for (const svg of pages) {
    assert.ok(svg.includes('data-kind="door-schedule"'));
    assert.ok(svg.includes('جدول الضلف'));
  }
});

test('the handle column follows the unit, and a corner leaf is listed by its side', () => {
  const p = kitchen();
  const withProfile = migrateProject(JSON.parse(JSON.stringify(p)));
  withProfile.units.forEach((u) => { u.handleStyle = 'integrated'; });
  assert.ok(doorRows(withProfile).every((r) => r.handle === 'بروفايل مدمج'), 'the profile is named on every leaf');
  const corner = withProfile.units.find((u) => u.shape === 'corner');
  if (corner) assert.ok(doorRows(withProfile).some((r) => r.where.startsWith('ضلفة')));
});

test('a kitchen with no fronts has no door schedule', () => {
  const empty = migrateProject({
    version: 1, id: 'p18', name: 'empty', room: [{ x: 0, y: 0 }, { x: 3000, y: 0 }, { x: 3000, y: 3000 }, { x: 0, y: 3000 }],
    ceilingHeight: 2800, wallThickness: 100, openings: [], columns: [], points: [], units: [],
    settings: { windowClearance: 0, minUnitWidth: 200 },
  } as never);
  assert.equal(doorScheduleSvg(empty), null);
});

test('an appliance asks for no doors: a cooker is a space, not a cabinet', () => {
  const p = kitchen();
  const applianceNames = p.units.filter((u) => !isSinkUnit(u) && applianceKindOf(u)).map((u) => u.name);
  assert.ok(applianceNames.length > 0, 'his kitchen has appliances');
  const rows = doorRows(p);
  for (const name of applianceNames) {
    assert.equal(rows.some((r) => r.unit === name), false, `${name}: an appliance has no leaves in the schedule`);
  }
});
