import { test } from 'node:test';
import assert from 'node:assert/strict';
import { migrateProject } from '../src/model/project';
import { pointRows, pointsScheduleSvg } from '../src/render2d/pointsScheduleSvg';

/**
 * The points schedule: every water, gas and electric point with its wall, its two distances from the wall's ends and
 * its height — one page for the electrician and the plumber instead of measuring off a drawing at 1:50.
 */
const kitchen = (withPoints: boolean) => migrateProject({
  version: 1, id: 'p19', name: 'points', room: [{ x: 0, y: 0 }, { x: 4000, y: 0 }, { x: 4000, y: 3000 }, { x: 0, y: 3000 }],
  ceilingHeight: 2800, wallThickness: 100, openings: [], columns: [], points: withPoints ? [
    { id: 'pt1', kind: 'water', wall: 0, along: 1200, height: 500 },
    { id: 'pt2', kind: 'electric', wall: 0, along: 2400, height: 1100 },
  ] : [], units: [],
  settings: { windowClearance: 0, minUnitWidth: 200 },
} as never);

test('every point has a row with its wall, both distances and its height', () => {
  const p = kitchen(true);
  const rows = pointRows(p);
  assert.equal(rows.length, 2);
  for (const r of rows) {
    assert.ok(r.fromStartMm > 0 && r.fromEndMm > 0, 'both distances are stated');
    assert.ok(r.heightMm > 0, 'and the height above the floor');
  }
  const svg = pointsScheduleSvg(p)!;
  assert.ok(svg.includes('data-kind="points-schedule"'));
  assert.ok(svg.includes('data-rows="2"'));
  assert.ok(svg.includes('جدول النقاط'));
});

test('a kitchen with no points has no points schedule', () => {
  assert.equal(pointsScheduleSvg(kitchen(false)), null);
});
