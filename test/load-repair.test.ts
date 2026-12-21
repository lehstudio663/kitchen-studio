import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { frontsProblem } from '../src/core/fronts';
import { DEFAULT_FINISHES, finishesOf, nextFinish } from '../src/core/finish';
import { updateUnit } from '../src/model/commands';
import { createProject, migrateProject, validateProject } from '../src/model/project';
import type { Project, StraightUnit } from '../src/core/types';

/** The kitchen he drew and exported at 1:43pm on 21 December, exactly as the app saved it. */
const hisFile = (): Record<string, unknown> =>
  JSON.parse(readFileSync(new URL('./fixtures/user-kitchen-4100x3600.kcad.json', import.meta.url), 'utf8'));

const withUnit = (u: Partial<StraightUnit>): Project => {
  const p = createProject({ name: 'x', width: 3000, length: 3000 });
  const unit: StraightUnit = { id: 'd', shape: 'straight', name: 'أدراج', category: 'base', wall: 0, along: 0, width: 600, depth: 600, height: 820, elevation: 80, ...u };
  return { ...p, units: [unit] };
};

test('the kitchen he drew opens: three drawer heights for two drawers no longer refuses the file', () => {
  const p = migrateProject(hisFile());
  const u = p.units.find((x) => x.id === 'u_ue9aauka') as StraightUnit;
  assert.equal(u.drawers, 2);
  assert.equal(u.drawerHeights, undefined, 'the stale third height is dropped, so the two drawers split the front evenly');
  assert.equal(frontsProblem(u), null);
  assert.equal(p.units.length, 48, 'every unit in the file is still there');
});

test('a drawer count and its heights are one edit, so the app cannot write a file it will not read', () => {
  const p = withUnit({ doors: 0, drawers: 3, drawerHeights: [300, 300, 200] });
  assert.equal(frontsProblem(p.units[0]!), null);
  const reduced = updateUnit('d', { drawers: 2 })(p);
  const u = reduced.units[0] as StraightUnit;
  assert.equal(u.drawerHeights, undefined);
  assert.equal(frontsProblem(u), null);
  assert.doesNotThrow(() => migrateProject(JSON.parse(JSON.stringify(reduced))), 'what the editor wrote, the loader reads');
});

test('reducing the doors drops stale leaf widths the same way', () => {
  const p = withUnit({ doors: 3, leafWidths: [196, 196, 196] });
  const two = updateUnit('d', { doors: 2 })(p);
  assert.equal((two.units[0] as StraightUnit).leafWidths, undefined);
  assert.equal(frontsProblem(two.units[0]!), null);
});

test('the validator is still strict when it is asked directly; it is the loader that recovers', () => {
  const raw = withUnit({ doors: 0, drawers: 2, drawerHeights: [307, 307, 200] }) as unknown as Record<string, unknown>;
  assert.ok(validateProject(raw).some((e) => e.includes('drawer heights')), 'a bad file is still a bad file');
  assert.equal(migrateProject(raw).units.length, 1, 'and loading it repairs it instead of refusing it');
});

test('the finishes he named come back as the colours he named, not the grey the file stored', () => {
  const p = migrateProject(hisFile());
  const f = finishesOf(p);
  assert.equal(f.base.name, 'بنّي');
  assert.equal(f.base.colour, DEFAULT_FINISHES.base.colour, '«بنّي» is brown again');
  assert.equal(f.wall.name, 'أوف وايت');
  assert.equal(f.wall.colour, DEFAULT_FINISHES.wall.colour, '«أوف وايت» is off-white again');
});

test('a palette name and a hand-picked colour cannot both survive an edit: the label decides', () => {
  const brown = DEFAULT_FINISHES.base;
  assert.equal(nextFinish(brown, { colour: '#123456' }).name, 'لون مخصص', 'a grey called «بنّي» becomes a custom finish');
  assert.equal(nextFinish(brown, { colour: '#123456' }).colour, '#123456', 'and keeps the colour he picked');
  assert.equal(nextFinish({ ...brown, name: 'لون مخصص' }, { colour: '#FFFDF6' }).name, 'أوف وايت', 'a palette colour names itself');
  const named = nextFinish({ ...brown, name: 'لون مخصص', colour: '#123456' }, { name: 'بنّي' });
  assert.equal(named.colour, DEFAULT_FINISHES.base.colour, 'naming it «بنّي» makes it brown');
});
