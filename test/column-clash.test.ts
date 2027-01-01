import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { checkProject } from '../src/core/checks';
import type { Project } from '../src/core/types';

/**
 * A column is in the room, and the sheet has to say so.
 *
 * The model has carried `columns` for a while and the plan draws them, but nothing checked a unit against one. A
 * 300x300 column standing inside a cabinet was printed as a plain cabinet on the elevation, on the cut list and in the
 * takeoff, and the workshop cut a unit that cannot be fitted - with `checkProject` returning nothing about it. The
 * column is the rule, not the exception, in the flats this app draws.
 */
const fixture = (): Project => JSON.parse(
  readFileSync(new URL('./fixtures/user-kitchen-4100x3600.kcad.json', import.meta.url), 'utf8'),
) as Project;

test('a unit standing on a column is reported, with the overlap in mm', () => {
  const p = fixture();
  // A column in the middle of the first run, where the drawing puts cabinets.
  p.columns = [{ id: 'col1', x: 900, y: 150, w: 300, d: 300 } as never];
  const issues = checkProject(p).filter((i) => i.code === 'COLUMN_CLASH');
  assert.ok(issues.length > 0, 'a 300 mm column inside the run reported nothing');
  for (const i of issues) {
    assert.equal(i.severity, 'error', 'a cabinet that cannot be fitted is not a warning');
    assert.ok(Number((i.data as { overlap?: number }).overlap) > 0.5, 'the issue carries no measured overlap');
    assert.equal(i.unitIds.length, 1, 'the issue does not name the unit it is about');
  }
});

test('the same kitchen without a column reports none', () => {
  const p = fixture();
  p.columns = [];
  assert.equal(checkProject(p).filter((i) => i.code === 'COLUMN_CLASH').length, 0);
});
