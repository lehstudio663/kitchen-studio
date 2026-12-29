import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkProject } from '../src/core/checks';
import { wallFrames } from '../src/core/room';
import { unitSpans } from '../src/core/units';
import { addUnit } from '../src/model/commands';
import { createProject } from '../src/model/project';
import { applyTemplate, fillWall, freeIntervals, LABELS_AR, LABELS_EN, templateWalls } from '../src/model/templates';
import { newUnit } from '../src/ui/logic';
import type { StraightUnit } from '../src/core/types';

const room = (w = 4100, d = 3600) => createProject({ name: 't', width: w, length: d });

test('fillWall fills a bare wall exactly, with a filler for the remainder and no overrun', () => {
  const p = fillWall(0, 'floor', LABELS_AR)(room());
  const used = p.units.flatMap((u) => unitSpans(p.room, u)).reduce((a, s) => a + (s.to - s.from), 0);
  assert.equal(Math.round(used), 4100);
  // 4100 = 6 x 600 + 500: the 500 is a real unit, so nothing is left to be a filler.
  assert.ok(!p.units.some((u) => u.name === LABELS_AR.filler));
  assert.ok(p.units.some((u) => u.shape === 'straight' && u.width === 500));
  assert.deepEqual(checkProject(p).filter((i) => i.severity === 'error'), []);
});

test('fillWall leaves existing units and doorways alone', () => {
  let p = room();
  p = addUnit({ ...newUnit(p, 'base', 0, 'x'), id: 'x', along: 0 } as StraightUnit)(p);
  p = { ...p, openings: [{ id: 'd', kind: 'door', wall: 0, along: 2000, width: 900, sill: 0, head: 2100, hinge: 'start', swing: 'in' }] };
  const gaps = freeIntervals(p, 0, 'floor');
  assert.deepEqual(gaps.map(([a, b]) => [Math.round(a), Math.round(b)]), [[600, 2000], [2900, 4100]]);
  const filled = fillWall(0, 'floor', LABELS_EN)(p);
  assert.deepEqual(checkProject(filled).filter((i) => i.code === 'DOOR_BLOCKED' || i.code === 'RUN_OVERRUN'), []);
});

test('fillWall on the wall layer is independent of the floor layer', () => {
  const p = fillWall(0, 'wall', LABELS_EN)(fillWall(0, 'floor', LABELS_EN)(room()));
  const base = p.units.filter((u) => u.elevation < 1000);
  const upper = p.units.filter((u) => u.elevation >= 1000);
  assert.ok(base.length > 0 && upper.length > 0);
  assert.deepEqual(checkProject(p).filter((i) => i.code === 'UNIT_OVERLAP'), []);
});

test('every template builds a clean kitchen on his 4100x3600 room', () => {
  for (const kind of ['straight', 'l', 'u', 'galley'] as const) {
    const p = applyTemplate(kind, room(), LABELS_AR);
    const errs = checkProject(p).filter((i) => i.severity === 'error');
    assert.deepEqual(errs.map((e) => e.code), [], `${kind}: ${JSON.stringify(errs)}`);
    const wallsUsed = new Set(p.units.flatMap((u) => unitSpans(p.room, u).map((s) => s.wall)));
    for (const w of templateWalls(kind).walls) assert.ok(wallsUsed.has(w), `${kind} uses wall ${w}`);
    assert.ok(p.units.length >= 6, kind);
    // the room is untouched: a template is units on the room he already set
    assert.deepEqual(wallFrames(p.room).map((f) => Math.round(f.length)), [4100, 3600, 4100, 3600]);
  }
});

test('templates also fit a different room, because they read the room instead of assuming one', () => {
  for (const [w, d] of [[2600, 2400], [5200, 4000]]) {
    for (const kind of ['l', 'u', 'galley'] as const) {
      const p = applyTemplate(kind, room(w!, d!), LABELS_EN);
      const errs = checkProject(p).filter((i) => i.severity === 'error');
      assert.deepEqual(errs.map((e) => e.code), [], `${kind} ${w}x${d}: ${JSON.stringify(errs)}`);
    }
  }
});

