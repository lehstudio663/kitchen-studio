import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { designTakeoff, designTakeoffCsv, type TakeoffLabels } from '../src/core/takeoff';
import { createProject } from '../src/model/project';
import type { CornerUnit, StraightUnit, Unit } from '../src/core/types';
import { strings } from '../src/ui/strings';

const unit = (patch: Partial<StraightUnit> = {}): StraightUnit => ({
  shape: 'straight', id: 'cab', name: 'قاعدة', category: 'base', wall: 0, along: 0,
  width: 600, depth: 600, height: 900, elevation: 0, ...patch,
});
const project = (...units: Unit[]) => ({ ...createProject({ name: 'Takeoff', width: 3500, length: 3000 }), units });
const corner: CornerUnit = { shape: 'corner', cornerKind: 'lFold', id: 'corner', name: 'ركنة', category: 'base', vertex: 0, legA: 1000, legB: 950, depthA: 600, depthB: 550, height: 900, elevation: 0 };

test('uses the exact dimensions of explicit fronts and sums their nominal outside perimeters', () => {
  const p = project(unit({ fronts: [
    { kind: 'drawer', x: 2, y: 2, width: 596, height: 180.25 },
    { kind: 'leaf', x: 2, y: 185, width: 298, height: 710, face: 'glass' },
  ] }));
  const { rows, totalNominalMm } = designTakeoff(p);
  assert.deepEqual(rows.map(({ kind, width, height, nominalProfileMm, thickness }) => [kind, width, height, nominalProfileMm, thickness]), [
    ['drawer', 596, 180.25, 1552.5, null], ['leaf', 298, 710, 2016, null],
  ]);
  assert.equal(totalNominalMm, 3568.5);
});

test('curved ends use the flat-front design span, no assumed fabrication deduction', () => {
  const result = designTakeoff(project(unit({ endRadius: { end: 150 }, doors: 1 })));
  assert.equal(result.rows[0]?.width, 446);
  assert.equal(result.rows[0]?.height, 896);
  assert.equal(result.totalNominalMm, 2684);
});

test('takes separator thickness from its model and excludes appliances and worktops', () => {
  const { rows, totalNominalMm } = designTakeoff(project(
    unit({ id: 'fridge', category: 'appliance' }), unit({ id: 'sep', category: 'appliance', panel: true, width: 23, depth: 575, height: 875 }),
  ));
  assert.deepEqual(rows.map(({ kind, width, height, thickness, nominalProfileMm }) => [kind, width, height, thickness, nominalProfileMm]), [['separator', 575, 875, 23, null]]);
  assert.equal(totalNominalMm, 0);
});

test('folding corner leaf dimensions match the elevation; the 135° corner is counted, not omitted', () => {
  // The owner's decision, 28 Dec 2026: a piece on the drawing and missing from the list is a list that is wrong.
  // The chamfer's leaf was the one piece every takeoff left out, and this test used to pin that omission.
  const { rows, omittedUnitNames } = designTakeoff(project(corner, { ...corner, id: 'ch', name: 'Chamfer', cornerKind: 'chamfer135' }));
  assert.deepEqual(rows.map(({ part, width, height }) => [part, width, height]), [
    ['A', 447, 894], ['B', 347, 894], ['A', Math.hypot(450, 350) - 6, 894],
  ]);
  assert.deepEqual(omittedUnitNames, [], 'the 135° corner has a leaf on its diagonal face');
});

test('missing and invalid dimensions are omitted explicitly; empty designs produce no pieces', () => {
  assert.deepEqual(designTakeoff(project()), { rows: [], omittedUnitNames: [], totalNominalMm: 0 });
  const invalid = unit({ fronts: [{ kind: 'leaf', x: 0, y: 0, width: NaN, height: 200 }] });
  assert.deepEqual(designTakeoff(project(invalid)), { rows: [], omittedUnitNames: ['قاعدة'], totalNominalMm: 0 });
});

test('CSV is UTF-8 with the warning, traceable parts, formula-safe names and the same total', () => {
  const t = strings('ar');
  const labels: TakeoffLabels = {
    title: t.takeoff, disclaimer: t.takeoffDisclaimer, unit: t.takeoffUnit, part: t.takeoffPart, kind: t.takeoffKind,
    width: t.takeoffWidth, height: t.takeoffHeight, thickness: t.takeoffThick, nominal: t.takeoffNominal, total: t.takeoffTotal,
    omitted: t.takeoffOmitted, band: t.takeoffBand, usage: t.takeoffUsage,
    kinds: { leaf: t.takeoffLeaf, drawer: t.takeoffDrawer, panel: t.takeoffPanel, separator: t.takeoffSeparator },
  };
  const p = project(unit({ name: ' =1+2', endRadius: { end: 150 }, doors: 1 }));
  const csv = designTakeoffCsv(p, labels);
  assert.equal(csv.charCodeAt(0), 0xfeff);
  assert.ok(csv.includes(`"${t.takeoffDisclaimer}"`));
  assert.ok(csv.includes(`"' =1+2","1","ضلفة","446","896","","2684"`));
  // The mark is a column of its own now, so the total is no longer the last cell of the file.
  assert.ok(csv.endsWith(`"2684","${t.takeoffBand}"\r\n`));
});

test('release UI has neither placeholder text nor a production-cut promise', () => {
  for (const f of ['src/ui/strings.ts', 'src/ui/App.tsx']) {
    const source = readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
    assert.doesNotMatch(source, /لسه متعملتش|not built yet|قايمة تقطيع|قايمة التقطيع|جاهز للقص/i);
  }
});
