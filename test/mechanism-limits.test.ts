import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MECHANISM_LIMITS, mechanismLimit, mechanismProblem } from '../src/core/mechanismLimits';
import { migrateProject } from '../src/model/project';
import { checkProject } from '../src/core/checks';

/**
 * The numbers are the supplier's, with a page each.
 *
 * A flap outside its published range does not hold the leaf: the kitchen comes back. So the app says which number is
 * out and what the catalogue allows, with the page, instead of drawing a mechanism that cannot be bought for it.
 */
test('every published row carries its page and its code', () => {
  for (const m of MECHANISM_LIMITS) {
    assert.ok(m.page > 0, `${m.code} has a page`);
    assert.ok(m.code.length > 0);
    assert.ok(m.ar.length > 0);
  }
  assert.equal(mechanismLimit('JT25')?.page, 95);
});

test('JT25 flap: 400-1200 wide, 600-1300 high, 220 clear inside', () => {
  assert.equal(mechanismProblem('JT25', { widthMm: 900, heightMm: 700, depthMm: 300 }), null, '900 wide fits');
  const wide = mechanismProblem('JT25', { widthMm: 1250, heightMm: 700, depthMm: 300 });
  assert.ok(wide && wide.includes('1200'), 'too wide is refused with the limit');
  assert.ok(wide && wide.includes('1250'), 'and with the size he has');
  assert.ok(wide && wide.includes('95'), 'and the page it came from');
  const low = mechanismProblem('JT25', { widthMm: 900, heightMm: 550, depthMm: 300 });
  assert.ok(low && low.includes('600'), 'too short is refused');
  const shallow = mechanismProblem('JT25', { widthMm: 900, heightMm: 700, depthMm: 200 });
  assert.ok(shallow && shallow.includes('220'), 'and a carcass with no room inside is refused');
});

test('JT130AL900 turning basket is for a 900 unit', () => {
  assert.equal(mechanismProblem('JT130AL900', { widthMm: 900, heightMm: 700 }), null);
  const wrong = mechanismProblem('JT130AL900', { widthMm: 800, heightMm: 700 });
  assert.ok(wrong && wrong.includes('900'), 'a non-900 unit is refused');
  assert.ok(wrong && wrong.includes('108'), 'with the catalogue page');
});

test('a carousel below the smallest published basket is flagged on the kitchen', () => {
  const p = migrateProject({
    version: 1, id: 'p3', name: 'small corner', room: [{ x: 0, y: 0 }, { x: 3000, y: 0 }, { x: 3000, y: 3000 }, { x: 0, y: 3000 }],
    ceilingHeight: 2800, wallThickness: 100, openings: [], columns: [], points: [], units: [{
      shape: 'corner', id: 'c9', name: 'ركنة', category: 'base', vertex: 1, cornerKind: 'chamfer135',
      legA: 500, legB: 500, depthA: 450, depthB: 450, height: 820, elevation: 80, doors: 2, mech: 'carousel',
      along: 0, depth: 500, width: 500, wall: 1,
    }],
    settings: { windowClearance: 0, minUnitWidth: 200 },
  });
  const issues = checkProject(p);
  const hit = issues.find((i) => String(i.data?.reason ?? '').includes('سلة الركنة الدوارة'));
  assert.ok(hit, 'the carousel is called out with the smallest basket size');
  assert.equal(hit?.severity, 'warning', 'a warning, not a broken drawing');
});
