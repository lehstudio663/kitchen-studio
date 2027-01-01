import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BOARD, MIN_UNIT_MM, blocking, needsData, preflight, ruleGroup, unavailable, warning, worstStatus } from '../src/core/preflight';
import { createProject } from '../src/model/project';
import { sampleKitchen } from '../src/model/sample';
import type { CornerUnit, Project, ServicePoint, StraightUnit } from '../src/core/types';
import type { RuleResult } from '../src/core/preflight';

const rule2 = (rs: RuleResult[], n: number): RuleResult => rs.find((r) => r.rule === n)!;

/**
 * «قايمة فحص تتصدّر قبل أي تصدير» — twenty rules, PASS / WARN / FAIL, and a rule whose data is missing is a FAIL
 * that says «مفيش بيانات», never a green tick.
 */

const base = (id: string, along: number, width: number): StraightUnit => ({
  shape: 'straight', id, name: id, category: 'base', wall: 0, along, width, depth: 600, height: 850, elevation: 0,
});

const withUnits = (units: StraightUnit[]): Project => ({
  ...createProject({ name: 't', width: 4100, length: 3600 }),
  units,
});

const rule = (p: Project, n: number) => preflight(p).find((r) => r.rule === n)!;

test('twenty-six lines, numbered 1..26: his rules, the page guards, and what the list does not cover', () => {
  const rs = preflight(sampleKitchen());
  // 21 is not a rule: it is the line that says which questions this list cannot answer, so a green list is never a
  // promise it did not make. 22-24 are the page guards, which need the exported sheet.
  // 26 is the column: a cabinet standing on one is a cabinet the workshop cannot fit, and it was the one failure the
  // sheet never printed (owner, 1 Jan).
  assert.equal(rs.length, 26);
  assert.deepEqual(rs.map((r) => r.rule), Array.from({ length: 26 }, (_, i) => i + 1));
  for (const r of rs) assert.ok(r.titleAr.length > 0, `rule ${r.rule} has a title`);
});

test('a rule with no data behind it says «مش متاح», and never PASS', () => {
  const rs = preflight(sampleKitchen());
  // 5, 6, 8, 9, 11-18, 20: the model does not hold this yet.
  for (const n of [8, 12, 14, 15, 16, 17, 18, 22, 23, 24, 25]) {
    const r = rs.find((x) => x.rule === n)!;
    assert.equal(r.status, 'nodata', `rule ${n} must not pass without data`);
    assert.match(r.messageAr, /مفيش بيانات/, `rule ${n} says why`);
  }
  // Every non-pass rule carries a message a person can read.
  for (const r of rs) if (r.status !== 'pass') assert.ok(r.messageAr.length > 10, `rule ${r.rule} explains itself`);
});

test('1: an overrun fails with both numbers', () => {
  const p = withUnits([base('a', 0, 900), base('b', 900, 3400)]);
  const r = rule(p, 1);
  assert.equal(r.status, 'fail');
  assert.match(r.messageAr, /4300 مم/);
  assert.match(r.messageAr, /4100 مم/);
  assert.deepEqual(r.walls, [1]);
  assert.equal(rule(withUnits([base('a', 0, 900), base('b', 900, 3200)]), 1).status, 'pass');
});

test('2: a remainder under 200 mm warns, exactly 200 does not', () => {
  const sliver = rule(withUnits([base('a', 0, 900), base('b', 900, 3060)]), 2);
  assert.equal(sliver.status, 'warn');
  assert.match(sliver.messageAr, /140 مم/);
  assert.equal(rule(withUnits([base('a', 0, 900), base('b', 900, 3000)]), 2).status, 'pass');
});

test('4: a corner that does not say which leg the door is on is «محتاج بيانات»', () => {
  // A folding corner hangs its leaves on both faces, so it has no «which leg» to answer; a Le Mans corner does.
  const corner = (doorSide?: 'A' | 'B'): CornerUnit => ({
    shape: 'corner', id: 'c', name: 'ركنة', category: 'base', vertex: 0, legA: 900, legB: 900,
    cornerKind: 'lFold', depthA: 600, depthB: 600, height: 850, elevation: 0, mech: 'lemans', ...(doorSide ? { doorSide } : {}),
  });
  const p = (doorSide?: 'A' | 'B'): Project => ({ ...createProject({ name: 't', width: 4100, length: 3600 }), units: [corner(doorSide)] });
  assert.equal(rule(p(), 4).status, 'need', 'a missing field is not a defect: nothing here needs fixing, it needs an answer');
  assert.match(rule(p(), 4).messageAr, /الضلفة على أي رجل/);
  assert.equal(rule(p('A'), 4).status, 'pass');
});

