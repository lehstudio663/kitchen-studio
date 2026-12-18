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
  assert.ok(p.units.some((u) => u.name === LABELS_AR.filler));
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