test('a leftover narrower than the minimum unit width becomes a filler with its own width', () => {
  const base = createProject({ name: 'x', width: 3000, length: 3000 });
  // a doorway that leaves a 60 mm sliver at the end of the wall
  const p = { ...base, openings: [{ id: 'd', kind: 'door' as const, wall: 0, along: 0, width: 2940, sill: 0, head: 2100 }] };
  const filled = fillWall(0, 'floor', LABELS_AR)(p);
  const wall0 = filled.units.filter((u): u is StraightUnit => u.shape === 'straight' && u.wall === 0);
  const filler = wall0.find((u) => u.name === LABELS_AR.filler)!;
  assert.equal(filler.width, 60, 'the 60 mm leftover is a filler, not a sliver unit');
  const used = wall0.reduce((s, u) => s + u.width, 0);
  assert.equal(used, 60);
  assert.deepEqual(checkProject(filled).filter((i) => i.severity === 'error'), []);
});

test('fill upper keeps wall units off a window and splits the wall into two runs', () => {
  let p = createProject({ name: 'x', width: 3000, length: 2400 });
  // window 1300 wide on wall 0, sill 1050, head 1600: it crosses the wall-unit layer (1530..2330). At the old head of 1500
  // the window cleared the uppers — a real improvement of the 600 gap, and the reason this fixture moved up with it.
  p = { ...p, openings: [{ id: 'w', kind: 'window', wall: 0, along: 850, width: 1300, sill: 1050, head: 1600 }] };
  const filled = fillWall(0, 'wall', LABELS_AR)(p);
  const gaps = freeIntervals(filled, 0, 'wall');
  const units = filled.units.filter((u): u is StraightUnit => u.shape === 'straight' && u.wall === 0 && u.elevation >= 1000);
  assert.ok(units.length >= 2, 'two runs, one each side of the window');
  for (const u of units) {
    const end = u.along + u.width;
    assert.ok(end <= 850 || u.along >= 2150, `unit ${u.id} must not cross the window span`);
  }
  assert.deepEqual(checkProject(filled).filter((i) => i.severity === 'error'), [], 'no errors after fill upper');
  assert.ok(gaps !== undefined);
});

test('window side clearance widens the blocked span on both sides', () => {
  const base = createProject({ name: 'x', width: 3000, length: 2400 });
  const withWindow = { ...base, openings: [{ id: 'w', kind: 'window' as const, wall: 0, along: 850, width: 1300, sill: 1050, head: 1600 }] };
  const tight = freeIntervals(withWindow, 0, 'wall');
  const loose = freeIntervals({ ...withWindow, settings: { windowClearance: 100, minUnitWidth: 100 } }, 0, 'wall');
  const width = (g: Array<[number, number]>): number => g.reduce((s, [a, b]) => s + (b - a), 0);
  assert.equal(Math.round(width(tight) - width(loose)), 200, '100 mm each side');
});

test('a high sill leaves the base run alone, a low one blocks it', () => {
  const base = createProject({ name: 'x', width: 3000, length: 2400 });
  const high = { ...base, openings: [{ id: 'w', kind: 'window' as const, wall: 0, along: 850, width: 1300, sill: 1500, head: 2000 }] };
  const low = { ...base, openings: [{ id: 'w', kind: 'window' as const, wall: 0, along: 850, width: 1300, sill: 400, head: 900 }] };
  assert.deepEqual(freeIntervals(high, 0, 'floor'), [[0, 3000]]);
  assert.deepEqual(freeIntervals(low, 0, 'floor'), [[0, 850], [2150, 3000]]);
});

test('a 150 mm leftover becomes a filler with the default 200 mm minimum unit width', () => {
  const base = createProject({ name: 'x', width: 3000, length: 3000 });
  const p = { ...base, openings: [{ id: 'd', kind: 'door' as const, wall: 0, along: 0, width: 2850, sill: 0, head: 2100 }] };
  const filled = fillWall(0, 'floor', LABELS_AR)(p);
  const wall0 = filled.units.filter((u): u is StraightUnit => u.shape === 'straight' && u.wall === 0);
  const filler = wall0.find((u) => u.name === LABELS_AR.filler);
  assert.ok(filler, 'the 150 mm leftover is a filler, not a 150 mm unit');
  assert.equal(Math.round(filler!.width), 150);
});
