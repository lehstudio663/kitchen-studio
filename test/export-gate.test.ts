import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { exportBlocks } from '../src/core/preflight';
import { migrateProject } from '../src/model/project';

/**
 * The export asks «تصدّر على أي حال؟» when a rule fails, and exports straight through when none does. Every test of
 * that up to now walked through the exception: a failing fixture, a dialog accepted by the harness, and a sheet on the
 * other side. That proves the door can be walked around, not that it works. This one walks the main door: a rule
 * fails, he fixes the thing it names, the rule passes, and the list of blockers is empty.
 */
const fixture = JSON.parse(readFileSync(new URL('./fixtures/user-kitchen-4100x3600.kcad.json', import.meta.url), 'utf8'));

test('the fixture is blocked by exactly the spacer rule, and it names itself', () => {
  const blocks = exportBlocks(migrateProject(fixture));
  const rules = blocks.map((b) => b.rule);
  assert.deepEqual(rules, [6], `the blockers are ${rules.join(', ')}`);
  assert.ok(blocks[0]!.titleAr.includes('فاصل'), 'and the row says which rule it is');
  assert.ok(blocks[0]!.unitIds.length > 0, 'and which unit to go and fix');
});

test('fixing the thing the rule names clears the blocker', () => {
  const p = migrateProject(fixture);
  const blocked = exportBlocks(p)[0]!;
  // Rule 6 asks for a 20 mm spacer beside an appliance that stands between two cabinets. The fix a person makes in
  // the app is to move that appliance to the end of the run, where it needs no spacer - and the door opens by itself.
  const id = blocked.unitIds[0]!;
  const unit = p.units.find((u) => u.id === id);
  assert.ok(unit && unit.shape === 'straight', 'the blocked unit is a straight one');
  unit!.along = 0;
  const after = exportBlocks(p);
  assert.equal(after.some((b) => b.rule === 6), false, 'rule 6 passes once the appliance has room');
  assert.deepEqual(after.map((b) => b.rule), [], 'and the export no longer has anything to ask about');
});

test('the export button reads that list, so the dialog is the same rule set the test walks', () => {
  const app = readFileSync(new URL('../src/ui/App.tsx', import.meta.url), 'utf8');
  assert.ok(app.includes('const failed = exportBlocks(p);'), 'the export asks the gate, not its own filter');
  assert.ok(app.includes('تصدّر على أي حال'), 'and the question is still his to answer');
});
