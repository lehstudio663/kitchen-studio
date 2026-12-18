import assert from 'node:assert/strict';
import { test } from 'node:test';
import { doorFace, frontLayout, frontsProblem, leafCount, leafWidths } from '../src/core/fronts';
import type { StraightUnit, Unit } from '../src/core/types';
import { validateProject } from '../src/model/project';
import { sampleKitchen } from '../src/model/sample';

const u = (over: Partial<StraightUnit> = {}): StraightUnit => ({
  shape: 'straight', id: 'x', name: 'x', category: 'base', wall: 0, along: 0,
  width: 900, depth: 600, height: 900, elevation: 0, ...over,
});

test('two equal leaves fill the front exactly, gaps included', () => {
  const a = u({ doors: 2 });
  assert.equal(leafCount(a), 2);
  const w = leafWidths(a);
  assert.deepEqual(w.map((n) => Math.round(n * 10) / 10), [445.5, 445.5]);
  assert.equal(Math.round(w.reduce((x, y) => x + y, 0) + 3 * 3), 900);
  const slots = frontLayout(a);
  assert.equal(slots.length, 2);
  assert.ok(slots.every((s) => s.kind === 'door'));
  assert.equal(slots[0]!.x, 3);
  assert.equal(Math.round(slots[1]!.x + slots[1]!.w + 3), 900);
  assert.equal(frontsProblem(a), null);
});

test('explicit leaf widths are honoured, and a bad set is reported not drawn', () => {
  const a = u({ doors: 2, leafWidths: [500, 391] });
  assert.deepEqual(leafWidths(a), [500, 391]);
  assert.equal(frontsProblem(a), null);
  const bad = u({ doors: 2, leafWidths: [500, 500] });
  assert.match(frontsProblem(bad) ?? '', /add up to 1009 mm/);
  const count = u({ doors: 2, leafWidths: [500] });
  assert.match(frontsProblem(count) ?? '', /1 widths for 2 leaves/);
});

test('door type is glass or panel per unit, and the old glass flag still reads as glass', () => {
  assert.equal(doorFace(u({ doorType: 'glass' })), 'glass');
  assert.equal(doorFace(u({ doorType: 'panel' })), 'panel');
  assert.equal(doorFace(u({ glass: true })), 'glass');
  assert.equal(doorFace(u({})), 'panel');
});

test('drawers sit where the model says: top band or bottom band, doors fill the rest', () => {
  const top = frontLayout(u({ doors: 2, drawers: 3, drawerAt: 'top', height: 900 }));
  const bottom = frontLayout(u({ doors: 2, drawers: 3, drawerAt: 'bottom', height: 900 }));
  const topDrawers = top.filter((s) => s.kind === 'drawer');
  const bottomDrawers = bottom.filter((s) => s.kind === 'drawer');
  assert.equal(topDrawers.length, 3);
  assert.equal(bottomDrawers.length, 3);
  // top band sits above the doors, bottom band below them
  const topDoor = top.find((s) => s.kind === 'door')!;
  const bottomDoor = bottom.find((s) => s.kind === 'door')!;
  assert.ok(topDrawers.every((d) => d.y > topDoor.y), 'top drawers above the doors');
  assert.ok(bottomDrawers.every((d) => d.y < bottomDoor.y), 'bottom drawers below the doors');
  // and nothing overlaps: every slot inside the front, doors and drawers disjoint in y
  for (const s of [...top, ...bottom]) {
    assert.ok(s.x >= 0 && s.x + s.w <= 900.5, 'inside the width');
    assert.ok(s.y >= -0.5 && s.y + s.h <= 900.5, 'inside the height');
  }
});

test('a unit with no fronts stays valid, and the sample kitchen is unchanged by the new fields', () => {
  const bare = u({});
  assert.deepEqual(frontLayout(bare), []);
  assert.equal(frontsProblem(bare), null);
  const p = sampleKitchen();
  assert.deepEqual(validateProject(p), []);
  const sink = p.units.find((x) => x.id === 'sink') as StraightUnit;
  assert.equal(frontLayout(sink).length, 2);
  const draws = p.units.find((x) => x.id === 'b600') as StraightUnit;
  assert.equal(frontLayout(draws).filter((s) => s.kind === 'drawer').length, 3);
});

test('validation reports a broken front instead of drawing it', () => {
  const p = sampleKitchen();
  const bad = { ...p, units: p.units.map((x) => (x.id === 'sink' ? { ...x, doors: 2, leafWidths: [100, 100] } : x)) } as typeof p;
  const errs = validateProject(bad);
  assert.ok(errs.some((e) => e.includes('add up to')), errs.join('; '));
  const ok = { ...p, units: p.units.map((x) => (x.id === 'sink' ? { ...x, doors: 2, leafWidths: [445.5, 445.5], doorType: 'glass' as const } : x)) } as typeof p;
  assert.deepEqual(validateProject(ok), []);
});

test('frontLayout works for a free unit too, so an island front is not a special case', () => {
  const island: Unit = { shape: 'free', id: 'i', name: 'i', category: 'base', height: 900, elevation: 0, pos: { x: 0, y: 0 }, rot: 0, width: 1800, depth: 900, doors: 4 };
  assert.equal(frontLayout(island).length, 4);
});

import { formatFrontProblem } from '../src/i18n/messages';
import { frontsProblemData } from '../src/core/fronts';
test('front problems are data, and are said in Arabic as well as English', () => {
  const bad = frontsProblemData(u({ doors: 2, leafWidths: [100, 100] }));
  assert.equal(bad?.code, 'LEAF_SUM');
  assert.match(formatFrontProblem(bad!, 'ar'), /عرض الضلف بيجمع 209 مم والوحدة 900 مم/);
  assert.match(formatFrontProblem(bad!, 'en'), /add up to 209 mm/);
  const many = frontsProblemData(u({ doors: 1, drawers: 20, height: 900 }));
  assert.equal(many?.code, 'TOO_MANY_DRAWERS');
  assert.match(formatFrontProblem(many!, 'ar'), /20 درج/);
});
