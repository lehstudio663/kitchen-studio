import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { migrateProject } from '../src/model/project';
import { unitDetailNumbers, unitDetailSvg } from '../src/render2d/unitDetailSvg';
import { cornerFronts } from '../src/core/fronts';
import { frontsOf } from '../src/core/fronts2';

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

/**
 * The detail and the cut list must print the SAME door.
 *
 * The detail read `frontsOf()`, which answers an empty list for a corner, so it fell back to splitting the leg in two
 * and printed two 448×736 doors on a 135° corner whose one door is 418×814 — against every other page of the same PDF.
 */
test('a corner unit is detailed with its own leaves, the ones the cut list cuts', () => {
  const p = kitchen();
  const corner = p.units.find((u) => u.shape === 'corner' && u.elevation < 1000)!;
  const n = unitDetailNumbers(p, corner);
  const leaves = cornerFronts(corner);
  assert.equal(n.fronts.length, leaves.length, 'one detail row per real leaf');
  for (let i = 0; i < leaves.length; i += 1) {
    assert.equal(n.fronts[i]!.widthMm, Math.round(leaves[i]!.width), 'the width the cut list cuts');
    assert.equal(n.fronts[i]!.heightMm, Math.round(leaves[i]!.height), 'and the height');
  }
});

test('the fronts are laid out across the face, not stacked on one point', () => {
  const p = kitchen();
  const u = p.units.find((x) => x.shape === 'straight' && x.category === 'base' && frontsOf(x).length >= 2)!;
  const svg = unitDetailSvg(p, u.id)!;
  const xs = [...svg.matchAll(/<rect x="([\d.]+)" y="[\d.]+" width="[\d.]+" height="[\d.]+" fill="none" stroke="#5b6670"/g)].map((m) => Number(m[1]));
  assert.ok(xs.length >= 2, 'more than one front is drawn');
  assert.equal(new Set(xs).size, xs.length, 'each front has its own x');
});

test('the detail page declares its scale and prints it', () => {
  const p = kitchen();
  const svg = unitDetailSvg(p, p.units[0]!.id)!;
  assert.ok(/data-scale="\d+"/.test(svg));
  assert.ok(svg.includes('مقياس التفصيل'));
});
