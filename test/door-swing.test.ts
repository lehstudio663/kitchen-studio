import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkProject } from '../src/core/checks';
import type { Opening, Project } from '../src/core/types';
import { createProject } from '../src/model/project';
import { fillWall, freeIntervals, LABELS_AR } from '../src/model/templates';

/**
 * Claim (b) (20 Dec): the fill used a fixed 400 mm bite for a door on a neighbouring wall. Two faults follow
 * from that and both are tested here: a door hard against the corner sweeps further than 400 mm, so a filled
 * run could stand in the leaf's way; and a door 800 mm along its wall sweeps nowhere near the corner, so the
 * fixed bite wasted 400 mm that was free.
 */
const room = (): Project => createProject({ name: 'swing', width: 3000, length: 2400 });

const doorOn = (wall: number, along: number, swing: 'in' | 'out' = 'in'): Opening => ({
  id: 'd1', kind: 'door', wall, along, width: 900, sill: 0, head: 2100, hinge: 'start', swing,
});

const doorIssues = (p: Project) =>
  checkProject(p).filter((i) => i.code === 'DOOR_SWING' || i.code === 'DOOR_BLOCKED');

test('a door hard against the corner blocks the strip as far as its leaf really sweeps', () => {
  const p: Project = { ...room(), openings: [doorOn(1, 0)] };
  const filled = fillWall(0, 'floor', LABELS_AR)(p);
  assert.deepEqual(doorIssues(filled), [], 'the filled run must not stand in the leaf sweep');
  const free = freeIntervals(p, 0, 'floor');
  const last = free[free.length - 1]!;
  assert.ok(last[1] <= 3000 - 900 + 1, `the run must stop 900 mm short of the corner, got ${JSON.stringify(free)}`);
});

test('a door away from the corner no longer wastes 400 mm of a free corner', () => {
  const p: Project = { ...room(), openings: [doorOn(1, 800)] };
  const free = freeIntervals(p, 0, 'floor');
  assert.ok(free.some(([a, b]) => b - a >= 600 && a < 800), `the corner is free, got ${JSON.stringify(free)}`);
  const filled = fillWall(0, 'floor', LABELS_AR)(p);
  assert.deepEqual(doorIssues(filled), [], 'the filled run must clear the sweep in the middle of the wall');
  // The proof that no space is wasted: a unit now stands inside 400 mm of the corner, which the fixed bite
  // made impossible. Its body must still be clear of the leaf, which is the check above.
  const nearCorner = filled.units.filter((u) => u.shape === 'straight' && u.wall === 0 && u.along + u.width > 2600);
  assert.ok(nearCorner.length > 0, 'a unit should use the corner now that the door is far from it');
});

test('a door that swings outward still blocks its doorway on the neighbouring wall', () => {
  const p: Project = { ...room(), openings: [doorOn(1, 0, 'out')] };
  const filled = fillWall(0, 'floor', LABELS_AR)(p);
  assert.deepEqual(doorIssues(filled), [], 'no unit may stand across the doorway');
});
