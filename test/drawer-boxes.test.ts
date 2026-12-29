import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DRAWER_BOXES, DRAWER_BOX_CLEARANCE_MM, drawerBoxById, drawerBoxProblem, innerDepthOf } from '../src/core/drawerBoxes';
import { hardwareRows } from '../src/core/hardware';
import { checkProject } from '../src/core/checks';
import { createProject } from '../src/model/project';
import { CATALOGUE, newUnitOr } from '../src/ui/logic';
import type { Project, StraightUnit, Unit } from '../src/core/types';

/** A base unit with a drawer bank: the box the study lists has to fit inside it. */
const drawerUnit = (depth: number, extra: Partial<StraightUnit> = {}): StraightUnit => ({
  shape: 'straight', id: 'd', name: 'وحدة أدراج', category: 'base', wall: 0, along: 0, width: 600, depth,
  height: 820, elevation: 80, drawers: 3, ...extra,
});

const withUnits = (units: Unit[]): Project => ({ ...createProject({ name: 't', width: 4100, length: 3600 }), units });

test('the boxes carry the study\'s own numbers, and every one of them names its page', () => {
  assert.deepEqual(DRAWER_BOXES.map((b) => b.id), ['tandem350', 'tandem400', 'inner500', 'slide45']);
  assert.deepEqual(DRAWER_BOXES.map((b) => b.lengthMm), [350, 400, 500, 450]);
  assert.deepEqual(DRAWER_BOXES.map((b) => b.loadKg), [30, 30, 30, 45]);
  for (const b of DRAWER_BOXES) {
    assert.ok(b.code.length > 0, `${b.id} has a catalogue code the workshop can order by`);
    assert.ok(b.sourceUrl.startsWith('https://'), `${b.id} says where its numbers came from`);
    assert.ok(b.nameAr.length > 0);
  }
  assert.equal(drawerBoxById('tandem400')!.code, 'BLUM-TB-M400');
  assert.equal(drawerBoxById(undefined), undefined, 'no box named is no box');
  assert.equal(drawerBoxById('nonsense'), undefined, 'an id nothing publishes is not a product');
});

test('a box fits a 600 unit and does not fit a shallow one, and the reason carries both numbers', () => {
  const deep = drawerUnit(600, { drawerBox: 'tandem400' });
  assert.equal(innerDepthOf(deep), 582, 'inside is the depth less the back panel');
  assert.equal(drawerBoxProblem(deep), null, '582 mm takes a 400 box and its clearance');

  const shallow = drawerUnit(300, { drawerBox: 'inner500' });
  const why = drawerBoxProblem(shallow)!;
  assert.ok(why, 'a 500 box in a 300 unit is refused');
  assert.ok(why.includes('500'), 'the reason names the box length');
  assert.ok(why.includes(String(500 + DRAWER_BOX_CLEARANCE_MM)), 'and the depth it needs');
  assert.ok(why.includes('282'), 'and the inside this unit actually has');
});

test('a unit with no drawers is not asked about a box', () => {
  const noDrawers = drawerUnit(300, { drawerBox: 'inner500', drawers: 0 });
  assert.equal(drawerBoxProblem(noDrawers), null, 'no drawer, no box to fit');
});

test('the project refuses a box that does not fit, and stays quiet when it does', () => {
  const bad = checkProject(withUnits([drawerUnit(300, { drawerBox: 'inner500' })]));
  const hit = bad.find((i) => i.code === 'DRAWER_BOX_TOO_LONG');
  assert.ok(hit, 'the shallow unit with a 500 box is flagged');
  assert.equal(hit!.severity, 'warning', 'a warning, not a wall that will not draw');
  assert.ok(String(hit!.data.reason).includes('282'));
  const good = checkProject(withUnits([drawerUnit(600, { drawerBox: 'tandem400' })]));
  assert.equal(good.filter((i) => i.code === 'DRAWER_BOX_TOO_LONG').length, 0);
});

test('the hardware line orders the box, and the plain slide line stays for drawers that name none', () => {
  const boxed = hardwareRows([{ kind: 'drawer', height: 200, elevation: 80, flap: false, drawerBox: 'tandem400' },
    { kind: 'drawer', height: 200, elevation: 280, flap: false, drawerBox: 'tandem400' }]);
  const row = boxed.find((r) => r.item.includes('أنتارو M 400'))!;
  assert.ok(row, 'the box is named on the hardware line');
  assert.equal(row.count, 2, 'one box per drawer front');
  assert.ok(row.spec.includes('BLUM-TB-M400') && row.spec.includes('30'), 'with its code and its load');
  assert.equal(boxed.some((r) => r.item === 'مجرى درج'), false, 'and the generic line is not printed beside it');

  const plain = hardwareRows([{ kind: 'drawer', height: 200, elevation: 80, flap: false }]);
  assert.ok(plain.some((r) => r.item === 'مجرى درج'), 'a file that names no box reads exactly as it did');
});

test('«وحدة أدراج» is a unit of its own in the catalogue, with three drawers on the study\'s box', () => {
  const p = createProject({ name: 't', width: 4100, length: 3600 });
  const made = newUnitOr(p, 'drawerUnit', 0, 'وحدة أدراج');
  assert.ok(made.unit, 'it is added as a whole unit');
  const u = made.unit!;
  assert.equal(u.category, 'base');
  assert.equal(u.drawers, 3, 'three drawers, not a count typed onto a base cabinet');
  assert.equal(u.drawerBox, 'tandem400', 'on the 400 box the catalogue confirms');
  assert.equal((u.doors ?? 0) + (u.leaves ?? 0), 0, 'and no door leaf anywhere on the front');
  const straight = u as StraightUnit;
  assert.ok(straight.width > 0 && straight.depth > 0);
  // It is offered in the picker, and it fits a 600-deep unit without a word of warning.
  assert.ok(CATALOGUE.some((c) => c.key === 'drawerUnit' && c.ar === 'وحدة أدراج'), 'it is in the catalogue list');
  assert.equal(drawerBoxProblem(u as never), null);
});
