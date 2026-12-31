import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { designTakeoff, designTakeoffCsv, FIXED_PANEL_SECTION_AR, FIXED_PANEL_NOTE_AR, type TakeoffLabels } from '../src/core/takeoff';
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
  // `noPlinth` on purpose: the subject is the takeoff arithmetic on EXPLICIT fronts. With the 80 default the same
  // fronts are scaled by 820/900 (the plinth rule) and the perimeters move - a true number about a different question.
  const p = project(unit({ noPlinth: true, fronts: [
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
  // `noPlinth` on purpose, as in test 1: the subject is the curved-end span, not the plinth scaling of the front bank.
  // The span moved 446 -> 445 because FRONT_GAP is one constant now: 600 - 2.5 - 2.5 - 150 = 445 (it was 2 here and 3
  // in fronts.ts, so the same leaf carried two numbers). 445 is exact, not rounded.
  const result = designTakeoff(project(unit({ noPlinth: true, endRadius: { end: 150 }, doors: 1 })));
  assert.equal(result.rows[0]?.width, 445);
  // 895, not 896: the same single gap applies top and bottom (900 - 2.5 - 2.5).
  assert.equal(result.rows[0]?.height, 895);
  assert.equal(result.totalNominalMm, 2680);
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
  // CORNER_LEAF_GAP 3 -> 2.5: every leaf is 0.5 wider, and the diagonal is cut back 2 x 2.5 = 5, not 6.
  // The height is the OPENING now, not the unit: this corner is a 900 base on an 80 plinth, so its leaves are 815.
  // The corner used to read 895 because it took `u.height - 2 * gap` and never subtracted the plinth - 80 mm too tall
  // on every corner in every sheet.
  assert.deepEqual(rows.map(({ part, width, height }) => [part, width, height]), [
    ['A', 447.5, 815], ['B', 347.5, 815], ['A', Math.hypot(450, 350) - 5, 815],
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
  // `noPlinth` on purpose: this test is about the CSV, and the plinth rule scales the front bank (a true number about a
  // different question). 446 -> 445 is FRONT_GAP 2 -> 2.5 on a 600 unit with a 150 curved end.
  const p = project(unit({ noPlinth: true, name: ' =1+2', endRadius: { end: 150 }, doors: 1 }));
  const csv = designTakeoffCsv(p, labels);
  assert.equal(csv.charCodeAt(0), 0xfeff);
  assert.ok(csv.includes(`"${t.takeoffDisclaimer}"`));
  assert.ok(csv.includes(`"' =1+2","1","ضلفة","445","895","","2680"`));
  // The mark is a column of its own now, so the total is no longer the last cell of the file.
  assert.ok(csv.endsWith(`"2680","${t.takeoffBand}"\r\n`));
});

test('release UI has neither placeholder text nor a production-cut promise', () => {
  for (const f of ['src/ui/strings.ts', 'src/ui/App.tsx']) {
    const source = readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
    assert.doesNotMatch(source, /لسه متعملتش|not built yet|قايمة تقطيع|قايمة التقطيع|جاهز للقص/i);
  }
});

test('a fixed front gets its own table, not a row among the doors', () => {
  const labels: TakeoffLabels = {
    title: 't', disclaimer: 'd', unit: 'u', part: 'p', kind: 'k', width: 'w', height: 'h', thickness: 'th', nominal: 'n',
    total: 'T', omitted: 'o', band: 'B', usage: 'use',
    kinds: { leaf: 'ضلفة', drawer: 'درج', panel: 'وش', separator: 'فاصل' },
  };
  // The owner's sink: a 65 mm fixed strip above two doors.
  const sink = unit({ id: 'sink', name: 'حوض', applianceKind: 'sink', leaves: 2, doors: 2, sinkTop: { present: true, height: 65 } });
  const p = project(sink);
  const { rows, totalNominalMm } = designTakeoff(p);
  assert.equal(rows.filter((r) => r.kind === 'panel').length, 1, 'the strip is a panel row');
  const csv = designTakeoffCsv(p, labels);
  assert.ok(csv.includes(FIXED_PANEL_SECTION_AR), 'the fixed fronts have their own table');
  assert.ok(csv.includes(FIXED_PANEL_NOTE_AR), 'and the strip says what it is');
  // The table is split, not duplicated: the doors are above the section, the strip below it.
  const doorsAt = csv.indexOf('ضلفة');
  const sectionAt = csv.indexOf(FIXED_PANEL_SECTION_AR);
  const stripAt = csv.indexOf(`وش - ${FIXED_PANEL_NOTE_AR}`);
  assert.ok(doorsAt > 0 && sectionAt > doorsAt && stripAt > sectionAt, 'doors, then the section, then the strip');
  assert.ok(csv.includes(`"${totalNominalMm}"`), 'the total is still the whole takeoff');
});
