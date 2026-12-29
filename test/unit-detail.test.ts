import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { migrateProject } from '../src/model/project';
import { unitDetailNumbers, unitDetailSvg } from '../src/render2d/unitDetailSvg';

/**
 * One unit, detailed: the face with every front, the section through the depth, the plinth and the numbers a bench
 * needs. It reads the same model the elevation and the cut list read, so the three cannot disagree.
 */
const kitchen = () => migrateProject(JSON.parse(readFileSync(new URL('./fixtures/user-kitchen-4100x3600.kcad.json', import.meta.url), 'utf8')));

test('a unit detail draws the face, the fronts and the section', () => {
  const p = kitchen();
  const u = p.units.find((x) => x.shape === 'straight' && x.category === 'base')!;
  const svg = unitDetailSvg(p, u.id)!;
  assert.ok(svg.includes('data-kind="unit-detail"'));
  assert.ok(svg.includes('data-kind="detail-face"'), 'the face is drawn');
  assert.ok(svg.includes('data-kind="detail-section"'), 'and the section through the depth');
  assert.ok(svg.includes('الوش') && svg.includes('القطاع'));
  const n = unitDetailNumbers(p, u);
  assert.ok(n.widthMm > 0 && n.heightMm > 0 && n.depthMm > 0);
  assert.ok(n.fronts.length > 0, 'the fronts are listed with their own sizes');
});

test('every unit in his kitchen can be detailed', () => {
  const p = kitchen();
  let drawn = 0;
  for (const u of p.units) {
    const svg = unitDetailSvg(p, u.id);
    if (!svg) continue;
    drawn += 1;
    assert.ok(svg.includes(`data-id="${u.id}"`), `${u.name}: the sheet is the unit's own`);
  }
  assert.equal(drawn, p.units.length, 'no unit is left without a detail page');
});

test('a unit that is not in the project has no detail', () => {
  assert.equal(unitDetailSvg(kitchen(), 'nope'), null);
});
