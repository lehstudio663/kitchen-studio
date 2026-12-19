import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkProject } from '../src/core/checks';
import { addUnit } from '../src/model/commands';
import { createProject } from '../src/model/project';
import { sampleKitchen } from '../src/model/sample';
import { firstFreeSpot, newUnit, snapAlong } from '../src/ui/logic';
import type { StraightUnit } from '../src/core/types';
import { strings } from '../src/ui/strings';
import { catalogueWidth } from '../src/ui/logic';

test('new units go to the first free spot, after the corner unit that eats the start of the wall', () => {
  let p = createProject({ name: 'x', width: 4100, length: 3600 });
  p = addUnit(newUnit(p, 'corner135', 0, 'c')!)(p); // legA 900 on wall 0
  assert.equal(firstFreeSpot(p, 0, 600, 'floor'), 900);
  p = addUnit(newUnit(p, 'base', 0, 'b')!)(p);
  assert.equal((p.units[1] as StraightUnit).along, 900);
  p = addUnit(newUnit(p, 'base', 0, 'b2')!)(p);
  assert.equal((p.units[2] as StraightUnit).along, 1500);
  // the corner also eats the END of the previous wall (wall 3)
  assert.equal(firstFreeSpot(p, 3, 600, 'floor'), 0);
  assert.deepEqual(checkProject(p).filter((i) => i.severity === 'error'), []);
});

test('first free spot fills a gap that is big enough before skipping past it', () => {
  const p = sampleKitchen();
  // wall 0 floor layer in the sample is full from 0 to 4100 (corner 900 + units); wall layer has a gap
  const x = firstFreeSpot(p, 0, 300, 'wall');
  assert.ok(x !== null && x >= 0);
  const spans = checkProject(addUnit({ ...newUnit(p, 'wall', 0, 'w')!, width: 300, along: x! } as StraightUnit)(p)).filter((i) => i.code === 'UNIT_OVERLAP');
  assert.equal(spans.length, 0);
});

test('snapAlong snaps to the wall end, to a neighbour edge, and otherwise rounds to whole mm', () => {
  let p = createProject({ name: 'x', width: 4100, length: 3600 });
  p = addUnit({ ...newUnit(p, 'base', 0, 'a'), id: 'a', along: 0 } as StraightUnit)(p);
  const b = { ...newUnit(p, 'base', 0, 'b'), id: 'b', along: 1000 } as StraightUnit;
  p = addUnit(b)(p);
  assert.equal(snapAlong(p, b, 612, 30), 600); // abuts unit a
  assert.equal(snapAlong(p, b, 3490, 30), 3500); // wall end: 4100 - 600
  assert.equal(snapAlong(p, b, 2000.4, 30), 2000);
});

test('a full wall refuses a new unit instead of placing it past the wall end (REQ-047)', () => {
  // 3000 mm wall, exactly five 600 mm units: nothing fits, so nothing may be created.
  let p = createProject({ name: 'full', width: 3000, length: 3000 });
  for (let i = 0; i < 5; i++) {
    const u = newUnit(p, 'base', 0, `b${i}`);
    assert.ok(u, `unit ${i} should fit`);
    p = addUnit(u!)(p);
  }
  assert.equal(firstFreeSpot(p, 0, 600, 'floor'), null);
  assert.equal(newUnit(p, 'base', 0, 'overflow'), null);
  assert.equal(newUnit(p, 'tall', 0, 'overflow'), null);
  assert.equal(newUnit(p, 'appliance', 0, 'overflow'), null);
  // the upper layer is its own layer: it still has room until it is filled too
  assert.ok(newUnit(p, 'wall', 0, 'upper'));
  let q = p;
  for (let i = 0; i < 5; i++) {
    const u = newUnit(q, 'wall', 0, `w${i}`);
    assert.ok(u, `upper ${i} should fit`);
    q = addUnit(u!)(q);
  }
  assert.equal(firstFreeSpot(q, 0, 600, 'wall'), null);
  assert.equal(newUnit(q, 'wall', 0, 'overflowUpper'), null);
  assert.deepEqual(checkProject(q).filter((i) => i.code === 'OUT_OF_WALL'), []);
  // the project is untouched and no check reports a unit outside the wall
  assert.equal(p.units.length, 5);
  assert.deepEqual(p.units.map((u) => (u as StraightUnit).along), [0, 600, 1200, 1800, 2400]);
  assert.deepEqual(checkProject(p).filter((i) => i.code === 'OUT_OF_WALL'), []);
});

test('a wall with exactly the unit width left still accepts that unit (REQ-047)', () => {
  let p = createProject({ name: 'tight', width: 3000, length: 3000 });
  for (let i = 0; i < 4; i++) p = addUnit(newUnit(p, 'base', 0, `b${i}`)!)(p);
  assert.equal(firstFreeSpot(p, 0, 600, 'floor'), 2400);
  const u = newUnit(p, 'base', 0, 'last');
  assert.ok(u);
  p = addUnit(u!)(p);
  assert.equal((p.units[4] as StraightUnit).along, 2400);
  assert.deepEqual(checkProject(p).filter((i) => i.code === 'OUT_OF_WALL'), []);
  // and the wall is now full: the sixth is refused
  assert.equal(newUnit(p, 'base', 0, 'sixth'), null);
});

test('a corner unit whose legs do not fit the walls is refused (REQ-047)', () => {
  // 700 mm walls cannot hold a 900 mm leg of the 135 corner.
  const p = createProject({ name: 'small', width: 700, length: 700 });
  assert.equal(newUnit(p, 'corner135', 0, 'c'), null);
  // but the 600 mm wall corner fits exactly
  assert.ok(newUnit(p, 'wallCorner135', 0, 'wc'));
});

test('the refusal message names the wall and the width in both languages (REQ-047)', () => {
  const ar = strings('ar').wallFull.replace('{n}', '2').replace('{w}', '600');
  const en = strings('en').wallFull.replace('{n}', '2').replace('{w}', '600');
  assert.equal(ar, 'الحيطة 2 مليانة، مفيش مكان لوحدة 600 مم. اختار حيطة تانية.');
  assert.match(en, /Wall 2 is full, no room for a 600 mm unit/);
  assert.equal(catalogueWidth('base'), 600);
  assert.equal(catalogueWidth('spacer'), 20);
  assert.equal(catalogueWidth('island'), 1800);
});
