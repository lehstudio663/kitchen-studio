import assert from 'node:assert/strict';
import { test } from 'node:test';
import { STD, WALL_GAP_MM } from '../src/core/standards';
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

test('a new wall unit is placed at 1530, with a 600 gap over the worktop', () => {
  assert.equal(STD.wallElevation, 1530);
  assert.equal(WALL_GAP_MM, 600);
  // 80 plinth + 820 body + 30 stone = 930, and the gap on top of it is his 600.
  assert.equal(80 + 820 + 30 + WALL_GAP_MM, STD.wallElevation);
});

test('the templates put every wall unit at the new elevation', () => {
  for (const kind of ['straight', 'l', 'u', 'galley'] as const) {
    const lab = { base: 'قاعدة', wall: 'علوي', tall: 'طويل', corner: 'ركنة', sink: 'حوض', hob: 'بوتاجاز', hood: 'شفاط', fridge: 'تلاجة', filler: 'فاصل' } as never;
    const p = applyTemplate(kind, createProject({ name: 't', width: 4100, length: 3600 }), lab);
    const uppers = p.units.filter((u) => u.category === 'wall') as StraightUnit[];
    assert.ok(uppers.length > 0, `${kind} has wall units`);
    for (const u of uppers) assert.equal(u.elevation, 1530, `${kind}: ${u.name}`);
  }
  assert.equal(sampleKitchen().units.find((u) => u.id === 'u800')!.elevation, 1530);
});

test('a unit stored at 1440 keeps its own elevation: the number is for new work', () => {
  const old = deserializeProject(readFileSync('test/fixtures/user-kitchen-3000x2400.kcad.json', 'utf8'));
  const uppers = old.units.filter((u) => u.category === 'wall');
  assert.ok(uppers.length > 0, 'his own file has wall units');
  for (const u of uppers) assert.equal(u.elevation, 1440, `${u.name} stays where he put it`);
});
