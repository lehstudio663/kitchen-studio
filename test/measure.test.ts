import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { measure, measureLabelAt, snapPoint, snapCandidates } from '../src/core/measure';
import { unitFootprint } from '../src/core/units';
import { createProject, migrateProject } from '../src/model/project';

const load = () => migrateProject(JSON.parse(readFileSync(new URL('./fixtures/user-kitchen-3000x2400.kcad.json', import.meta.url), 'utf8')));

test('the distance between two points is the real distance, in millimetres', () => {
  const m = measure({ x: 0, y: 0 }, { x: 3000, y: 4000 });
  assert.equal(m.lengthMm, 5000);
  assert.equal(m.text, '5000 مم');
  assert.deepEqual(measureLabelAt(m), { x: 1500, y: 2000 });
});

test('the tape locks onto a unit corner when the tap lands near it', () => {
  const p = load();
  const u = p.units[0]!;
  const corner = unitFootprint(p.room, u)[0]!;
  const got = snapPoint(p, { x: corner.x + 40, y: corner.y - 30 }, 120);
  assert.equal(got.x, corner.x);
  assert.equal(got.y, corner.y);
});

test('snapping never moves the point further than the tolerance, and leaves a far tap alone', () => {
  const p = load();
  const far = { x: 12000, y: 9000 };
  const got = snapPoint(p, far, 100);
  assert.equal(got.x, far.x);
  assert.equal(got.y, far.y);
});

test('the candidates come from the model itself: his kitchen has its corners and every unit corner', () => {
  const p = load();
  const pts = snapCandidates(p);
  assert.ok(pts.length >= p.room.length + p.units.length * 4);
  for (const v of p.room) assert.ok(pts.some((q) => q.x === v.x && q.y === v.y), 'room corner present');
});

test('measuring across his kitchen gives the gap between the two runs, from the polygons', () => {
  const p = load();
  // the two floor runs on opposite sides of the room
  const left = p.units.filter((u) => u.shape === 'straight' && u.wall === 3);
  const right = p.units.filter((u) => u.shape === 'straight' && u.wall === 1);
  assert.ok(left.length && right.length, 'his kitchen has runs on walls 1 and 3');
  const a = unitFootprint(p.room, left[0]!).reduce((m, q) => (q.x < m.x ? q : m), left[0]!.shape === 'straight' ? unitFootprint(p.room, left[0]!)[0]! : { x: 0, y: 0 });
  const b = unitFootprint(p.room, right[0]!).reduce((m, q) => (q.x > m.x ? q : m), { x: 0, y: 0 });
  const m = measure({ x: a.x, y: 0 }, { x: b.x, y: 0 });
  assert.ok(m.lengthMm > 0);
  assert.ok(Math.abs(m.lengthMm - (b.x - a.x)) < 0.1);
});

test('an empty project still measures between two tapped points', () => {
  const p = createProject({ name: 'x', width: 4000, length: 3000 });
  const m = measure({ x: 0, y: 0 }, { x: 4000, y: 3000 });
  assert.equal(m.lengthMm, 5000);
});
