import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HOOD_ELEVATION, STD, WALL_GAP_MM } from '../src/core/standards';
import { applyTemplate } from '../src/model/templates';
import { createProject } from '../src/model/project';
import { sampleKitchen } from '../src/model/sample';
import { deserializeProject } from '../src/model/project';
import { readFileSync } from 'node:fs';
import type { StraightUnit } from '../src/core/types';

/**
 * «فراغ العلوي ٦٠ سم» — his ruling of 29 Dec 2026. The worktop top is 930 (80 plinth + 820 body + 30 stone), and 930 plus
 * 600 is 1530. One number in standards.ts; every placement and every check reads it from there, and no stored unit moves.
 */

test('a new wall unit is placed at 1500, with a 570 gap over the worktop', () => {
  assert.equal(STD.wallElevation, 1500);
  assert.equal(WALL_GAP_MM, 570);
  // 80 plinth + 820 body + 30 stone = 930, and the clear gap on top of it is his 570.
  assert.equal(80 + 820 + 30 + WALL_GAP_MM, STD.wallElevation);
  // The hood is its own fitting: ten millimetres above the uppers, not derived from them.
  assert.equal(HOOD_ELEVATION, 1510);
  assert.equal(HOOD_ELEVATION - STD.wallElevation, 10);
});

test('the templates put every wall unit at the new elevation', () => {
  for (const kind of ['straight', 'l', 'u', 'galley'] as const) {
    const lab = { base: 'قاعدة', wall: 'علوي', tall: 'طويل', corner: 'ركنة', sink: 'حوض', hob: 'بوتاجاز', hood: 'شفاط', fridge: 'تلاجة', filler: 'فاصل' } as never;
    const p = applyTemplate(kind, createProject({ name: 't', width: 4100, length: 3600 }), lab);
    const uppers = p.units.filter((u) => u.category === 'wall') as StraightUnit[];
    assert.ok(uppers.length > 0, `${kind} has wall units`);
    for (const u of uppers) assert.equal(u.elevation, 1500, `${kind}: ${u.name}`);
  }
  assert.equal(sampleKitchen().units.find((u) => u.id === 'u800')!.elevation, 1500);
});

test('a unit stored at 1440 keeps its own elevation: the number is for new work', () => {
  const old = deserializeProject(readFileSync('test/fixtures/user-kitchen-3000x2400.kcad.json', 'utf8'));
  const uppers = old.units.filter((u) => u.category === 'wall');
  assert.ok(uppers.length > 0, 'his own file has wall units');
  for (const u of uppers) assert.equal(u.elevation, 1440, `${u.name} stays where he put it`);
});