test('7: a point without a level fails, a point with one passes', () => {
  const point = (height: number): ServicePoint => ({ id: 's1', kind: 'electric', wall: 0, along: 1200, height });
  const p = (pts: ServicePoint[]): Project => ({ ...createProject({ name: 't', width: 4100, length: 3600 }), points: pts });
  assert.equal(rule(p([]), 7).status, 'nodata', 'no points is missing data, not a pass');
  assert.match(rule(p([point(0)]), 7).messageAr, /من غير منسوب/);
  assert.equal(rule(p([point(1100)]), 7).status, 'pass');
});

test('19: a unit nobody can build, or one bigger than the board', () => {
  assert.equal(rule(withUnits([base('a', 0, 120)]), 19).status, 'fail');
  assert.match(rule(withUnits([base('a', 0, 120)]), 19).messageAr, /120 مم/);
  const huge = base('b', 0, BOARD.length + 100);
  assert.equal(rule(withUnits([huge]), 19).status, 'fail');
  assert.equal(rule(withUnits([base('c', 0, 600)]), 19).status, 'pass');
  assert.equal(MIN_UNIT_MM, 150);
});

test('the screen gets one summary status: the worst of the twenty', () => {
  assert.equal(worstStatus([{ rule: 1, titleAr: '', status: 'pass', messageAr: '', walls: [], unitIds: [] }]), 'pass');
  assert.equal(worstStatus([
    { rule: 1, titleAr: '', status: 'pass', messageAr: '', walls: [], unitIds: [] },
    { rule: 2, titleAr: '', status: 'warn', messageAr: 'x', walls: [], unitIds: [] },
  ]), 'warn');
  assert.equal(worstStatus(preflight(sampleKitchen())), 'fail', 'the sample has a cooker with no 20 mm filler beside it');
});

test('the three buckets: nothing in the model blocks a clean kitchen', () => {
  const rs = preflight(sampleKitchen());
  const blocks = blocking(rs);
  assert.deepEqual(blocks.map((r) => r.rule), [6], 'the sample\'s cooker stands between two cabinets with no filler');
  assert.equal(unavailable(rs).length, 14, 'fourteen rules are waiting for a field or for the sheet');
  // One more than it used to be: rule 5 now warns for the sample's doors, whose side nobody chose (frontsOf fills it
  // with left/right, so it used to pass on a field the model does not hold).
  assert.equal(rs.filter((r) => r.status !== 'pass').length, 15, 'ten pass, fourteen wait, one blocks');
  // A kitchen that IS wrong blocks.
  const bad = withUnits([base('a', 0, 900), base('b', 900, 3400)]);
  assert.equal(blocking(preflight(bad)).some((r) => r.rule === 1), true, 'an overrun blocks');
});

test('5: a pair of leaves hinged the same way fails, a pair hinged on the outer edges passes', () => {
  const two = (hinges: Array<'left' | 'right'>): Project => ({
    ...createProject({ name: 't', width: 4100, length: 3600 }),
    units: [{
      shape: 'straight', id: 'u', name: 'وحدة', category: 'base', wall: 0, along: 0, width: 800, depth: 600, height: 850, elevation: 0,
      fronts: [
        { kind: 'leaf', x: 0, y: 0, width: 400, height: 844, face: 'panel', hinge: hinges[0], handle: 'none' },
        { kind: 'leaf', x: 400, y: 0, width: 400, height: 844, face: 'panel', hinge: hinges[1], handle: 'none' },
      ],
      // The sides are the owner's: without this the pair is the drawing's fallback, and a fallback is not a pass.
      leafHinges: hinges,
    }],
  });
  const r = rule(two(['left', 'left']), 5);
  assert.equal(r.status, 'fail');
  assert.match(r.messageAr, /كلهم مفصلة شمال/);
  assert.equal(rule(two(['left', 'right']), 5).status, 'pass');
});

test('5: a door whose side nobody chose is unmeasured, it does not pass', () => {
  // frontsOf fills the gap with left/right on the outer edges, so `hinge` is never empty and the rule used to print
  // «تمام» for doors the model cannot answer for — while the elevation page of the same set printed «٥٨ ضلفة جهة
  // فتحها غير محددة». The rule reads hingeAssumed, and counts it the way that page counts it.
  const p: Project = {
    ...createProject({ name: 't', width: 4100, length: 3600 }),
    units: [{
      shape: 'straight', id: 'u', name: 'وحدة', category: 'base', wall: 0, along: 0, width: 800, depth: 600, height: 850, elevation: 0, doors: 2,
    }],
  };
  const r = rule(p, 5);
  assert.equal(r.status, 'nodata', 'a side the model does not hold is unmeasured, not a green light');
  assert.match(r.messageAr, /مفصّلتها افتراضية/);
  assert.match(r.messageAr, /2 ضلفة مفصّلتها افتراضية/, 'the count is the doors, not the units');
});

