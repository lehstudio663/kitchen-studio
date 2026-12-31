import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LIFT_MECHANISMS, flapAdvice, liftMechanismFor, liftProblem } from '../src/core/liftMechanisms';
import { frontProblems, frontsOf } from '../src/core/fronts2';
import { hardwareRows } from '../src/core/hardware';
import { checkProject } from '../src/core/checks';
import { createProject } from '../src/model/project';
import type { Project, StraightUnit, Unit } from '../src/core/types';

const flapUnit = (width: number, extra: Partial<StraightUnit> = {}): StraightUnit => ({
  shape: 'straight', id: 'f', name: 'قلاب', category: 'wall', wall: 0, along: 0, width, depth: 350,
  height: 450, elevation: 1500, flap: true, ...extra,
});

const withUnits = (units: Unit[]): Project => ({ ...createProject({ name: 't', width: 4100, length: 3600 }), units });

test('the study\'s own numbers are on both rows, verbatim', () => {
  assert.deepEqual(LIFT_MECHANISMS.HK.unitWidthMm, { min: 450, max: 1000 }, 'the check takes the narrower number');
  assert.deepEqual(LIFT_MECHANISMS.HK.specWidthMm, { min: 300, max: 1000 }, 'the size field keeps the other one');
  assert.deepEqual(LIFT_MECHANISMS.HL.unitWidthMm, { min: 380, max: 600 });
  assert.deepEqual(LIFT_MECHANISMS.HK.bodyMm, { length: 370, height: 275, depth: 140 });
  assert.deepEqual(LIFT_MECHANISMS.HL.bodyMm, { length: 350, height: 275, depth: 140 });
  assert.deepEqual(LIFT_MECHANISMS.HK.loadKg, { min: 2, max: 11, classes: 3 });
  assert.equal(LIFT_MECHANISMS.HK.catalogue, 'JT217 · 273686');
  assert.equal(LIFT_MECHANISMS.HL.catalogue, 'JT216 · 273684');
});

test('HL for 380-600, HK for anything wider it covers, nothing outside 380-1000', () => {
  assert.equal(liftMechanismFor(300), null, 'HK starts at 450, and HL at 380: 300 is below both');
  assert.equal(liftMechanismFor(379), null, 'below both');
  assert.equal(liftMechanismFor(380)?.code, 'HL');
  assert.equal(liftMechanismFor(450)?.code, 'HL', 'the rule sends 380-600 to HL');
  assert.equal(liftMechanismFor(500)?.code, 'HL');
  assert.equal(liftMechanismFor(600)?.code, 'HL');
  assert.equal(liftMechanismFor(601)?.code, 'HK');
  assert.equal(liftMechanismFor(1000)?.code, 'HK');
  assert.equal(liftMechanismFor(1001), null, 'above both');
});

test('an HK flap is two leaves, and the list orders one HK per flap with its catalogue code', () => {
  const u = flapUnit(900, { flapMechanism: 'HK' });
  const fronts = frontsOf(u);
  assert.equal(fronts.length, 2, 'a bi-fold flap is two leaves');
  assert.equal(fronts[0]!.height + fronts[1]!.height, 450 - 2.5 * 2);
  const rows = hardwareRows(fronts.map((f) => ({ kind: 'leaf' as const, height: f.height, elevation: 1500, flap: true, flapMechanism: 'HK' as const })));
  const row = rows.find((r) => r.item === LIFT_MECHANISMS.HK.ar);
  assert.ok(row, 'the mechanism is on the list');
  assert.equal(row!.count, 1, 'one mechanism per flap, not a pair');
  assert.match(row!.spec, /JT217/);
  assert.match(row!.spec, /450–1000/);
  assert.ok(!rows.some((r) => r.item === 'مسند قلاب مزدوج'), 'the old double stay is not ordered as well');
});

test('an HL flap is two leaves and its row carries JT216', () => {
  const fronts = frontsOf(flapUnit(500, { flapMechanism: 'HL' }));
  assert.equal(fronts.length, 2);
  const rows = hardwareRows(fronts.map((f) => ({ kind: 'leaf' as const, height: f.height, elevation: 1500, flap: true, flapMechanism: 'HL' as const })));
  const row = rows.find((r) => r.item === LIFT_MECHANISMS.HL.ar);
  assert.ok(row);
  assert.equal(row!.count, 1);
  assert.match(row!.spec, /JT216/);
});

test('a width the mechanism does not cover is refused with the study\'s range, and the one that covers it is named', () => {
  assert.equal(liftProblem('HK', 900), null);
  const tooWide = liftProblem('HK', 1200);
  assert.ok(tooWide);
  assert.match(tooWide!, /450–1000/);
  assert.match(tooWide!, /1200/);
  const hlTooWide = liftProblem('HL', 700);
  assert.ok(hlTooWide);
  assert.match(hlTooWide!, /380–600/);
  assert.match(hlTooWide!, /HK/, 'it names the mechanism that does cover 700');
});

test('a 300 HK flap is refused, and the message prints both of the study\'s numbers', () => {
  const msg = liftProblem('HK', 300);
  assert.ok(msg);
  assert.match(msg!, /450–1000/, 'the range the check uses');
  assert.match(msg!, /300–1000/, 'the size field, so he sees the conflict');
});

test('the card line names the mechanism the width earns, and the flap\'s own area', () => {
  const wide = flapAdvice(900, 442);
  assert.equal(wide.code, 'HK');
  assert.equal(wide.areaM2, 0.4, '900 x 442 mm is 0.40 m²');
  assert.match(wide.text, /HK/);
  assert.match(wide.text, /2–11 كجم/);
  assert.match(wide.text, /0\.40 م²/);
  const narrow = flapAdvice(500, 442);
  assert.equal(narrow.code, 'HL');
  const none = flapAdvice(250, 442);
  assert.equal(none.code, null);
  assert.match(none.text, /مفيش ميكانيزم/);
  assert.match(none.text, /450–1000/);
});

test('the kitchen warns on a 1200 HK flap and stays quiet on a 900 one', () => {
  const warn = checkProject(withUnits([flapUnit(1200, { flapMechanism: 'HK' })]));
  const hit = warn.find((i) => i.code === 'BAD_CORNER_UNIT' && String(i.data.reason).includes('HK'));
  assert.ok(hit, 'the 1200 flap is refused');
  assert.match(String(hit!.data.reason), /450–1000/);
  const quiet = checkProject(withUnits([flapUnit(900, { flapMechanism: 'HK' })]));
  assert.ok(!quiet.some((i) => String(i.data.reason ?? '').includes('HK')), '900 is inside HK and says nothing');
});

test('a bi-fold flap is not "too wide": its two leaves are one width', () => {
  // The fault the desk found: an upper and a lower leaf, each the full front, added up to twice the opening and the
  // app refused every flap on HK, HL and the generic bi-fold.
  for (const mech of ['HK', 'HL', 'biFold'] as const) {
    const u = flapUnit(400, { flapMechanism: mech, height: 792 });
    const problems = frontProblems(u);
    assert.deepEqual(problems, [], `${mech}: no front problem on a flap that fills its opening`);
  }
  const ok = frontProblems(flapUnit(400, { flapMechanism: 'HL', height: 792 }));
  assert.ok(!ok.some((p) => p.code === 'WIDTH'), 'no width complaint');
});
