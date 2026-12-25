import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { buildScene } from '../src/render3d/scene';
import { migrateProject } from '../src/model/project';

/**
 * Open doors, pulled-out drawers and the shelves behind them are the same scene, built differently — not a second
 * model of the kitchen. These pin the two things that make that true: the closed scene is untouched by the option,
 * and opening a front moves that front and nothing else.
 */
const fixture = JSON.parse(readFileSync(new URL('./fixtures/user-kitchen-4100x3600.kcad.json', import.meta.url), 'utf8'));
const project = migrateProject(fixture);
const fronts = (s: ReturnType<typeof buildScene>) => s.polygons.filter((q) => q.cue === 'front');

test('the closed scene is exactly what it was before the option existed', () => {
  const plain = buildScene(project);
  const closed = buildScene(project, { swing: { mode: 'closed' }, internals: false });
  assert.equal(closed.polygons.length, plain.polygons.length);
  assert.deepEqual(fronts(closed)[0]!.points, fronts(plain)[0]!.points);
});

test('opening every front moves the fronts and leaves the carcasses where they are', () => {
  const closed = buildScene(project);
  const open = buildScene(project, { swing: { mode: 'all' }, internals: true });
  const a = fronts(closed);
  const b = fronts(open);
  assert.ok(a.length > 0, 'the fixture has fronts');
  assert.equal(b.length, a.length, 'no front is invented or lost');
  const moved = a.filter((q, i) => JSON.stringify(q.points) !== JSON.stringify(b[i]!.points)).length;
  assert.ok(moved > a.length / 2, `most fronts move: ${moved} of ${a.length}`);
  // A carcass is a box or a footprint, never a front, and it must not have been moved by the swing.
  assert.deepEqual(
    closed.boxes.map((q) => q.min),
    open.boxes.map((q) => q.min),
  );
});

test('the inside of a carcass only exists when the view can show it', () => {
  const shut = buildScene(project);
  const open = buildScene(project, { internals: true });
  const shelves = (s: ReturnType<typeof buildScene>) => s.polygons.filter((q) => q.cue === 'shelf').length;
  assert.ok(shelves(open) > shelves(shut), 'opening the doors adds the shelves behind them');
});

test('one picked unit opens alone', () => {
  const unit = project.units.find((u) => u.shape === 'straight' && u.category === 'base');
  assert.ok(unit);
  const closed = buildScene(project);
  const one = buildScene(project, { swing: { mode: 'one', unitId: unit.id } });
  const changed = fronts(closed).filter((q, i) => JSON.stringify(q.points) !== JSON.stringify(fronts(one)[i]!.points));
  assert.ok(changed.length > 0);
  for (const q of changed) assert.equal(q.unitId, unit.id, 'only that unit moved');
});

test('every drawer in a bank comes out a different distance, so each inside is visible', () => {
  // Pulled the same distance, the front above hides the inside of the drawer below: the bank reads as a stack of
  // planks with one drawer open. The owner's words, 25 Dec: «مسافات مختلفة … اللي جوّه مختفي، وده عيب عرض».
  const closed = buildScene(project, { swing: { mode: 'closed' } });
  const open = buildScene(project, { swing: { mode: 'all' }, internals: true });
  const byId = new Map(closed.polygons.filter((q) => q.cue === 'front').map((q) => [q.id, q]));
  const pulls = new Map<string, number[]>();
  for (const q of open.polygons) {
    if (q.cue !== 'front' || !q.unitId) continue;
    const before = byId.get(q.id);
    if (!before || before.points.length !== q.points.length) continue;
    const deltas = q.points.map((p, k) => ({ x: p.x - before.points[k]!.x, y: p.y - before.points[k]!.y }));
    // A drawer translates as one piece; a hinged leaf turns, so its corners move by different amounts.
    const same = deltas.every((d) => Math.hypot(d.x - deltas[0]!.x, d.y - deltas[0]!.y) < 0.5);
    if (!same) continue;
    const dist = Math.hypot(deltas[0]!.x, deltas[0]!.y);
    if (dist < 1) continue;
    pulls.set(q.unitId, [...(pulls.get(q.unitId) ?? []), dist]);
  }
  const banks = [...pulls.entries()].filter(([, v]) => v.length >= 2);
  assert.ok(banks.length > 0, 'the fixture has a bank of at least two drawers');
  for (const [id, list] of banks) {
    const uniq = new Set(list.map((n) => n.toFixed(1)));
    assert.equal(uniq.size, list.length, `unit ${id} pulls its drawers the same distance: ${list.map((n) => n.toFixed(0)).join(', ')}`);
  }
});
