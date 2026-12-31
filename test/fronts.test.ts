import assert from 'node:assert/strict';
import { test } from 'node:test';
import { doorFace, frontLayout, frontsProblem, frontsProblemData, leafCount, leafWidths } from '../src/core/fronts';
import type { StraightUnit, Unit } from '../src/core/types';
import { validateProject } from '../src/model/project';
import * as fronts2 from '../src/core/fronts2';
import { frontProblems } from '../src/core/fronts2';
import { sampleKitchen } from '../src/model/sample';
import { newUnitOr } from '../src/ui/logic';
import { createProject } from '../src/model/project';

const u = (over: Partial<StraightUnit> = {}): StraightUnit => ({
  shape: 'straight', id: 'x', name: 'x', category: 'base', wall: 0, along: 0,
  width: 900, depth: 600, height: 900, elevation: 0, ...over,
});

test('two equal leaves fill the front exactly, gaps included', () => {
  const a = u({ doors: 2 });
  assert.equal(leafCount(a), 2);
  const w = leafWidths(a);
  // FRONT_GAP 2.5: 900 - 3 gaps of 2.5 = 892.5, so two leaves of 446.25 (445.5 under the old 3 in fronts.ts).
  assert.deepEqual(w.map((n) => Math.round(n * 10) / 10), [446.3, 446.3]);
  assert.equal(Math.round(w.reduce((x, y) => x + y, 0) + 3 * 2.5), 900);
  const slots = frontLayout(a);
  assert.equal(slots.length, 2);
  assert.ok(slots.every((s) => s.kind === 'door'));
  assert.equal(slots[0]!.x, 2.5);
  assert.equal(Math.round(slots[1]!.x + slots[1]!.w + 2.5), 900);
  assert.equal(frontsProblem(a), null);
});

