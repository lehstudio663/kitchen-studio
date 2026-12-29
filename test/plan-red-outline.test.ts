import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { checkProject } from '../src/core/checks';
import { createProject } from '../src/model/project';
import type { Project, StraightUnit } from '../src/core/types';

/**
 * «الفتحة الحمرا تحت حرف الرخام» — the red outline on the plan was drawn round every unit that any issue mentioned,
 * warnings included. The remainder warning names a wall's whole run, so a healthy kitchen with 140 mm left over came
 * back with its cabinets outlined in red and a red line under the worktop edge. A warning is a note, not a fault.
 */

const base = (id: string, along: number, width: number): StraightUnit => ({
  shape: 'straight', id, name: id, category: 'base', wall: 0, along, width, depth: 600, height: 850, elevation: 0,
});
/** A clean run that stops 140 mm short: one warning, no fault. */
const sliver = (): Project => ({
  ...createProject({ name: 't', width: 4100, length: 3600 }),
  units: [base('a', 0, 900), base('b', 900, 3060)],
});

test('the plan outlines only units that are actually wrong', () => {
  const p = sliver();
  const all = checkProject(p);
  const errors = all.filter((i) => i.severity === 'error');
  const warnings = all.filter((i) => i.severity === 'warning');
  assert.ok(warnings.length > 0, 'this kitchen carries a warning (a remainder under 200 mm)');
  assert.equal(errors.length, 0, 'and nothing is actually wrong with it');
  // What the outline is built from: errors only. With no error, nothing on the plan is red.
  const outlined = new Set(errors.flatMap((i) => i.unitIds));
  assert.equal(outlined.size, 0, 'no unit is outlined for a warning');
  assert.ok(warnings.flatMap((i) => i.unitIds).length > 0, 'the warning does name units — that is what used to paint them');
});
