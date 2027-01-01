import assert from 'node:assert/strict';
import test from 'node:test';
import { createProject } from '../src/model/project';
import { preflight } from '../src/core/preflight';
import type { CornerUnit, Project, StraightUnit } from '../src/core/types';

/**
 * A corner on ANOTHER wall is not standing beside this unit.
 *
 * The test read `sp.wall === u.wall && …to… || …from…`, and without brackets the second half belonged to no wall: a
 * corner whose leg on a different wall started at the same figure counted as a neighbour here, and the rule demanded a
 * 20 mm filler beside a cabinet that is not there — which blocks the export of a kitchen that is fine.
 */
const base = (id: string, name: string, wall: number, along: number, width: number, extra: Partial<StraightUnit> = {}): StraightUnit => ({
  shape: 'straight', id, name, category: 'base', wall, along, width, depth: 600, height: 850, elevation: 0, ...extra,
});
const corner = (id: string, vertex: number, legA: number, legB: number): CornerUnit => ({
  shape: 'corner', id, name: 'ركنة', category: 'base', vertex, legA, legB, depthA: 600, depthB: 600, height: 850, elevation: 0,
});

test('6: a corner leg on another wall does not ask for a filler', () => {
  // The cooker ends at 1500 on wall 1. A corner at vertex 2 puts its second leg on wall 1 ending at the wall's end,
  // and its first leg starts at 1500 — on wall 2. Without the brackets that start is read on wall 1.
  // A corner at vertex 0 puts a leg on wall 3 from 1500 to 2400 — the same figure the cooker's right side sits at, on
  // a different wall. That is exactly the pair the un-bracketed test joined together.
  const p: Project = {
    ...createProject({ name: 't', width: 3600, length: 2400 }),
    units: [base('cooker', 'بوتوجاز', 1, 900, 600, { category: 'appliance', applianceKind: 'cooker' }), corner('k', 0, 600, 900)],
  };
  const r = preflight(p).find((x) => x.rule === 6)!;
  assert.equal(r.status, 'pass', `a corner on another wall is not a neighbour: «${r.messageAr}»`);
});

test('6: an appliance butted against a real neighbour asks for the filler, in words he can act on', () => {
  const p: Project = {
    ...createProject({ name: 't', width: 3600, length: 2400 }),
    units: [base('cooker', 'بوتوجاز', 1, 900, 600, { category: 'appliance', applianceKind: 'cooker' }), base('next', 'قاعدة', 1, 1500, 600)],
  };
  const r = preflight(p).find((x) => x.rule === 6)!;
  assert.equal(r.status, 'fail');
  assert.match(r.messageAr, /ضيف فاصل ٢٠ مم على جنب/, `the message says what to do: «${r.messageAr}»`);
});
