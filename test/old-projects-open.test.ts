// A kitchen saved before frameJoint, glassClearanceMm and overrides existed still has to open, and the defaults have to
// be there when it does. The fixtures below were written by the editor as it was, so they are the real test: if a
// missing field comes back undefined instead of its default, the cut list changes for a project the owner already
// saved, which is the kind of change nobody notices until the workshop cuts the aluminium.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { migrateProject, settingsOf } from '../src/model/project';

const FIXTURES = [
  'user-kitchen-2400x2100.kcad.json',
  'user-kitchen-3000x2400.kcad.json',
  'user-kitchen-4100x3600.kcad.json',
  'kitchen-fixture-L3500x2800.kcad.json',
];

for (const name of FIXTURES) {
  test(`${name} opens with its defaults filled in`, () => {
    const raw = JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8'));
    const p = migrateProject(raw);
    const s = settingsOf(p);
    console.log(`${name}: ${p.units.length} units, frameJoint ${s.frameJoint}, glassClearancePerEdgeMm ${s.glassClearancePerEdgeMm} glazingBead ${s.glazingBead}, windowClearance ${s.windowClearance}`);
    assert.ok(p.units.length > 0, 'the project has no units after loading');
    assert.equal(s.frameJoint, 'mitre45', 'frameJoint fell back to nothing instead of the mitre default');
    assert.equal(s.glassClearancePerEdgeMm, 2, 'glassClearancePerEdgeMm fell back to nothing instead of 2 mm');
    assert.equal(s.glazingBead, 'integrated', 'glazingBead fell back to nothing instead of integrated');
    assert.equal(typeof s.windowClearance, 'number', 'windowClearance is not a number after loading');
  });
}
