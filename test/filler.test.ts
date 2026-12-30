import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { checkProject } from '../src/core/checks';
import { addRunFiller } from '../src/model/commands';
import type { Project } from '../src/core/types';

const project = (): Project => {
  const raw = JSON.parse(readFileSync('test/fixtures/user-kitchen-4100x3600.kcad.json', 'utf8'));
  return raw.project ?? raw;
};

test('a run remainder becomes a filler, and the check goes green', () => {
  const p = project();
  const before = checkProject(p).filter((i) => i.code === 'RUN_REMAINDER');
  assert.ok(before.length > 0, 'the fixture must start with a remainder, or this proves nothing');
  const issue = before[0]!;
  const d = issue.data as { wall: number; layer: 'floor' | 'wall'; free: number };
  const next = addRunFiller(d.wall, d.layer, 'filler-test')(p);
  const after = checkProject(next).filter((i) => i.code === 'RUN_REMAINDER');
  assert.equal(after.length, before.length - 1, 'the remainder on that wall is gone');
  const added = next.units.filter((u) => u.id === 'filler-test');
  assert.equal(added.length, 1, 'one filler was added');
  assert.equal((added[0] as { panel?: boolean }).panel, true, 'it is a filler panel, not a cabinet');
  assert.equal(Math.round((added[0] as { width: number }).width), Math.round(d.free), 'its width is the millimetres left over');
  // It changes no other unit: a filler is a piece of its own.
  assert.equal(next.units.length, p.units.length + 1);
  for (const u of p.units) {
    const same = next.units.find((v) => v.id === u.id)!;
    assert.deepEqual(same, u, `${u.id} must not move`);
  }
});

test('a run with no remainder gets no filler', () => {
  const p = project();
  const clean = addRunFiller(0, 'floor', 'filler-none')({ ...p, units: [] });
  assert.equal(clean.units.length, 0, 'nothing to fill, nothing added');
});
