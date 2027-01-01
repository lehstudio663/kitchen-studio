import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { preflight } from '../src/core/preflight';
import { deserializeProject, createProject } from '../src/model/project';
import type { Project, StraightUnit } from '../src/core/types';

/**
 * «كل جهاز ليه فاصل ٢ سم على جنبيه» — an appliance dropped between two cabinets with no filler has no room for its door,
 * its own side panel or the run's line; the workshop adds one on site and the drawing is short of a part. A side that ends
 * at the wall or at the end of the run needs none.
 */

const unit = (id: string, along: number, width: number, extra: Partial<StraightUnit> = {}): StraightUnit => ({
  shape: 'straight', id, name: id, category: 'base', wall: 0, along, width, depth: 600, height: 850, elevation: 0, ...extra,
});

const filler = (along: number): StraightUnit => unit(`f${along}`, along, 20, { panel: true, name: 'فاصل', height: 850 });

const withUnits = (units: StraightUnit[]): Project => ({ ...createProject({ name: 't', width: 4100, length: 3600 }), units });

const rule6 = (p: Project) => preflight(p).find((r) => r.rule === 6)!;

test('a cooker between two cabinets with no filler fails, and one 20 mm filler on each side passes', () => {
  const bare = withUnits([unit('a', 0, 900), unit('cooker', 900, 600, { name: 'بوتاجاز', applianceKind: 'cooker' }), unit('b', 1500, 900)]);
  const bad = rule6(bare);
  assert.equal(bad.status, 'fail');
  assert.match(bad.messageAr, /بوتاجاز/);
  // The message says what to do («ضيف فاصل ٢٠ مم على جنب اليمين»), not just that a check failed (owner, 1 Jan).
  assert.match(bad.messageAr, /ضيف فاصل ٢٠ مم على جنب/);
  const filled = withUnits([
    unit('a', 0, 900), filler(900), unit('cooker', 920, 600, { name: 'بوتاجاز', applianceKind: 'cooker' }), filler(1520), unit('b', 1540, 900),
  ]);
  assert.equal(rule6(filled).status, 'pass');
});

test('an appliance at the end of the run needs no filler on that side', () => {
  const p = withUnits([unit('cooker', 0, 600, { name: 'بوتاجاز', applianceKind: 'cooker' }), filler(600), unit('b', 620, 900)]);
  assert.equal(rule6(p).status, 'pass', 'the left side is the end of the wall');
});

test('his own kitchen already carries its fillers', () => {
  const p = deserializeProject(readFileSync('test/fixtures/grey-matt.kcad.json', 'utf8'));
  assert.equal(rule6(p).status, 'pass', 'the cooker and the washer have their 20 mm fillers');
});
