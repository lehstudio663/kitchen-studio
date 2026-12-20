import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { checkProject, runReports } from '../src/core/checks';
import { deserializeProject } from '../src/model/project';
import type { Opening, Project, StraightUnit, Unit } from '../src/core/types';
import { formatIssue } from '../src/i18n/messages';
import { createProject } from '../src/model/project';
import { sampleKitchen } from '../src/model/sample';

const base = (id: string, along: number, width: number, extra: Partial<StraightUnit> = {}): StraightUnit => ({
  shape: 'straight', id, name: id, category: 'base', wall: 0, along, width, depth: 600, height: 850, elevation: 0, ...extra,
});

const withUnits = (units: Unit[], openings: Opening[] = []): Project => ({
  ...createProject({ name: 't', width: 4100, length: 3600 }),
  units,
  openings,
});

const codes = (p: Project) => checkProject(p).map((i) => i.code).sort();

test('the sample kitchen is clean', () => {
  assert.deepEqual(checkProject(sampleKitchen()), []);
});

test('run report: exact overrun with the numbers from the real project (4436.4 on 4100)', () => {
  const p = withUnits([
    { shape: 'corner', id: 'c', name: 'ركنة', category: 'base', vertex: 0, legA: 1236.4, legB: 900, depthA: 600, depthB: 600, height: 850, elevation: 0 },
    base('a', 1236.4, 600),
    base('b', 1836.4, 900),
    base('c2', 2736.4, 800),
    base('d', 3536.4, 900),
  ]);
  const report = runReports(p).find((r) => r.wall === 0 && r.layer === 'floor')!;
  assert.equal(report.used, 4436.4);
  assert.equal(report.available, 4100);
  assert.equal(report.overrun, 336.4);
  const issue = checkProject(p).find((i) => i.code === 'RUN_OVERRUN')!;
  assert.match(formatIssue(issue, 'en'), /4436\.4 mm.*4100 mm.*overrun 336\.4 mm/);
  assert.match(formatIssue(issue, 'ar'), /336\.4/);
});

test('free space is reported when the run is short', () => {
  const r = runReports(withUnits([base('a', 0, 900), base('b', 900, 600)]))[0]!;
  assert.equal(r.free, 2600);
  assert.equal(r.overrun, 0);
});

test('overlapping base units are caught with the penetration depth', () => {
  const issues = checkProject(withUnits([base('a', 0, 600), base('b', 500, 600)]));
  const o = issues.find((i) => i.code === 'UNIT_OVERLAP')!;
  assert.equal(o.data.depth, 100);
});

test('units at different heights do not collide (wall unit above base unit)', () => {
  const upper: StraightUnit = { ...base('u', 0, 600), depth: 350, elevation: 1440, height: 800, category: 'wall' };
  assert.deepEqual(codes(withUnits([base('a', 0, 600), upper])), []);
});

test('a tall unit does collide with a wall unit at the same place', () => {
  const tall: StraightUnit = { ...base('t', 0, 600), height: 2100, category: 'tall' };
  const upper: StraightUnit = { ...base('u', 0, 600), depth: 350, elevation: 1440, height: 800, category: 'wall' };
  assert.deepEqual(codes(withUnits([tall, upper])), ['UNIT_OVERLAP']);
});

test('a unit running past the end of its wall', () => {
  const issues = checkProject(withUnits([base('a', 3800, 600)]));
  const o = issues.find((i) => i.code === 'OUT_OF_WALL')!;
  assert.equal(o.data.by, 300);
  assert.ok(!issues.some((i) => i.code === 'OUTSIDE_ROOM'), 'no duplicate report for the same cause');
});