test('5: a unit whose front is not drawn but carries leaves is named, not skipped', () => {
  // frontsAreDrawn is false for a panel, a niche and an open shelf — all doorless, so skipping them costs nothing.
  // A unit that carries leaves anyway has doors no rule answers for, and the rule says so instead of passing.
  const p: Project = {
    ...createProject({ name: 't', width: 4100, length: 3600 }),
    units: [{
      shape: 'straight', id: 'u', name: 'لوح', category: 'base', wall: 0, along: 0, width: 800, depth: 600, height: 850, elevation: 0,
      panel: true,
      fronts: [{ kind: 'leaf', x: 0, y: 0, width: 800, height: 844, face: 'panel', hinge: 'left', handle: 'none' }],
    }],
  };
  const r = rule(p, 5);
  assert.equal(r.status, 'nodata', 'a door nobody counts is not a pass');
  assert.match(r.messageAr, /لوح/);
});

// 22-24: the page guards. A guard that needs a thing the check does not have must say «مش متاح», not «تمام» —
// so each one is tested twice: with no sheet, and with a sheet that is actually wrong.

test('22: a black page and an empty page fail; a page with ink passes', () => {
  const page = (meanLuma: number, ink: number) => ({ name: 'ص2', meanLuma, ink, pageScale: 40, labels: [] });
  const run = (pgs: Array<ReturnType<typeof page>>) => rule2(preflight(sampleKitchen(), { pages: pgs }), 22);
  assert.equal(run([page(0, 1)]).status, 'fail', 'a solid black page is not a drawing');
  assert.match(run([page(0, 1)]).messageAr, /سودا/);
  assert.equal(run([page(250, 0)]).status, 'fail', 'a blank page is not a drawing either');
  assert.match(run([page(250, 0)]).messageAr, /فاضية/);
  assert.equal(run([page(240, 0.18)]).status, 'pass');
});

test('23: a view drawn at its own scale with no label fails', () => {
  const withLabels = (labels: Array<{ name: string; ratio: number; printed: number }>) =>
    rule2(preflight(sampleKitchen(), { pages: [{ name: 'ص1', meanLuma: 240, ink: 0.2, pageScale: 40, labels }] }), 23);
  assert.equal(withLabels([{ name: '', ratio: 60, printed: 60 }]).status, 'fail', '1:60 on a 1:40 page needs its name');
  assert.match(withLabels([{ name: '', ratio: 60, printed: 60 }]).messageAr, /من غير ليبل/);
  assert.equal(withLabels([{ name: 'واجهة المطبخ', ratio: 60, printed: 60 }]).status, 'pass');
  assert.equal(withLabels([{ name: '', ratio: 40, printed: 40 }]).status, 'pass', 'a page-scale view needs no name');
});

test('24: a label that disagrees with the drawing under it fails', () => {
  const run = (labels: Array<{ name: string; ratio: number; printed: number }>) =>
    rule2(preflight(sampleKitchen(), { pages: [{ name: 'ص1', meanLuma: 240, ink: 0.2, pageScale: 40, labels }] }), 24);
  assert.equal(run([{ name: 'مطبخ', ratio: 2, printed: 60 }]).status, 'fail', 'a 1:60 label on a 1:2 drawing');
  assert.match(run([{ name: 'مطبخ', ratio: 2, printed: 60 }]).messageAr, /printed 1:60, drawn 1:2/);
  assert.equal(run([{ name: 'مطبخ', ratio: 30.01, printed: 30 }]).status, 'pass', 'rounding is not a mismatch');
});

test('the three page guards stay «مش متاح» with no sheet, and pass with a clean one', () => {
  for (const n of [22, 23, 24]) {
    const r = rule2(preflight(sampleKitchen()), n);
    assert.equal(r.status, 'nodata', `rule ${n} must not pass without the sheet`);
    assert.match(r.messageAr, /وقت التصدير/, `rule ${n} says when, not «مش متاح»`);
  }
  const clean = { pages: [{ name: 'ص1', meanLuma: 240, ink: 0.2, pageScale: 40, labels: [{ name: 'مطبخ', ratio: 40, printed: 40 }] }] };
  for (const n of [22, 23, 24]) assert.equal(rule2(preflight(sampleKitchen(), clean), n).status, 'pass', `rule ${n} with a clean sheet`);
});

