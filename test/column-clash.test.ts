import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { checkProject } from '../src/core/checks';
import { elevationSvg } from '../src/render2d/elevationSvg';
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
  // `x,y` is the column's centre: a 300 mm column at (900,150) covers 750..1050 along the wall.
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

/**
 * The column's `x,y` is its CENTRE. The first version of the check read it as a corner, and with `rot` set it grew the
 * rectangle by a half-depth on every side instead of turning it. Measured on a 3200x2400 kitchen with a 300 mm column
 * centred at (900,150): the cabinet at 600..800 overlaps it by 50 mm and was NOT reported, and the cabinet at
 * 1050..1450 does not touch it and WAS reported at 150 mm. A warning that fires on the wrong cabinet teaches the
 * workshop to ignore the right one.
 */
test('the column is measured from its centre: 50 mm on the one that stands on it, nothing on the one beside it', () => {
  const p = fixture();
  const template = p.units.find((u) => u.shape === 'straight')!;
  const mk = (id: string, name: string, along: number, width: number) => ({
    ...template, id, name, wall: 0, along, width, shape: 'straight' as const, elevation: 0,
  });
  p.units = [mk('s1', 's1', 600, 200), mk('s2', 's2', 1050, 400)];
  p.columns = [{ id: 'col1', x: 900, y: 150, w: 300, d: 300 } as never];
  const hits = checkProject(p).filter((i) => i.code === 'COLUMN_CLASH');
  const on = hits.find((i) => i.unitIds.includes('s1'));
  const beside = hits.find((i) => i.unitIds.includes('s2'));
  assert.ok(on, 'the cabinet standing on the column (600..800 against 750..1050) was not reported');
  assert.equal(Math.round(Number((on!.data as { overlap?: number }).overlap)), 50, 'the overlap is not the measured 50 mm');
  assert.equal(beside, undefined, 'a cabinet 0 mm from the column was reported anyway');
});

/**
 * A column is drawn on an elevation only when it stands on that wall. The first version drew any column whose depth
 * from the wall was under 900 mm, so a column 750 mm off the left wall appeared on wall 4 and a column in the middle of
 * the room appeared on wall 2 - the fitter goes looking for a column that is not there, or hangs a shelf on it.
 */
test('a column is drawn on the wall it stands on, and on no other', () => {
  const p = fixture();
  p.columns = [{ id: 'col1', x: 900, y: 150, w: 300, d: 300 } as never];
  const marks = (proj: typeof p, wall: number) => (elevationSvg(proj, wall, { fontScale: 2, keyBand: 'none', keyOut: [] }).match(/data-kind="column"/g) || []).length;
  const onWall = [0, 1, 2, 3].map((w) => marks(p, w));
  assert.equal(onWall[0], 1, 'the column standing on wall 1 is not drawn on wall 1');
  assert.equal(onWall.reduce((a, b) => a + b, 0), 1, `the column is drawn on ${onWall.join('+')} walls; it stands on one`);

  const mid = fixture();
  mid.columns = [{ id: 'c3', x: 2600, y: 1200, w: 300, d: 300 } as never];
  assert.equal([0, 1, 2, 3].reduce((a, w) => a + marks(mid, w), 0), 0, 'a column in the middle of the room is drawn on a wall');
});
