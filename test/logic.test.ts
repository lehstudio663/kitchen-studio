import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkProject } from '../src/core/checks';
import { planSvg } from '../src/render2d/planSvg';
import { addUnit } from '../src/model/commands';
import { createProject } from '../src/model/project';
import { sampleKitchen } from '../src/model/sample';
import { firstFreeSpot, newUnit, newUnitOr, snapAlong } from '../src/ui/logic';
import { fillWall, LABELS_AR } from '../src/model/templates';
import { readFileSync } from 'node:fs';
import { deserializeProject } from '../src/model/project';
import { lRoom, rectRoom, uRoom } from '../src/core/room';
import { replaceRoom } from '../src/model/commands';
import { runReports } from '../src/core/checks';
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

test('the refusal message names the wall, the obstruction and what to do, in both languages (REQ-047, REQ-053)', () => {
  const fill = (tpl: string, r: { wall: number; width: number; used?: number; available?: number; count?: number }, who?: { name: string; width: number }): string =>
    tpl
      .replace('{n}', String(r.wall + 1))
      .replace('{w}', String(who ? who.width : r.width))
      .replace('{c}', String(r.count ?? 0))
      .replace('{u}', String(r.used ?? 0))
      .replace('{a}', String(r.available ?? 0))
      .replace('{f}', '0')
      .replace('{corner}', '')
      .replace('{name}', who?.name ?? '');
  const ar = fill(strings('ar').wallFull, { wall: 1, width: 600, used: 2400, available: 2400, count: 4 }, { name: 'قاعدة', width: 600 });
  assert.match(ar, /الحيطة 2 مليانة: 2400 مم وحدات عليها = 2400 مم/);
  assert.match(ar, /«قاعدة»/);
  assert.match(ar, /هاتني عليها/);
  const en = fill(strings('en').cornerTaken, { wall: 2, width: 900 }, { name: 'Base', width: 900 });
  assert.match(en, /The corner on wall 3 is taken/);
  assert.match(en, /"Base" holds 900 mm/);
  assert.equal(catalogueWidth('base'), 600);
  assert.equal(catalogueWidth('spacer'), 20);
  assert.equal(catalogueWidth('island'), 1800);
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

test('a corner unit refuses a corner another unit already holds (REQ-048)', () => {
  // 3000 wall filled to the end, then a corner unit at the corner of that wall: its 900 leg has nowhere to go.
  let p = createProject({ name: 'corner-taken', width: 3000, length: 3000 });
  p = fillWall(0, 'floor', LABELS_AR)(p);
  const r = newUnitOr(p, 'corner135', 0, 'c');
  assert.equal(r.unit, undefined);
  assert.equal(r.refusal?.reason, 'corner-taken');
  assert.equal(r.refusal?.wall, 0);
  assert.equal(r.refusal?.width, 900);
  assert.equal(newUnit(p, 'corner135', 0, 'c'), null);
  // nothing was created, so the wall still reads 3000 of 3000 and no overrun is invented
  const rep = runReports(p).find((x) => x.wall === 0 && x.layer === 'floor');
  assert.equal(rep?.used, 3000);
  assert.equal(rep?.overrun, 0);
  assert.deepEqual(checkProject(p).filter((i) => i.code === 'RUN_OVERRUN' || i.code === 'UNIT_OVERLAP'), []);
});

test('a corner unit that fits an empty corner is still created (REQ-048)', () => {
  const p = createProject({ name: 'corner-free', width: 3000, length: 3000 });
  const r = newUnitOr(p, 'corner135', 0, 'c');
  assert.ok(r.unit);
  assert.equal(r.refusal, undefined);
  // and the fill on that wall stops short of the corner's leg instead of running over it
  const filled = fillWall(0, 'floor', LABELS_AR)(addUnit(r.unit!)(p));
  const onWall = filled.units.filter((u) => u.shape === 'straight' && (u as StraightUnit).wall === 0);
  assert.ok(onWall.length > 0, 'the rest of the wall should still be filled');
  for (const u of onWall) assert.ok((u as StraightUnit).along >= 900, 'a unit was placed inside the corner leg');
  const rep = runReports(filled).find((x) => x.wall === 0 && x.layer === 'floor');
  assert.equal(rep?.overrun, 0);
  assert.deepEqual(checkProject(filled).filter((i) => i.code === 'RUN_OVERRUN' || i.code === 'UNIT_OVERLAP'), []);
});

test('filling a wall that a corner unit already holds stops at the corner, on both of its walls (REQ-048)', () => {
  let p = createProject({ name: 'corner-fill', width: 3000, length: 3000 });
  p = addUnit(newUnit(p, 'corner135', 0, 'c')!)(p);
  // wall 0 takes the corner's legA, the wall before it (wall 3) takes legB at its END
  for (const wall of [0, 3]) {
    const filled = fillWall(wall, 'floor', LABELS_AR)(p);
    const rep = runReports(filled).find((x) => x.wall === wall && x.layer === 'floor');
    assert.equal(rep?.overrun, 0, `wall ${wall} overran the corner`);
    assert.deepEqual(checkProject(filled).filter((i) => i.code === 'RUN_OVERRUN' || i.code === 'UNIT_OVERLAP'), [], `wall ${wall}`);
  }
  // the wall after the corner (wall 1) is untouched by it and fills to the end
  const next = fillWall(1, 'floor', LABELS_AR)(p);
  const rep1 = runReports(next).find((x) => x.wall === 1 && x.layer === 'floor');
  assert.equal(rep1?.used, 3000);
});

test('filling every wall of a room leaves a clean plan: no overlap, no overrun, on all three presets (REQ-048)', () => {
  const shapes: Array<[string, (w: number, d: number) => Array<{ x: number; y: number }>]> = [
    ['rect', (w, d) => rectRoom(w, d)],
    ['L', (w, d) => lRoom(w, d, 1200, 1000)],
    ['U', (w, d) => uRoom(w, d, 1200, 1000)],
  ];
  for (const [name, make] of shapes) {
    let p = replaceRoom(make(4100, 3600))(createProject({ name, width: 4100, length: 3600 }));
    for (let w = 0; w < p.room.length; w++) {
      for (const layer of ['floor', 'wall'] as const) p = fillWall(w, layer, LABELS_AR)(p);
    }
    assert.ok(p.units.length > 0, `${name}: nothing was filled`);
    const issues = checkProject(p).map((i) => `${i.code} ${JSON.stringify(i.data)}`);
    assert.deepEqual(issues, [], `${name} room: the fill left issues`);
  }
});

test('a unit placed by hand is refused where the fill left only the corner (REQ-048)', () => {
  // A 4100 x 3600 room, every wall filled: the floor run on wall 3 starts 600 from the corner because the
  // units on wall 2 reach round it. firstFreeSpot must see that and refuse rather than put a unit at 0.
  let p = replaceRoom(rectRoom(4100, 3600))(createProject({ name: 'corners', width: 4100, length: 3600 }));
  for (let w = 0; w < 4; w++) for (const layer of ['floor', 'wall'] as const) p = fillWall(w, layer, LABELS_AR)(p);
  assert.equal(firstFreeSpot(p, 3, 600, 'floor'), null);
  assert.equal(newUnitOr(p, 'base', 3, 'x').refusal?.reason, 'wall-full');
  assert.deepEqual(checkProject(p).filter((i) => i.code === 'UNIT_OVERLAP'), []);
});

test('a tall unit needs the floor layer and the wall layer clear, and is refused when they are not (REQ-049)', () => {
  let p = replaceRoom(rectRoom(4100, 3600))(createProject({ name: 'tall', width: 4100, length: 3600 }));
  for (let w = 0; w < 4; w++) for (const layer of ['floor', 'wall'] as const) p = fillWall(w, layer, LABELS_AR)(p);
  assert.equal(newUnitOr(p, 'tall', 3, 't').refusal?.reason, 'wall-full');
  // on a wall with room in both layers it is still placed, and it overlaps nothing
  const q = createProject({ name: 'empty', width: 4100, length: 3600 });
  const r = newUnitOr(q, 'tall', 0, 't');
  assert.ok(r.unit);
  assert.deepEqual(checkProject(addUnit(r.unit!)(q)).filter((i) => i.code === 'UNIT_OVERLAP'), []);
});

test('an island goes to the nearest clear spot, and is refused when the room has none (REQ-050)', () => {
  // A filled room: the centre is inside a base unit, so the island must move to a clear place.
  let p = replaceRoom(rectRoom(4100, 3600))(createProject({ name: 'island', width: 4100, length: 3600 }));
  for (let w = 0; w < 4; w++) for (const layer of ['floor', 'wall'] as const) p = fillWall(w, layer, LABELS_AR)(p);
  const r = newUnitOr(p, 'island', 0, 'i');
  assert.ok(r.unit, 'the island should find a clear spot in a filled room');
  const after = addUnit(r.unit!)(p);
  assert.deepEqual(checkProject(after).filter((i) => i.code === 'UNIT_OVERLAP'), []);
  // a room too narrow for an island: refused, nothing created
  const small = replaceRoom(rectRoom(1200, 1200))(createProject({ name: 'small', width: 1200, length: 1200 }));
  const s = newUnitOr(small, 'island', 0, 'i');
  assert.equal(s.unit, undefined);
  assert.equal(s.refusal?.reason, 'no-room-middle');
  assert.equal(small.units.length, 0);
});

test('the appliances he named are placed one at a time with real sizes (REQ-051)', () => {
  const p = createProject({ name: 'appliances', width: 6000, length: 3600 });
  const want: Array<[string, number, number, number, number]> = [
    // key, width, depth, height, elevation
    ['hood', 600, 500, 600, 1510],
    ['sink', 600, 600, 900, 0],
    ['fridge', 700, 700, 1800, 0],
    ['washer', 600, 600, 850, 0],
    ['cooker', 600, 600, 850, 0],
  ];
  let cur = p;
  for (const [key, w, d, h, e] of want) {
    const r = newUnitOr(cur, key as never, 0, key);
    assert.ok(r.unit, `${key} was not created`);
    const u = r.unit!;
    assert.equal(u.shape, 'straight');
    if (u.shape !== 'straight') continue;
    assert.equal(u.category, 'appliance', key);
    assert.equal(u.applianceKind, key, key);
    assert.equal(u.width, w, `${key} width`);
    assert.equal(u.depth, d, `${key} depth`);
    assert.equal(u.height, h, `${key} height`);
    assert.equal(u.elevation, e, `${key} elevation`);
    cur = addUnit(u)(cur);
  }
  assert.equal(cur.units.length, 5);
  // the hood hangs over the base run, so it does not collide with the sink or the cooker below it
  assert.deepEqual(checkProject(cur).filter((i) => i.code === 'UNIT_OVERLAP'), []);
  // every one of them draws its own symbol on the plan
  const svg = planSvg(cur);
  for (const kind of ['hood', 'sink', 'fridge', 'washer', 'cooker']) {
    assert.ok(svg.includes(`data-appliance="${kind}"`), `${kind} has no plan symbol`);
  }
});

test('a fridge needs the wall layer clear as well, because it stands taller than the uppers (REQ-051)', () => {
  let p = createProject({ name: 'fridge', width: 3000, length: 3000 });
  p = fillWall(0, 'wall', LABELS_AR)(p); // uppers all along wall 0
  const r = newUnitOr(p, 'fridge', 0, 'f');
  assert.equal(r.unit, undefined);
  assert.equal(r.refusal?.reason, 'wall-full');
});

test('a corner held by the next wall is drawn as a ghost on this wall, without a second unit (REQ-056)', () => {
  const p = replaceRoom(rectRoom(4100, 3600))(createProject({ name: 'ghost', width: 4100, length: 3600 }));
  const withUnit = addUnit(newUnit(p, 'base', 0, 'b')!)(p); // a 600-deep base at the start of wall 0
  const svg = planSvg(withUnit, {});
  const ghosts = [...svg.matchAll(/data-kind="corner-ghost" data-id="([^"]+)" data-wall="(\d+)"/g)];
  assert.ok(ghosts.length > 0, 'no corner ghost was drawn');
  assert.ok(ghosts.some((g) => g[2] === '3'), 'the corner is not shown as taken on the neighbouring wall');
  assert.equal(withUnit.units.length, 1);
  assert.equal(runReports(withUnit).find((r) => r.wall === 0 && r.layer === 'floor')?.used, 600);
});

test('his own export fills the wall for a real reason: the corner is held by the unit on the next wall (REQ-053)', () => {
  const p = deserializeProject(readFileSync('test/fixtures/user-kitchen-2400x2100.kcad.json', 'utf8'));
  const r = newUnitOr(p, 'base', 1, 'x'); // wall 2 in his numbering, the one in his screenshot
  assert.equal(r.unit, undefined);
  assert.equal(r.refusal?.reason, 'wall-full');
  assert.ok((r.refusal?.used ?? 0) > 0);
  assert.ok(r.refusal?.cornerTaker, 'the refusal does not say what holds the corner');
  assert.equal(r.refusal?.available, 2100);
});

test('a hood and its duct stack on the same wall without fighting (REQ-057)', () => {
  const p = createProject({ name: 'hood', width: 3000, length: 3000 });
  const hood = newUnitOr(p, 'hood', 0, 'شفاط');
  assert.ok(hood.unit, 'the hood was refused on an empty wall');
  const withHood = addUnit(hood.unit!)(p);
  const duct = newUnitOr(withHood, 'duct', 0, 'دكت');
  assert.ok(duct.unit, 'the duct above the hood was refused');
  const both = addUnit(duct.unit!)(withHood);
  if (duct.unit!.shape === 'straight' && hood.unit!.shape === 'straight') {
    assert.equal(duct.unit.along, hood.unit.along, 'the duct should sit above the hood, not beside it');
    assert.equal(hood.unit.elevation, 1510);
    assert.equal(hood.unit.height, 600);
    assert.equal(duct.unit.elevation, 2110, 'the duct sits on the hood: 1510 + 600');
  }
  assert.deepEqual(checkProject(both).filter((i) => i.code === 'UNIT_OVERLAP'), []);
});

test('a raised appliance is placed against its own heights, not the whole layer (REQ-057)', () => {
  // A base run fills the floor layer. A hood at 1510 clears it; a hood at 0 would not.
  let p = createProject({ name: 'raised', width: 3000, length: 3000 });
  p = fillWall(0, 'floor', LABELS_AR)(p);
  const hood = newUnitOr(p, 'hood', 0, 'شفاط');
  assert.ok(hood.unit, 'a hood at 1510 was refused over a base run');
  assert.equal(hood.unit!.elevation, 1510);
});