test('explicit leaf widths are honoured, and a bad set is reported not drawn', () => {
  // 900 less three gaps of 2.5 = 892.5, so an honoured pair sums to 892.5 (it was 891 under the old 3).
  const a = u({ doors: 2, leafWidths: [500, 392.5] });
  assert.deepEqual(leafWidths(a), [500, 392.5]);
  assert.equal(frontsProblem(a), null);
  const bad = u({ doors: 2, leafWidths: [500, 500] });
  // 500 + 500 + three gaps of 2.5 = 1007.5, printed as 1008 (it was 1009 under the old 3).
  assert.match(frontsProblem(bad) ?? '', /add up to 1008 mm/);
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

test('the front path and the sheet path give the same front for the same unit', () => {
  // `frontLayout` feeds the editor's leaf and drawer fields; `frontsOf` feeds the sheet, the 3D and the cut list.
  // They measured the same unit against two different heights - the unit's own height in one, the opening above the
  // plinth in the other - so a 900 base unit's door read 895 in the editor and 815 on the paper. One opening now.
  const { frontsOf } = fronts2;
  const cases: Unit[] = [
    u({ doors: 2, height: 900 }),
    u({ doors: 0, leaves: 0, drawers: 3, height: 900 }),
    u({ doors: 2, drawers: 2, drawerAt: 'top', height: 900 }),
    u({ doors: 2, drawers: 3, drawerAt: 'bottom', height: 900, drawerHeights: [150, 200, 250] }),
    u({ category: 'wall', height: 800, elevation: 1500, doors: 1 }),
    u({ height: 820, elevation: 80, doors: 2 }),
    u({ height: 900, doors: 2, plinth: { height: 100, colour: '#cccccc' } }),
  ];
  const r2 = (n: number) => Math.round(n * 100) / 100;
  for (const unit of cases) {
    const editor = frontLayout(unit);
    const sheet = frontsOf(unit);
    const label = JSON.stringify(unit);
    // The band the fronts fill is the same on both paths: the same floor line and the same top edge.
    assert.equal(r2(Math.min(...editor.map((s) => s.y))), r2(Math.min(...sheet.map((f) => f.y))), `floor line ${label}`);
    assert.equal(r2(Math.max(...editor.map((s) => s.y + s.h))), r2(Math.max(...sheet.map((f) => f.y + f.height))), `top edge ${label}`);
    const doorHeights = editor.filter((s) => s.kind === 'door').map((s) => r2(s.h));
    const leafHeights = sheet.filter((f) => f.kind === 'leaf').map((f) => r2(f.height));
    if (doorHeights.length === leafHeights.length) assert.deepEqual(doorHeights, leafHeights, `leaf heights ${label}`);
    const drawerHeights = editor.filter((s) => s.kind === 'drawer').map((s) => r2(s.h));
    const sheetDrawers = sheet.filter((f) => f.kind === 'drawer').map((f) => r2(f.height));
    assert.deepEqual(drawerHeights, sheetDrawers, `drawer heights ${label}`);
  }
});

test('validation reports a broken front instead of drawing it', () => {
  const p = sampleKitchen();
  const bad = { ...p, units: p.units.map((x) => (x.id === 'sink' ? { ...x, doors: 2, leafWidths: [100, 100] } : x)) } as typeof p;
  const errs = validateProject(bad);
  assert.ok(errs.some((e) => e.includes('add up to')), errs.join('; '));
  const ok = { ...p, units: p.units.map((x) => (x.id === 'sink' ? { ...x, doors: 2, leafWidths: [446.25, 446.25], doorType: 'glass' as const } : x)) } as typeof p;
  assert.deepEqual(validateProject(ok), []);
});

test('frontLayout works for a free unit too, so an island front is not a special case', () => {
  const island: Unit = { shape: 'free', id: 'i', name: 'i', category: 'base', height: 900, elevation: 0, pos: { x: 0, y: 0 }, rot: 0, width: 1800, depth: 900, doors: 4 };
  assert.equal(frontLayout(island).length, 4);
});

import { formatFrontProblem } from '../src/i18n/messages';
test('front problems are data, and are said in Arabic as well as English', () => {
  const bad = frontsProblemData(u({ doors: 2, leafWidths: [100, 100] }));
  assert.equal(bad?.code, 'LEAF_SUM');
  // 100 + 100 + three gaps of 2.5 = 207.5, printed as 208 (it was 209 under the old 3).
  assert.match(formatFrontProblem(bad!, 'ar'), /عرض الضلف بيجمع 208 مم والوحدة 900 مم/);
  assert.match(formatFrontProblem(bad!, 'en'), /add up to 208 mm/);
  const many = frontsProblemData(u({ doors: 1, drawers: 20, height: 900 }));
  assert.equal(many?.code, 'TOO_MANY_DRAWERS');
  assert.match(formatFrontProblem(many!, 'ar'), /20 درج/);
});

test('each drawer can have its own height, and the doors take what is left', () => {
  const uu = u({ doors: 2, drawers: 3, drawerAt: 'bottom', height: 900, drawerHeights: [150, 200, 250] });
  assert.equal(frontsProblem(uu), null);
  const slots = frontLayout(uu);
  const dr = slots.filter((s) => s.kind === 'drawer').sort((a, b) => a.y - b.y);
  assert.deepEqual(dr.map((d) => d.h), [150, 200, 250]);
  // The fronts start above the plinth, so the floor line is 80 + 2.5: 82.5, then 82.5+150+2.5=235, then
  // 235+200+2.5=437.5. (They were 3/155/358 when this path measured from the unit's own floor with no plinth.)
  assert.deepEqual(dr.map((d) => Math.round(d.y)), [83, 235, 438]);
  const door = slots.find((s) => s.kind === 'door')!;
  // The opening is 900 - 80 - 5 = 815; the drawers take 600 + two reveals, one reveal goes between the bands, so the
  // doors get 815 - 605 - 2.5 = 207.5 above the drawer band, starting at 690.
  assert.equal(door.h, 207.5);
  assert.equal(door.y, 690);
  assert.ok(Math.abs(door.y + door.h + 2.5 - 900) < 0.5, 'the front closes at the top edge');
});

test('explicit drawer heights are checked: wrong count, zero, and too tall for the front', () => {
  const count = frontsProblemData(u({ doors: 1, drawers: 2, drawerHeights: [100] }));
  assert.equal(count?.code, 'DRAWER_COUNT');
  assert.match(formatFrontProblem(count!, 'ar'), /1 ارتفاع لـ2 درج/);
  const zero = frontsProblemData(u({ doors: 1, drawers: 2, drawerHeights: [0, 100] }));
  assert.equal(zero?.code, 'DRAWER_ZERO');
  const tall = frontsProblemData(u({ doors: 1, drawers: 2, height: 900, drawerHeights: [500, 500] }));
  assert.equal(tall?.code, 'DRAWER_SUM');
  assert.match(formatFrontProblem(tall!, 'ar'), /1003 مم من 900 مم/);
});

test('drawers and doors live in the same unit, and the layout never overlaps', () => {
  // Four gaps of 2.5 = 10, so three leaves sum to 890 (they summed to 888 under the old 3).
  const uu = u({ doors: 3, leafWidths: [296.5, 296.5, 297], drawers: 2, drawerAt: 'top', drawerHeights: [120, 180] });
  assert.equal(frontsProblem(uu), null);
  const slots = frontLayout(uu);
  assert.equal(slots.filter((s) => s.kind === 'door').length, 3);
  assert.equal(slots.filter((s) => s.kind === 'drawer').length, 2);
  for (let i = 0; i < slots.length; i++) {
    for (let j = i + 1; j < slots.length; j++) {
      const a = slots[i]!, b = slots[j]!;
      const overlap = a.x < b.x + b.w - 0.01 && b.x < a.x + a.w - 0.01 && a.y < b.y + b.h - 0.01 && b.y < a.y + a.h - 0.01;
      assert.ok(!overlap, `slots ${i} and ${j} overlap`);
    }
  }
});

test('a leaf that fills its opening exactly is not a broken front', () => {
  // His files store leaves at 596 against an opening of 596, and the check added the edge reveals a second
  // time, so work that fits exactly was reported as two millimetres short. The genuine cases must still fire.
  const sink = (o: Partial<StraightUnit>) => u({ applianceKind: 'sink', width: 600, ...o });
  // The opening of a 600 unit is 600 - 2 x 2.5 = 595 now, so a leaf that fills it is 595 (it was 596 under the old 2).
  assert.equal(frontsProblem(sink({ leaves: 1, doors: 1, leafWidths: [595] })), null, 'a leaf equal to the opening');
  assert.equal(frontsProblem(sink({ leaves: 2, doors: 2, leafWidths: [297.5, 297.5] })), null, 'two leaves filling it');
  // Two leaves and the one gap between them have to fit the 595 opening: 296 + 296 + 2.5 = 594.5 (297/297 was the
  // old 2 mm layout, and it is now 7 mm over the opening).
  assert.equal(frontsProblem(sink({ leaves: 2, doors: 2, leafWidths: [296, 296] })), null, 'the sink layout, one reveal between them');
  assert.match(frontsProblem(sink({ leaves: 2, doors: 2, leafWidths: [400, 400] })) ?? '', /add up to/, 'a leaf larger than its opening is still reported');
  assert.match(frontsProblem(sink({ leaves: 2, doors: 2, leafWidths: [100, 100] })) ?? '', /add up to/, 'and so is a front that does not fit');
  assert.match(frontsProblem(sink({ leaves: 2, doors: 2, leafWidths: [596] })) ?? '', /widths for/, 'a count that cannot be built is still reported');
  // Every unit type the app can create passes its own validator on the defaults it ships with.
  for (const key of ['sinkUnit', 'base', 'appliance', 'hood', 'duct', 'sink', 'fridge', 'washer', 'cooker', 'tall', 'wall'] as const) {
    const made = newUnitOr(createProject({ name: 't', width: 4000, length: 3000 }), key as never, 0, key);
    assert.ok(made.unit, `${key} is created`);
    assert.equal(frontsProblem(made.unit as StraightUnit), null, `${key} passes its own validator on its defaults`);
  }
});

test('the reveal a sink front owes is one per gap between leaves, so a single leaf owes none', () => {
  // Audit, 23 Dec: a fresh 600 sink unit with one door reported «leaves 596.0 mm, opening 596.0 mm». The check
  // charged a flat FRONT_GAP as if a gap between two leaves were always owed, so a leaf that fills its opening
  // exactly was accused of being 2 mm wide of it. The genuine case has to keep firing.
  const sink = (o: Partial<StraightUnit>) => u({ applianceKind: 'sink', width: 600, ...o });
  assert.deepEqual(frontProblems(sink({ leaves: 1, doors: 1 })).filter((p) => p.code === 'WIDTH'), [], 'one leaf, equal to its opening');
  assert.deepEqual(frontProblems(sink({ leaves: 2, doors: 2 })).filter((p) => p.code === 'WIDTH'), [], 'two leaves sharing one gap');
  // A front that is genuinely wider than its opening is still a problem.
  const tooWide = frontProblems(u({ leaves: 2, doors: 2, leafWidths: [400, 400] })).filter((p) => p.code === 'WIDTH');
  assert.equal(tooWide.length, 1, 'a leaf larger than its opening still fires');
  // The opening is 595 tall-side... no: the height of a 600 sink unit's opening is 600 - 5 = 595; the message prints the opening it measured, 895 for a 900 unit.
  // The message carries the stored sum, the reveals between the leaves and the opening it is measured against, so the
  // numbers on it are not two equal ones a reader would ignore (review, 31 Dec, item 3).
  assert.match(tooWide[0]!.message, /الضلف المخزّنة 800(\.0)? \+ فواصل 2\.5 = 802\.5 مم مقابل فتحة 895(\.0)? مم/);
});
