import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { migrateProject } from '../src/model/project';
import { doorRows, doorSchedulePages } from '../src/render2d/doorScheduleSvg';

/**
 * The paper does not print a value the model does not hold.
 *
 * `frontsOf` fills an unchosen hinge side with a left/right alternation, and the door schedule printed it as «شمال» /
 * «يمين» — the drawing's fallback wearing the designer's decision. The gate said «٢٣ ضلفة مفصّلتها مفترضة» on page 2
 * while page 28 printed a side for every one of them, and the workshop builds to page 28.
 */
const his = () => {
  const raw = JSON.parse(readFileSync('test/fixtures/user-kitchen-4100x3600.kcad.json', 'utf8'));
  return migrateProject(raw.project ?? raw);
};

test('an unchosen hinge side and an unchosen handle print as not recorded', () => {
  const rows = doorRows(his());
  assert.ok(rows.length > 10);
  const unset = rows.filter((r) => r.hinge === 'غير محددة');
  assert.ok(unset.length > 0, 'the fixture has leaves whose side nobody chose');
  for (const r of rows) {
    if (r.hinge !== 'غير محددة') assert.match(r.hinge, /^(فوق|يمين|شمال|ناحية A|ناحية B|—)$/);
  }
  // «من غير مقبض» is a decision; a model with no handle field has not made it.
  for (const r of rows) assert.notEqual(r.handle, 'من غير مقبض', 'an empty handle field printed as a decision');
});

test('the page says why the column is empty', () => {
  const pages = doorSchedulePages(his());
  assert.ok(pages.length > 0);
  const all = pages.join('');
  assert.match(all, /غير محددة/, 'the hinge column has no «غير محددة»');
  assert.match(all, /غير مسجلة في الموديل/, 'the page carries no note saying why');
});

test('a kitchen that has chosen its sides prints them', () => {
  const p = his();
  // A unit the schedule already lists, with at least two leaves on it.
  const before = doorRows(p);
  const withLeaves = p.units.find((u) => u.shape === 'straight' && !u.panel
    && before.filter((r) => r.unit.includes(u.name) && r.where.startsWith('ضلفة')).length >= 2)!;
  withLeaves.leafHinges = ['left', 'right'];
  withLeaves.handleStyle = 'bar';
  const rows = doorRows(p).filter((r) => r.unit.includes(withLeaves.name) && r.where.startsWith('ضلفة'));
  assert.ok(rows.length >= 2, 'the chosen unit is in the schedule');
  assert.ok(rows.some((r) => r.hinge === 'شمال') && rows.some((r) => r.hinge === 'يمين'), 'a chosen side printed as unrecorded');
  assert.ok(rows.every((r) => r.handle === 'بار'));
});
