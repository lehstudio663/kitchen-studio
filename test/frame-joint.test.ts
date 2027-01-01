import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CUT_END_BUTT, CUT_END_MITRE, cutRows, leafSash, ALU_SECTION } from '../src/core/aluminium';
import { DEFAULT_SETTINGS } from '../src/core/types';
import { createProject } from '../src/model/project';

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
