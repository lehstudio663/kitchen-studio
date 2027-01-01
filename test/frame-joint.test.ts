import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CUT_END_BUTT, CUT_END_MITRE, cutRows, leafSash, ALU_SECTION } from '../src/core/aluminium';
import { DEFAULT_SETTINGS } from '../src/core/types';
import { createProject, migrateProject } from '../src/model/project';
import { cutListPages } from '../src/render2d/cutListSvg';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Project } from '../src/core/types';

/**
 * «العارضة كانت بتتحسب ناقصة ١٠٠ مم» — a mitred rail runs the leaf's full width and meets the upright in the corner; a
 * butted rail sits between the uprights and is a bar short at each end. The app cut every rail as butted while the trade
 * mitres, which is 13.70 m of bar across the owner's kitchen (138 rails), and the sheet said nothing about it.
 */
const rows = (joint: 'mitre45' | 'butt90') => cutRows(296, 815, 'x', ALU_SECTION, 'glass', 4, joint);
const railOf = (joint: 'mitre45' | 'butt90') => rows(joint).find((r) => r.bar === 'عارضة')!;
const paneOf = (joint: 'mitre45' | 'butt90') => rows(joint).find((r) => r.bar === 'زجاج')!;

test('a mitred rail is the leaf width; a butted rail is a bar short at each end', () => {
  const bar = leafSash(296, 815, ALU_SECTION).bar;
  assert.equal(railOf('mitre45').lengthMm, 296, 'mitred: the rail meets the upright in the corner');
  assert.equal(railOf('butt90').lengthMm, Math.round(296 - bar * 2), 'butted: it sits between the uprights');
  assert.ok(railOf('mitre45').lengthMm > railOf('butt90').lengthMm);
});

test('the cut type is printed as a word on both pieces', () => {
  assert.equal(railOf('mitre45').endCut, CUT_END_MITRE);
  assert.equal(railOf('butt90').endCut, CUT_END_BUTT);
  assert.match(CUT_END_MITRE, /٤٥/);
  assert.match(CUT_END_BUTT, /٩٠/);
});

test('the infill does not change with the joint', () => {
  // The pane is cut to the rebate, not to the rail: if a joint moved the glass, two things would be tangled.
  assert.deepEqual(
    { w: paneOf('mitre45').widthMm, h: paneOf('mitre45').lengthMm },
    { w: paneOf('butt90').widthMm, h: paneOf('butt90').lengthMm },
  );
});

test('a new project mitres, and the choice is saved with it', () => {
  assert.equal(DEFAULT_SETTINGS.frameJoint, 'mitre45');
  assert.equal(createProject({ name: 't', width: 3000, length: 2400 }).settings?.frameJoint, 'mitre45');
});

test('a glass pane is cut under the opening by the clearance; a board is not', () => {
  const glass = cutRows(600, 720, 'x', ALU_SECTION, 'glass', 4, 'mitre45', 2).find((r) => r.bar === 'زجاج')!;
  const board = cutRows(600, 720, 'x', ALU_SECTION, 'panel', 18, 'mitre45', 2).find((r) => r.bar === 'بانل')!;
  const bare = cutRows(600, 720, 'x', ALU_SECTION, 'glass', 4, 'mitre45', 0).find((r) => r.bar === 'زجاج')!;
  // Two millimetres PER EDGE: four off each dimension.
  assert.equal(bare.widthMm! - glass.widthMm!, 4, 'two millimetres off each of the two edges, across');
  assert.equal(bare.lengthMm - glass.lengthMm, 4, 'and two off each edge, up');
  assert.equal(glass.clearanceMm, 2, 'the row carries the clearance the sheet prints');
  assert.equal(board.clearanceMm, undefined, 'a board takes no clearance');
  assert.equal(glass.lengthMm, cutRows(600, 720, 'x', ALU_SECTION, 'glass', 4, 'butt90', 2).find((r) => r.bar === 'زجاج')!.lengthMm, 'the joint does not move the pane');
});

test('the head of the cut list states the convention it cut to', () => {
  const base = migrateProject(JSON.parse(readFileSync(join(process.cwd(), 'test', 'fixtures', 'user-kitchen-4100x3600.kcad.json'), 'utf8'))) as Project;
  const mitre = cutListPages({ ...base, settings: { ...(base.settings ?? { windowClearance: 0, minUnitWidth: 200 }), frameJoint: 'mitre45', glassClearancePerEdgeMm: 2 } }).join('');
  const butt = cutListPages({ ...base, settings: { ...(base.settings ?? { windowClearance: 0, minUnitWidth: 200 }), frameJoint: 'butt90', glassClearancePerEdgeMm: 2 } }).join('');
  // The line is bidi-processed before it is drawn, so the Latin word and the figure may swap places: the test asks
  // that both are there, not that they are adjacent.
  const plain = (x: string): string => x.replace(/[\u2066-\u2069]/g, '');
  const m = plain(mitre);
  const b = plain(butt);
  assert.match(m, /تجميع الإطارات/);
  assert.match(m, /mitre/);
  assert.match(m, /٤٥/);
  assert.match(b, /connector/);
  assert.match(b, /٩٠/);
  assert.match(m, /الأطوال من الطرف للطرف/);
  assert.match(m, /خلوص/);
});