test('door swing hits a base unit in front of the door; doorway blocked by a unit in the opening', () => {
  const door: Opening = { id: 'd', kind: 'door', wall: 1, along: 1400, width: 900, sill: 0, head: 2100, hinge: 'start', swing: 'in' };
  // a unit on the east wall, right in the doorway
  const blocking = base('blk', 1500, 600, { wall: 1 });
  assert.ok(codes(withUnits([blocking], [door])).includes('DOOR_BLOCKED'));
  // a free-standing-looking unit on the north wall far from the door is fine
  assert.deepEqual(codes(withUnits([base('ok', 0, 600)], [door])), []);
  // an appliance deeper than the corridor to the door: put a 900 deep unit on the east wall just below the door
  const hit = base('hit', 2300, 900, { wall: 1, depth: 700 });
  const hits = checkProject(withUnits([hit], [door]));
  assert.ok(!hits.some((i) => i.code === 'DOOR_SWING'), 'unit starts exactly where the door ends: touching is allowed');
  const overlapping = base('hit2', 2000, 900, { wall: 1, depth: 700 });
  assert.ok(checkProject(withUnits([overlapping], [door])).some((i) => i.code === 'DOOR_BLOCKED'));
});

test('door swing collision with a unit that is not in the doorway itself', () => {
  // South wall (wall 2) runs east->west, so along 2700..3600 is world x 1400..500, hinge 'end' = west jamb at x=500.
  // The leaf sweeps a quarter disc (radius 900) around (500, 3600).
  const door: Opening = { id: 'd', kind: 'door', wall: 2, along: 2700, width: 900, sill: 0, head: 2100, hinge: 'end', swing: 'in' };
  // A deep unit on the west wall (world y 2500..3100, x 0..1000): clear of the doorway itself, inside the swing.
  const west = base('west', 500, 600, { wall: 3, depth: 1000 });
  const issues = checkProject(withUnits([west], [door]));
  assert.deepEqual(issues.map((i) => i.code), ['DOOR_SWING']);
  // The same unit moved out of the swing is fine.
  assert.deepEqual(checkProject(withUnits([{ ...west, along: 1500 }], [door])), []);
});

test('wall unit in front of a window is an error; a base unit under the sill is fine', () => {
  const win: Opening = { id: 'w', kind: 'window', wall: 0, along: 1400, width: 1500, sill: 1000, head: 2200 };
  const upper: StraightUnit = { ...base('u', 1500, 600), depth: 350, elevation: 1440, height: 800, category: 'wall' };
  const issue = checkProject(withUnits([upper], [win])).find((i) => i.code === 'UNIT_BLOCKS_WINDOW')!;
  assert.equal(issue.severity, 'error');
  assert.deepEqual(codes(withUnits([base('sink', 1800, 900)], [win])), []);
});

test('opening that does not fit in its wall', () => {
  const win: Opening = { id: 'w', kind: 'window', wall: 0, along: 3800, width: 600, sill: 1000, head: 2200 };
  assert.deepEqual(codes(withUnits([], [win])), ['OPENING_OUT_OF_WALL']);
});

test('doors reduce the available floor run', () => {
  const door: Opening = { id: 'd', kind: 'door', wall: 0, along: 0, width: 900, sill: 0, head: 2100, hinge: 'start', swing: 'in' };
  const r = runReports(withUnits([base('a', 900, 3200)], [door])).find((x) => x.layer === 'floor')!;
  assert.equal(r.available, 3200);
  assert.equal(r.overrun, 0);
});

/**
 * Claim (c), proved on his own kitchen file (20 Dec): the wall report measured with nominal spans only, so
 * wall 2 said «600 free» while the fill refused a unit there because the neighbouring corner unit holds that
 * piece. The report now measures the same way placement does, and these are the numbers it must print.
 */
test('his kitchen: the wall report counts the corner the neighbouring unit holds', () => {
  const p = deserializeProject(readFileSync('test/fixtures/user-kitchen-2400x2100.kcad.json', 'utf8'));
  const floor = (wall: number) => runReports(p).find((r) => r.wall === wall && r.layer === 'floor')!;
  const w1 = floor(0);
  const w2 = floor(1);
  const w3 = floor(2);
  assert.equal(w1.used, 2400);
  assert.equal(w1.free, 0);
  assert.equal(w2.used, 2100);
  assert.equal(w2.free, 0, 'wall 2 is full: the corner is held by the neighbouring unit');
  assert.equal(w2.overrun, 0);
  assert.equal(w3.free, 800);
});

