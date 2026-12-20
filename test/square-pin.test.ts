import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { deserializeProject } from '../src/model/project';
import { sampleKitchen } from '../src/model/sample';
import { unitFootprint } from '../src/core/units';
import { runReports } from '../src/core/checks';
import { worktopSlabs } from '../src/core/worktop';
import type { Project } from '../src/core/types';

/**
 * The pin for the curve feature (owner, 20 Dec 17:56): the square case must not move. The baseline in
 * test/fixtures/square-baseline.json was recorded from the code as it stood before the feature — every unit
 * outline, every wall number and every marble slab on his own kitchen file and on the sample. Any change that
 * moves a square unit, a wall total or a slab by a tenth of a millimetre fails here.
 */
const baseline = JSON.parse(readFileSync('test/fixtures/square-baseline.json', 'utf8'));

const snap = (p: Project) => ({
  outlines: Object.fromEntries(p.units.map((u) => [u.id, unitFootprint(p.room, u).map((v) => `${v.x.toFixed(2)},${v.y.toFixed(2)}`).join(' ')])),
  report: runReports(p).map((r) => `${r.wall}:${r.layer}:${r.used}:${r.free}:${r.overrun}`).join('|'),
  slabs: worktopSlabs(p).map((s) => `${s.unitId}:${s.points.map((v) => `${v.x.toFixed(1)},${v.y.toFixed(1)}`).join(' ')}`).sort().join('|'),
});

test('his kitchen: every square unit keeps its exact outline, wall numbers and marble', () => {
  const p = deserializeProject(readFileSync('test/fixtures/user-kitchen-2400x2100.kcad.json', 'utf8'));
  assert.deepEqual(snap(p), baseline.his);
});

test('the sample kitchen keeps its exact outlines, wall numbers and marble', () => {
  assert.deepEqual(snap(sampleKitchen()), baseline.sample);
});
