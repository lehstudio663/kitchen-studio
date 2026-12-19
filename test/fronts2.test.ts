import assert from 'node:assert/strict';
import { test } from 'node:test';
import { defaultFronts, frontProblems, frontsOf, FRONT_GAP } from '../src/core/fronts2';
import type { StraightUnit } from '../src/core/types';

const base = (over: Partial<StraightUnit> = {}): StraightUnit => ({
  id: 'u', shape: 'straight', name: 'قاعدة', category: 'base', wall: 0, along: 0,
  width: 600, depth: 600, height: 900, elevation: 0, ...over,
});

test('a 600 base with two doors gets two leaves that fill the opening', () => {
  const u = base({ doors: 2 });
  const fronts = defaultFronts(u);
  assert.equal(fronts.length, 2);
  const total = fronts.reduce((s, f) => s + f.width, 0);
  assert.equal(total, 600 - FRONT_GAP * 2);
  assert.deepEqual(frontProblems(u), []);
});

test('a drawer unit stacks its drawers from the bottom and fills the height', () => {
  const u = base({ drawers: 3, drawerHeights: [200, 296, 400] });
  const fronts = defaultFronts(u);
  assert.deepEqual(fronts.map((f) => f.y), [2, 202, 498]);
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
  assert.equal(width!.value, 204, '800 mm of leaves for a 596 mm opening');
});

test('two fronts on top of each other are reported as an overlap', () => {
  const u = base({ fronts: [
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
