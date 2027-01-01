import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { pageStatus, sheetStatuses } from '../src/core/readiness';
import { cutListPages } from '../src/render2d/cutListSvg';
import { elevationSvg } from '../src/render2d/elevationSvg';
import { unitPositionsSvg } from '../src/render2d/unitPositionsSvg';
import { migrateProject } from '../src/model/project';
import type { Project } from '../src/core/types';

/**
 * «من ٣٦ صفحة، ٢ بس قابلة للتنفيذ».
 *
 * Every page of the set carried one blanket line — «استرشادي — مش للقص ولا للتنفيذ» — so a wall whose hinge sides were
 * all chosen and a wall that had none chosen read exactly the same. A page has to say, on its own, whether it can be
 * built from, and if not, what is missing and on how many units.
 *
 * The status is computed from the model's own record of a missing value (`hingeAssumed`, `undefined`), never from a
 * default: a default printed as a decision is how the screen showed «من غير مقبض» as if he had picked it.
 */
const fixture = (name: string): Project => migrateProject(JSON.parse(readFileSync(`test/fixtures/${name}.kcad.json`, 'utf8'))) as Project;
const owner = (): Project => fixture('user-kitchen-4100x3600');

/** Every value the paper asks for, filled in as the owner would fill it. */
function filled(p: Project): Project {
  return {
    ...p,
    settings: { ...p.settings!, barMm: 6000 },
    units: p.units.map((u) => (u.panel
      ? u
      : {
        ...u,
        handleStyle: 'integrated' as const,
        leafHinges: Array.from({ length: Math.max(1, Math.round((u as { leaves?: number }).leaves ?? (u as { doors?: number }).doors ?? 1)) }, (_, i) => (i % 2 === 0 ? 'left' : 'right') as 'left' | 'right'),
      })),
  } as Project;
}

const countReady = (p: Project): number => sheetStatuses(p).filter((s) => s.status.state === 'ready').length;

test('a page names the values it is missing, and how many units each one is missing on', () => {
  const p = owner();
  const wall = pageStatus(p, { kind: 'elevation', wall: 0 });
  assert.equal(wall.state, 'indicative');
  assert.match(wall.line, /^ناقص: /);
  // The design is stated apart from the data: the kitchen breaks rules of its own, and the page says which.
  assert.match(wall.line, / · (\d+ مخالفات تصميم: |التصميم مطابق لقواعدك)/);
  // Not a general word: the fact and the count, in the same line.
  assert.match(wall.line, /جهة المفصلة على (وحدة واحدة|وحدتين|\d+ وحدات|\d+ وحدة)/);
  assert.match(wall.line, /نوع المقبض على /);
  // The count is the wall's own, not the kitchen's: a wall with fewer cabinets says a smaller number.
  const walls = p.room.length;
  const perWall = Array.from({ length: walls }, (_, w) => pageStatus(p, { kind: 'elevation', wall: w }));
  const hingeCounts = perWall.map((s) => s.missing.find((m) => m.id === 'hingeSide')?.count ?? 0);
  assert.ok(hingeCounts.some((n) => n > 0), 'some wall carries leaves with no side');
  assert.ok(Math.max(...hingeCounts) <= p.units.length, 'a wall cannot count more units than the kitchen has');
});

test('the design side is stated apart from the data, and a broken rule blocks «جاهزة للقص»', () => {
  const p = owner();
  const plan = pageStatus(p, { kind: 'plan' });
  // The owner's own kitchen: every value on the plan is real, and the design still breaks two rules — a 2 cm spacer
  // missing beside the washing machine, and the window clearance. Data complete is not «ready to cut».
  assert.equal(plan.missing.length, 0);
  assert.ok(plan.violations.length >= 1, 'the plan reports the rules the kitchen breaks');
  assert.notEqual(plan.state, 'ready');
  assert.match(plan.line, /^القيم كاملة · \d+ مخالفات تصميم: /);
  // And the sheet's word for a page with nothing missing and nothing broken is «جاهزة للقص».
  assert.equal(pageStatus(owner(), { kind: 'legend' }).state, 'reference');
  assert.equal(pageStatus(p, { kind: 'positions' }).state, 'indicative');
  assert.equal(pageStatus(p, { kind: 'points' }).state, 'indicative');
  assert.equal(pageStatus(p, { kind: 'index' }).state, 'reference');
  assert.equal(pageStatus(p, { kind: 'legend' }).state, 'reference');
});

