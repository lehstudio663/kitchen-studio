import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { elevationChain, elevationSvg } from '../src/render2d/elevationSvg';
import { planSvg } from '../src/render2d/planSvg';
import { fmtMm } from '../src/core/format';
import { wallFrames } from '../src/core/room';
import { migrateProject } from '../src/model/project';

/**
 * Where a measurement is allowed to live.
 *
 * The sheet's 3D page is the picture the client is shown: it says what the kitchen looks like, not how big it is.
 * A measurement belongs on a flat page, where a figure sits beside the piece it measures and nothing projects on
 * top of it. The 3D view carried its own chains for a while, built from `elevationChain()` — the same numbers as
 * the elevations — and in a slanted view they ran into each other no matter how they were offset, because the view
 * was the wrong place for them.
 *
 * So the 3D view draws no dimensions at all, and this test pins the half of that which can be checked: every figure
 * the chain for a wall produces is printed on that wall's elevation page, and the plan prints the room it all sits
 * in. If a chain figure ever stopped reaching the elevation, the sheet would lose a measurement and nothing else on
 * it would say so.
 */
const fixture = JSON.parse(readFileSync(new URL('./fixtures/user-kitchen-4100x3600.kcad.json', import.meta.url), 'utf8'));
const project = migrateProject(fixture);

test('every figure in a wall chain is printed on that wall\'s elevation page', () => {
  for (let wall = 0; wall < 4; wall += 1) {
    const segs = elevationChain(project, wall);
    if (!segs.length) continue;
    const page = elevationSvg(project, wall, { date: new Date('2026-12-28T00:00:00Z') });
    for (const s of segs) {
      const w = Math.round(s.x1 - s.x0);
      if (w < 40) continue; // the chain itself drops a figure narrower than its own text
      assert.ok(page.includes(fmtMm(w)), `wall ${wall}: the chain's ${w} mm is not printed on the elevation`);
    }
  }
});

test('the plan page carries the room the chains are measured along', () => {
  const page = planSvg(project, { fontScale: 2, legend: true });
  for (const f of wallFrames(project.room)) {
    assert.ok(page.includes(fmtMm(Math.round(f.length))), `the plan does not print the wall length ${f.length}`);
  }
});

test('the 3D view builds no dimension chain of its own', () => {
  const src = readFileSync(new URL('../src/ui/ThreeView.tsx', import.meta.url), 'utf8');
  assert.ok(!src.includes('elevationChain'), 'the 3D view is a picture, not a measuring drawing: it must not build chains');
  assert.ok(!src.includes("g.name = 'chains'"), 'the 3D view still builds a chain group');
});
