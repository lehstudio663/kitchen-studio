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
