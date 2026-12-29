import assert from 'node:assert/strict';
import { test } from 'node:test';
import { preflight, WALKWAY_MM } from '../src/core/preflight';
import { createProject } from '../src/model/project';
import type { Project, StraightUnit } from '../src/core/types';

/**
 * «مسافة الحركة بين الرصتين ≥ ١٠٠٠ مم» — the clear space between two facing runs, which is the wall-to-wall distance less
 * the deepest cabinet on each run. Under it two people cannot pass and a drawer cannot open against the run behind it.
 */

const base = (id: string, wall: number, along: number, width: number, depth = 600): StraightUnit => ({
  shape: 'straight', id, name: id, category: 'base', wall, along, width, depth, height: 850, elevation: 0,
});

/** A room `across` deep between walls 1 and 3, with a run on the north wall and a run on the south wall facing it. */
const facing = (across: number): Project => ({
  ...createProject({ name: 't', width: 3600, length: across }),
  units: [base('a', 0, 0, 900), base('b', 2, 0, 900)],
});

const rule11 = (p: Project) => preflight(p).find((r) => r.rule === 11)!;

test('two runs 1200 apart pass, 600 apart warn with the number', () => {
  assert.equal(WALKWAY_MM, 1000);
  // 2400 between the walls, less a 600 cabinet on each side = 1200 clear.
  assert.equal(rule11(facing(2400)).status, 'pass');
  // 1800 between the walls, less 600 + 600 = 600 clear.
  const tight = rule11(facing(1800));
  assert.equal(tight.status, 'warn');
  assert.match(tight.messageAr, /600 مم/);
  assert.deepEqual(tight.walls, [1, 3], 'both walls are named');
});

test('a deeper run narrows the walkway, and one run alone is not a walkway', () => {
  const deep = facing(2400);
  deep.units[0] = base('a', 0, 0, 900, 700);
  deep.units[1] = base('b', 2, 0, 900, 700);
  // 2400 - 700 - 700 = 1000, exactly his minimum.
  assert.equal(rule11(deep).status, 'pass');
  const one = { ...createProject({ name: 't', width: 3600, length: 1800 }), units: [base('a', 0, 0, 900)] };
  assert.equal(rule11(one).status, 'pass', 'a single run has nothing to walk between');
});

test('a room that is not four walls says so instead of guessing', () => {
  const l = createProject({ name: 't', width: 4000, length: 3000 });
  const shaped: Project = { ...l, room: [{ x: 0, y: 0 }, { x: 4000, y: 0 }, { x: 4000, y: 1800 }, { x: 2000, y: 1800 }, { x: 2000, y: 3000 }, { x: 0, y: 3000 }] };
  assert.equal(rule11(shaped).status, 'nodata');
});
