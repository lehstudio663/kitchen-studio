import assert from 'node:assert/strict';
import { test } from 'node:test';
import { defaultFronts, frontProblems, frontsOf, FRONT_GAP } from '../src/core/fronts2';
import { plinthHeight } from '../src/core/baseDetails';
import type { StraightUnit } from '../src/core/types';

const base = (over: Partial<StraightUnit> = {}): StraightUnit => ({
  id: 'u', shape: 'straight', name: 'قاعدة', category: 'base', wall: 0, along: 0,
  width: 600, depth: 600, height: 900, elevation: 0, ...over,
});

test('a 600 base with two doors gets two leaves that fill the opening', () => {
  const u = base({ doors: 2 });
  const fronts = defaultFronts(u);
  assert.equal(fronts.length, 2);
  // The leaves plus the ONE reveal between them fill the span (600 - 2 x 2.5 = 595): 296.25 each, not 297.5.
  // At 297.5 the two leaves met in the middle with no reveal, and the sheet printed 297.5 + 297.5 = 595 in a 595
  // opening - two doors with nothing between them. Workshop review, 31 Dec, defect 1.
  assert.equal(fronts[0]!.width, 296.25);
  assert.equal(fronts[1]!.x, FRONT_GAP + 296.25 + FRONT_GAP);
  const total = fronts.reduce((s, f) => s + f.width, 0) + FRONT_GAP;
  assert.equal(total, 600 - FRONT_GAP * 2);
  assert.deepEqual(frontProblems(u), []);
});

test('a drawer unit stacks its drawers from the bottom and fills the height', () => {
  // 200 + 295 + 400 = 895 = 900 - 2 x FRONT_GAP at the owner's 2.5. The old [200, 296, 400] summed to 896, which was
  // exactly a 2 mm front, and it now reads as a 1 mm HEIGHT problem: the fixture was written for the old gap.
  // `noPlinth` on purpose: the heights are written to sum to the unit's own height (200 + 295 + 400 = 895 = 900 - 5),
  // so this test is about the stacking, not about the plinth. With the 80 default the opening is 815 and an 895 bank is
  // correctly reported as a HEIGHT problem.
  // The heights now leave a gap between the drawers, so they sum to 890 and the two gaps take it to 895 (900 - 5).
  const u = base({ noPlinth: true, drawers: 3, drawerHeights: [200, 290, 400] });
  const fronts = defaultFronts(u);
  // The offsets are the gap and the drawer heights, so they are written from FRONT_GAP: at 2.5 this is
  // [2.5, 202.5, 498.5] where it used to be [2, 202, 498] at a 2 mm gap (owner's gap, 31 Dec).
  // The default bank is built above the plinth now, not from the floor: the first drawer starts at 80 + 2.5.
  const base0 = plinthHeight(u) + FRONT_GAP;
  assert.deepEqual(fronts.map((f) => f.y), [base0, base0 + 200 + FRONT_GAP, base0 + 200 + FRONT_GAP + 290 + FRONT_GAP]);
  assert.deepEqual(frontProblems(u), []);
});

test('a leaf wider than its opening is reported with the exact millimetres', () => {
  const u = base({ fronts: [
    { kind: 'leaf', x: 2, y: 2, width: 400, height: 896 },
    { kind: 'leaf', x: 402, y: 2, width: 400, height: 896 },
  ] });
  const problems = frontProblems(u);
  const width = problems.find((p) => p.code === 'WIDTH');
  assert.ok(width, 'a width problem is reported');
  // 800 mm of leaves in a 595 mm opening: 205, not the 204 of a 2 mm gap. The opening is width - 2 x FRONT_GAP and
  // the owner's gap is 2.5 (31 Dec).
  assert.equal(width!.value, 205, '800 mm of leaves for a 595 mm opening');
});

test('two fronts on top of each other are reported as an overlap', () => {
  // `noPlinth` on purpose: the subject here is the overlap rule. With a plinth the same leaf is scaled by 820/900 and
  // the overlap reads 273.33 - a true number about a different question, measured in test/plinth-default.test.ts.
  const u = base({ noPlinth: true, fronts: [
    { kind: 'leaf', x: 2, y: 2, width: 596, height: 896 },
    { kind: 'drawer', x: 2, y: 400, width: 596, height: 300 },
  ] });
  const overlap = frontProblems(u).find((p) => p.code === 'OVERLAP');
  assert.ok(overlap);
  assert.equal(overlap!.value, 300, 'the drawer sits 300 mm inside the leaf');
});

test('a front taller than the unit is reported as outside', () => {
  const u = base({ fronts: [{ kind: 'leaf', x: 2, y: 2, width: 596, height: 1000 }] });
  assert.ok(frontProblems(u).some((p) => p.code === 'OUTSIDE'));
});

test('frontsOf reads the explicit layout when there is one, and defaults otherwise', () => {
  const explicit = [{ kind: 'leaf' as const, x: 2, y: 2, width: 596, height: 896 }];
  assert.equal(frontsOf(base({ fronts: explicit })).length, 1);
  assert.equal(frontsOf(base({ doors: 2 })).length, 2);
});

test('a broken front layout shows up as an issue on the unit', async () => {
  const { checkProject } = await import('../src/core/checks');
  const { sampleKitchen } = await import('../src/model/sample');
  const p = sampleKitchen();
  const first = p.units.find((u) => u.shape === 'straight')!;
  const broken = {
    ...p,
    units: p.units.map((u) => (u.id === first.id
      ? { ...u, fronts: [{ kind: 'leaf' as const, x: 2, y: 2, width: 9999, height: 100 }] }
      : u)),
  };
  const issues = checkProject(broken).filter((i) => i.code === 'FRONT_PROBLEM');
  assert.ok(issues.length >= 1, 'the unit reports at least one front problem');
  assert.equal(issues[0]!.unitIds[0], first.id);
});

test('a front wider than 450 mm is split into two leaves, a narrower one stays one leaf', () => {
  const wide = base({ doors: 1, width: 600 });
  assert.equal(defaultFronts(wide).length, 2);
  const narrow = base({ doors: 1, width: 400 });
  assert.equal(defaultFronts(narrow).length, 1);
});