test('his kitchen: clear the units that hold the corner and the same wall reports its space back', () => {
  const p = deserializeProject(readFileSync('test/fixtures/user-kitchen-2400x2100.kcad.json', 'utf8'));
  // What holds wall 2's last 600 mm is the neighbouring wall-3 run plus the corner unit: with both gone the
  // report must give the space back, which is the other half of the proof that it measures the corner.
  const without = {
    ...p,
    units: p.units.filter((u) => u.shape !== 'corner' && !(u.shape === 'straight' && u.wall === 2)),
  };
  const w2 = runReports(without).find((r) => r.wall === 1 && r.layer === 'floor')!;
  assert.equal(w2.used, 1500);
  assert.equal(w2.free, 600);
});

/**
 * Two defects ChatGPT proved from the pasted code (20 Dec, panel round 1). Both were real: a wall with no
 * unit of its own but a neighbour reaching round the corner got no report line at all, and two overlapping
 * units on one wall had their lengths added twice.
 */
test('a wall occupied only by a neighbouring unit still gets a report line', () => {
  const p = withUnits([base('a', 0, 600)]);
  const report = runReports(p).find((r) => r.wall === 3 && r.layer === 'floor');
  assert.ok(report, 'the wall the neighbouring unit reaches into must be reported');
  assert.equal(report!.used, 600);
  assert.equal(report!.free, 3000);
});

test('overlapping units on one wall are counted once in the report', () => {
  const p = withUnits([base('x', 0, 600), base('y', 500, 500)]);
  const report = runReports(p).find((r) => r.wall === 0 && r.layer === 'floor')!;
  assert.equal(report.used, 1000, 'the occupied length is the union, not the sum');
});

/**
 * DeepSeek, panel round 1: a door hanging past the wall end had its full width subtracted from the run here
 * while the fill blocked only the part inside the wall, so the report and the fill disagreed.
 */
test('a door past the wall end cuts only the part that is on the wall', () => {
  // the room in withUnits is 4100 wide: a 1200 door at 3800 hangs 900 past the end, so 300 is on the wall
  const door: Opening = { id: 'd', kind: 'door', wall: 0, along: 3800, width: 1200, sill: 0, head: 2100, hinge: 'start', swing: 'in' };
  const r = runReports(withUnits([base('a', 0, 600)], [door])).find((x) => x.wall === 0 && x.layer === 'floor')!;
  assert.equal(r.doorWidth, 300);
  assert.equal(r.available, 3800);
});

/**
 * Groq, panel round 2: the unit-vs-unit overlap test skipped any pair whose heights met by 1 mm or less, a
 * magic number the rest of the engine does not use (TOL.overlap is 0.5 mm), so a real 0.8 mm intersection
 * passed validation. Proved before the fix: 0.8 mm reported nothing, 2 mm reported UNIT_OVERLAP.
 */
test('a sub-millimetre intersection between two units is still an overlap', () => {
  const a = base('a', 0, 600);
  // base() is 850 high, so a unit starting at 849.2 meets it by 0.8 mm
  const b: StraightUnit = { ...base('b', 0, 600), height: 600, elevation: 849.2 };
  const issues = checkProject(withUnits([a, b]));
  assert.ok(issues.some((i) => i.code === 'UNIT_OVERLAP'), 'a 0.8 mm intersection must be reported');
  const inside: StraightUnit = { ...base('c', 0, 600), height: 600, elevation: 849.8 };
  const tolerated = checkProject(withUnits([a, inside]));
  assert.ok(!tolerated.some((i) => i.code === 'UNIT_OVERLAP'), '0.2 mm is inside the tolerance');
});