test('choosing the values raises the buildable count, and never lowers it', () => {
  const before = owner();
  const after = filled(before);
  const n0 = countReady(before);
  const n1 = countReady(after);
  assert.ok(n1 > n0, `the count went ${n0} → ${n1}: a value chosen has to make a page buildable`);
  assert.ok(n0 >= 1, 'some page is ready on the untouched kitchen');
  // The rule the owner measures: a page that was buildable does not stop being buildable when a value is chosen.
  // Pages are compared by POSITION, not by label: thirty detail pages share one label, and a label is not a page.
  const was = sheetStatuses(before);
  const now = sheetStatuses(after);
  assert.equal(now.length, was.length, 'choosing a value does not change how many pages there are');
  was.forEach((s, i) => {
    if (s.status.state === 'ready') assert.equal(now[i]!.status.state, 'ready', `${s.label} (${i + 1}) lost its status when a value was chosen`);
  });
});

test('one value at a time: no single choice takes a page back to indicative', () => {
  const base = owner();
  const baseStatuses = sheetStatuses(base);
  // Setting the handle alone, then the bar length alone, then one unit's hinge alone — each is a step forward.
  const steps: Project[] = [
    { ...base, units: base.units.map((u) => (u.panel ? u : { ...u, handleStyle: 'integrated' as const })) } as Project,
    { ...base, settings: { ...base.settings!, barMm: 6000 } } as Project,
    { ...base, units: base.units.map((u, i) => (i === 0 || u.panel ? u : { ...u, leafHinges: [ 'left' as const ] })) } as Project,
  ];
  for (const step of steps) {
    const now = sheetStatuses(step);
    assert.equal(now.length, baseStatuses.length);
    baseStatuses.forEach((s, i) => {
      if (s.status.state === 'ready') assert.equal(now[i]!.status.state, 'ready', `${s.label} (${i + 1}) went backwards on a single choice`);
    });
  }
});

test('a straight unit with everything chosen is buildable on its own page', () => {
  const p = filled(owner());
  const straight = p.units.find((u) => !u.panel && u.shape === 'straight');
  assert.ok(straight, 'the fixture has a straight cabinet');
  const st = pageStatus(p, { kind: 'detail', unitId: straight!.id });
  // Data complete is not enough on its own: the design side has to be clean too, and the line says both.
  assert.equal(st.missing.length, 0, `the page still says «${st.line}»`);
  assert.equal(st.state, st.violations.length ? 'indicative' : 'ready');
});

test('a corner has no hinge side in the model, so its page says so instead of guessing', () => {
  const p = filled(owner());
  const corner = p.units.find((u) => u.shape === 'corner');
  if (!corner) return;
  const st = pageStatus(p, { kind: 'detail', unitId: corner.id });
  assert.equal(st.state, 'indicative');
  assert.equal(st.missing[0]?.id, 'hingeSide');
});

test('the wall drawing carries its own status, and no page stamps a blanket line any more', () => {
  const p = owner();
  const wall = elevationSvg(p, 0, { fontScale: 2 });
  assert.match(wall, /data-kind="sheet-band" data-status="(ready|indicative)"/);
  assert.ok(!wall.includes('استرشادي — مش للقص ولا للتنفيذ'), 'the fixed line is replaced by the computed one');
  // The sheet-only tables print no status of their own: the page frame prints the one computed line, in one place.
  for (const page of cutListPages(p)) assert.ok(!page.includes('استرشادي — مش للقص ولا للتنفيذ'), 'the cut list prints the computed status only');
  const pos = unitPositionsSvg(p);
  if (pos) assert.ok(!pos.includes('جدول استرشادي'), 'the positions table prints the computed status only');
});

test('the cut list says whether the bar length is his or the trade assumption', () => {
  const assumed = cutListPages(owner())[0] ?? '';
  assert.match(assumed, /فرض 6000 مم، مش أمر شراء/);
  const chosen = cutListPages(filled(owner()))[0] ?? '';
  assert.ok(!chosen.includes('مش أمر شراء'), 'a length he chose is not an assumption');
  assert.match(chosen, /بار بطول 6000 مم/);
});
