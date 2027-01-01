import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { exportBlocks, unexplainedBlocks } from '../src/core/preflight';
import { migrateProject } from '../src/model/project';
import type { Project } from '../src/core/types';

/**
 * «حارس بيقول بمنع وهو مش بيمنع» — the sheet printed «يمنع التصدير 2» at the head of a 65-page set and carried
 * «⚠ تجاوز» on every page of it, with nothing in the project recording that anyone had chosen that. A blocking rule
 * now stops the export unless the caller names it as overridden, or the project records the decision.
 */
const fixture = (): Project => migrateProject(JSON.parse(readFileSync(join(process.cwd(), 'test', 'fixtures', 'user-kitchen-4100x3600.kcad.json'), 'utf8'))) as Project;

test('a blocking rule with no override is not something the sheet can print past', () => {
  const p = fixture();
  const blocking = exportBlocks(p);
  assert.ok(blocking.length > 0, 'the fixture has a blocking rule');
  const open = unexplainedBlocks(p);
  assert.equal(open.length, blocking.length, 'every blocking rule is unexplained');
  assert.deepEqual(open.map((r) => r.rule).sort((a, b) => a - b), blocking.map((r) => r.rule).sort((a, b) => a - b));
});

test('naming them is what lets the export through, and the decision can be saved', () => {
  const p = fixture();
  const rules = exportBlocks(p).map((r) => r.rule);
  assert.equal(unexplainedBlocks(p, rules).length, 0, 'the caller decided, by name');
  const saved: Project = { ...p, settings: { ...(p.settings ?? { windowClearance: 0, minUnitWidth: 200 }), overrides: rules.map((rule) => ({ rule, at: '2027-01-01T00:00:00Z' })) } };
  assert.equal(unexplainedBlocks(saved).length, 0, 'and the project can record the decision');
  // One rule named is not all of them: the rest still stop the export.
  assert.ok(unexplainedBlocks(p, rules.slice(1)).length >= 1);
});