test('the list splits in three by WHEN a rule answers, and 21 is the note under them', () => {
  const rs = preflight(sampleKitchen());
  const g = (n: number) => ruleGroup(n, rs.find((r) => r.rule === n)!.status);
  // 22-24 and the four sheet questions answer at export; they must not read as «مش قادر».
  for (const n of [14, 15, 16, 17, 22, 23, 24]) assert.equal(g(n), 'sheet', `rule ${n} answers at export`);
  // The rest need a field, and exporting will not fill it — saying «بيتعمل وقت التصدير» here would be a lie.
  for (const n of [7, 8, 12, 18]) assert.equal(g(n), 'data', `rule ${n} needs a field, not a sheet`);
  assert.equal(g(21), 'note', '21 is the line about coverage, not a rule');
  // Anything that answers now, answers now — a pass, a warning and a block alike.
  for (const n of [1, 2, 6]) assert.equal(g(n), 'now', `rule ${n} answers today`);
  // And a sheet rule that answered is a «now» line with its result, not a promise.
  const clean = { pages: [{ name: 'ص1', meanLuma: 240, ink: 0.2, pageScale: 40, labels: [{ name: 'مطبخ', ratio: 40, printed: 40 }] }] };
  assert.equal(ruleGroup(22, preflight(sampleKitchen(), clean).find((r) => r.rule === 22)!.status), 'now');
});

test('4: a corner with no door side is «محتاج بيانات», not a defect — and it never blocks the sheet', () => {
  const corner = (doorSide?: 'A' | 'B'): Project => ({
    ...createProject({ name: 't', width: 4100, length: 3600 }),
    units: [{
      shape: 'corner', id: 'c1', name: 'ركنة ٢', category: 'base', vertex: 0, legA: 900, legB: 900,
      cornerKind: 'lFold', depthA: 600, depthB: 600, height: 850, elevation: 0, mech: 'lemans',
      ...(doorSide ? { doorSide } : {}),
    }],
  });
  const missing = rule2(preflight(corner()), 4);
  assert.equal(missing.status, 'need', 'a field that is not filled is not a defect');
  assert.match(missing.messageAr, /ركنة ٢/, 'the line names the unit');
  assert.match(missing.messageAr, /الضلفة على أي رجل/, 'and asks the question the field answers');
  assert.deepEqual(missing.unitNames, ['ركنة ٢'], 'the button has a name to open');
  // It does not stop the sheet, and it does not make the kitchen look wrong.
  assert.equal(blocking(preflight(corner())).some((r) => r.rule === 4), false);
  assert.notEqual(worstStatus(preflight(corner())), 'fail');
  // Answer the field and the line goes green.
  assert.equal(rule2(preflight(corner('A')), 4).status, 'pass');
  assert.equal(needsData(preflight(corner())).length, 1, 'the header counts it');
});

// The family the gate found: absence read as success. Each of these answered «تمام» about a thing the model cannot
// answer for, and each one now says «مش متاح» — and none of them is a red line, because a red line means «فيه حاجة
// غلط، صلّحها» and a missing field is not that.

test('11: two facing walls with no floor units are unmeasured, not a pass', () => {
  const r = rule(createProject({ name: 't', width: 4100, length: 3600 }), 11);
  assert.equal(r.status, 'nodata', 'nothing to measure is not 1000 mm of clear space');
  assert.match(r.messageAr, /مفيش وحدات أرضية/);
});

test('19: a panel is not a unit, and the patch does not turn every rule grey', () => {
  // The one row of the gate's table that was already right: `if (u.panel) continue` is a correct skip, and it stays a
  // pass — the point of the fix is that a skip has to be earned, not that every skip is a defect.
  const p: Project = {
    ...createProject({ name: 't', width: 4100, length: 3600 }),
    units: [{
      shape: 'straight', id: 'u', name: 'لوح', category: 'base', wall: 0, along: 0, width: 10, depth: 600, height: 850, elevation: 0, panel: true,
    }],
  };
  assert.equal(rule(p, 19).status, 'pass', 'a 10 mm panel is a panel, not an impossible cabinet');
});

test('5: one key per kind of cabinet, and the tally says what its number is', () => {
  // «قاعده» and «قاعدة» are one cabinet. Counted by the raw name they were two kinds — 2 + 1 for a kitchen that has 3 —
  // so every tally read off this line was wrong, and a workshop sorting by the name built two piles for one.
  const p: Project = {
    ...createProject({ name: 't', width: 4100, length: 3600 }),
    units: [
      { shape: 'straight', id: 'a', name: 'قاعده', category: 'base', wall: 0, along: 0, width: 800, depth: 600, height: 850, elevation: 0, doors: 1 },
      { shape: 'straight', id: 'b', name: 'قاعدة', category: 'base', wall: 0, along: 800, width: 800, depth: 600, height: 850, elevation: 0, doors: 2 },
    ],
  };
  const r = rule(p, 5);
  assert.equal(r.status, 'nodata');
  assert.equal((r.messageAr.match(/قاعد/g) ?? []).length, 1, `two spellings of one kind: «${r.messageAr}»`);
  assert.match(r.messageAr, /قاعده \d+/, 'the two spellings add up to one figure');
  assert.ok(!/…و\d+ وحدة/.test(r.messageAr), 'a cut list ends with what the number counts');
});
