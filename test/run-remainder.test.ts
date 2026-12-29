import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkProject, MIN_REMAINDER_MM, runReports } from '../src/core/checks';
import { formatIssue } from '../src/i18n/messages';
import { createProject } from '../src/model/project';
import type { Project, StraightUnit } from '../src/core/types';

/**
 * «بقية الرصّة أقل من ٢٠٠ مم»: a run that stops a hand's width short of the corner leaves a sliver no cabinet fits,
 * and the kitchen comes back with a gap at the end. It is a warning carrying the number, not a silent drawing.
 */

const base = (id: string, along: number, width: number): StraightUnit => ({
  shape: 'straight', id, name: id, category: 'base', wall: 0, along, width, depth: 600, height: 850, elevation: 0,
});

const withUnits = (units: StraightUnit[]): Project => ({
  ...createProject({ name: 't', width: 4100, length: 3600 }),
  units,
});

const remainders = (p: Project) => checkProject(p).filter((i) => i.code === 'RUN_REMAINDER');

test('a sliver under 200 mm is said out loud, with the number', () => {
  // 3900 of a 4100 wall: 200 mm left, which is the smallest cabinet, so it is not a sliver.
  const exact = withUnits([base('a', 0, 900), base('b', 900, 3000)]);
  assert.equal(runReports(exact).find((r) => r.wall === 0 && r.layer === 'floor')!.free, 200);
  assert.equal(remainders(exact).length, 0, '200 mm can still take a cabinet');

  // 3960: 140 mm left over, and nothing on the market is 140 mm.
  const sliver = withUnits([base('a', 0, 900), base('b', 900, 3060)]);
  const free = runReports(sliver).find((r) => r.wall === 0 && r.layer === 'floor')!.free;
  assert.equal(free, 140);
  const issue = remainders(sliver);
  assert.equal(issue.length, 1);
  assert.equal(issue[0]!.severity, 'warning');
  assert.equal(issue[0]!.wall, 0);
  assert.match(formatIssue(issue[0]!, 'en'), /140 mm left over, under 200 mm/);
  assert.match(formatIssue(issue[0]!, 'ar'), /140.*200/);
});

test('a full wall says nothing, and neither does an empty one', () => {
  assert.equal(remainders(withUnits([base('a', 0, 900), base('b', 900, 3200)])).length, 0, 'exactly full');
  assert.equal(remainders(withUnits([])).length, 0, 'no units, no run');
});

test('the limit is the one he asked for', () => {
  assert.equal(MIN_REMAINDER_MM, 200);
});
