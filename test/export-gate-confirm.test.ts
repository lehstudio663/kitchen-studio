import assert from 'node:assert/strict';
import test from 'node:test';
import { createProject, recordOverrides } from '../src/model/project';
import { exportGate } from '../src/export/sheet';
import type { Project, StraightUnit } from '../src/core/types';

/**
 * The answer to «تصدّر على أي حال؟» has to reach the gate that decides.
 *
 * Measured on the owner's own kitchen: pressing export raised the confirm («قايمة الفحص فيها ١ قاعدة فاشلة: ٦… تصدّر على
 * أي حال؟»), the answer was accepted, and the export still failed with «التصدير متوقف: ١ قاعدة مانعة بدون تجاوز صريح» and
 * produced no file. The same kitchen exported normally when the check list was opened first, because closing the sheet
 * re-rendered and the next export read the saved override — the answer was being saved into the project, and the gate was
 * being asked about the project as it was BEFORE the save.
 *
 * These are the two halves of that: the rule blocks when nobody confirmed, and the same rule stops blocking the moment
 * the caller passes the answer it was given. `exportGate` is the one question `sheetPdf` asks; the older
 * `export-gate.test.ts` walks the door by fixing the rule, this one walks it by answering it.
 */
const base = (id: string, name: string, along: number, width: number, extra: Partial<StraightUnit> = {}): StraightUnit => ({
  shape: 'straight', id, name, category: 'base', wall: 1, along, width, depth: 600, height: 850, elevation: 0, ...extra,
});

/** A cooker butted against a cabinet with no 20 mm filler: rule 6 fails, and nothing else about the kitchen is wrong. */
const kitchenWithRuleSix = (): Project => ({
  ...createProject({ name: 'gate', width: 3600, length: 2400 }),
  units: [
    base('cooker', 'بوتوجاز', 900, 600, { category: 'appliance', applianceKind: 'cooker' }),
    base('next', 'قاعدة', 1500, 600),
  ],
});

test('the rule blocks the sheet when nobody has confirmed anything', () => {
  const blocked = exportGate(kitchenWithRuleSix());
  assert.ok(blocked.some((r) => r.rule === 6), `rule 6 is the gate: ${blocked.map((r) => r.rule).join(', ')}`);
});

test('the answer given at the confirm reaches the gate', () => {
  const blocked = exportGate(kitchenWithRuleSix(), [6]);
  assert.equal(blocked.some((r) => r.rule === 6), false, `the confirmed rule must not block: ${blocked.map((r) => r.rule).join(', ')}`);
});

test('a decision already saved in the project still clears the gate, without being passed again', () => {
  const saved = recordOverrides(kitchenWithRuleSix(), [6]);
  const blocked = exportGate(saved);
  assert.equal(blocked.some((r) => r.rule === 6), false, 'a file that carries its overrides keeps exporting');
});
