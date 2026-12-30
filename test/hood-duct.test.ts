import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createProject } from '../src/model/project';
import { applianceParts, hoodDuctTop } from '../src/core/applianceParts';
import { elevationSvg } from '../src/render2d/elevationSvg';
import { cutListRows } from '../src/render2d/cutListSvg';
import type { Project, StraightUnit } from '../src/core/types';

/**
 * «ضيفله مدخنة في العلبة اللي فوقه» — the hood had a chimney that stopped at its own top, which is a stub, not a
 * duct: the kitchen has a box over the hood closed to the ceiling and the smoke has to leave through it.
 *
 * The duct is the hood's own width, it leaves the canopy and runs to the top of the box above the hood (or the
 * ceiling when there is no box), and it is drawn on the elevation, in the 3D and in the section. It is a duct, not a
 * leaf: nothing about it may reach the cut list.
 */

const room = { width: 4100, length: 3600 };
const hood = (over: Partial<StraightUnit> = {}): StraightUnit => ({
  shape: 'straight', id: 'h1', name: 'شفاط', category: 'appliance', wall: 0, along: 1800, width: 900, depth: 500,
  elevation: 1500, height: 600, appliance: 'hood', hoodKind: 'wall', ...over,
} as StraightUnit);

const withBox = (over: Partial<StraightUnit> = {}): Project => {
  const p = createProject({ name: 'duct', ...room, ceilingHeight: 2700 });
  const box: StraightUnit = {
    shape: 'straight', id: 'u1', name: 'علوي فوق الشفاط', category: 'wall', wall: 0, along: 1800, width: 900,
    depth: 380, elevation: 2100, height: 600,
  } as StraightUnit;
  return { ...p, units: [hood(over), box] };
};

test('the duct runs from the canopy to the top of the box above the hood', () => {
  const p = withBox();
  const h = p.units[0] as StraightUnit;
  assert.equal(hoodDuctTop(p, h), 2700, 'the box above is closed to the ceiling');
  const duct = applianceParts(p, h).find((b) => b.cue === 'chimney');
  assert.ok(duct, 'the 3D carries a chimney');
  assert.equal(duct!.z0, 1560, 'it starts at the canopy top, 60 mm over the unit floor');
  assert.equal(duct!.z1, 2700, 'and it reaches the top of the box');
  // A real chimney is 250-300 mm: at the hood's full 900 it was a grey slab standing over the hob in a 2.4 m room.
  const xs = duct!.points.map((q) => q.x);
  const w = Math.max(...xs) - Math.min(...xs);
  assert.ok(Math.abs(w - 300) < 1, `the duct is a chimney, not the hood's width (${w.toFixed(0)} mm)`);
});

test('with no box over the hood the duct goes to the ceiling', () => {
  const p = { ...createProject({ name: 'duct', ...room, ceilingHeight: 2700 }), units: [hood()] };
  assert.equal(hoodDuctTop(p, p.units[0] as StraightUnit), 2700);
});

test('the elevation draws the duct, at the same numbers', () => {
  const p = withBox();
  const svg = elevationSvg(p, 0, { fontScale: 2 });
  const m = /<rect[^>]*data-kind="hood-duct"[^>]*>/.exec(svg);
  assert.ok(m, 'the duct is on the wall elevation');
  assert.match(m![0], /data-top="2700"/);
  assert.match(m![0], /data-w="900"/);
});

test('«الشفاط السحاب» pulls down instead and has no duct', () => {
  const p = withBox({ hoodKind: 'ceiling' });
  const h = p.units[0] as StraightUnit;
  assert.equal(applianceParts(p, h).find((b) => b.cue === 'chimney'), undefined, 'no chimney');
  assert.doesNotMatch(elevationSvg(p, 0, { fontScale: 2 }), /data-kind="hood-duct"/);
});

test('a duct is not a leaf: it never reaches the cut list', () => {
  const p = withBox();
  const rows = cutListRows(p);
  assert.equal(rows.filter((r) => r.units.includes('شفاط')).length, 0, 'the hood cuts nothing');
  // The box over it is a cabinet and does cut, so the test is about the hood, not about the word in a name.
  assert.ok(rows.some((r) => r.units.includes('علوي فوق الشفاط')), 'the box above the hood is still cut');
  assert.equal(rows.filter((r) => r.bar === 'بروفايل').length, 0);
});
