import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { storageOf, totalLitres } from '../src/core/storage';
import { preflight } from '../src/core/preflight';
import { deserializeProject, createProject } from '../src/model/project';
import type { Project, StraightUnit } from '../src/core/types';

/**
 * «سعة التخزين: لتر لكل درج/خزانة + إجمالي» — the inside of the cabinet: its clear width less a board at each end, its
 * inner depth, and each compartment's clear height. Measured on the compartment's own width, never the unit's: a 600 base
 * with two doors is two 264-wide compartments, not two full cabinets.
 */

const base = (id: string, width: number, doors: number): StraightUnit => ({
  shape: 'straight', id, name: id, category: 'base', wall: 0, along: 0, width, depth: 600, height: 850, elevation: 0, doors, leaves: doors,
});

const p = (units: StraightUnit[]): Project => ({ ...createProject({ name: 't', width: 4100, length: 3600 }), units });

test('a 600 base with two doors holds its two compartments, not two cabinets', () => {
  const rows = storageOf(p([base('a', 600, 2)]));
  assert.equal(rows.length, 1);
  assert.equal(rows[0]!.parts.length, 2, 'two compartments');
  // 264 × 582 × 778 mm each, about 119 L, so the unit lands near 240 L — not the 460 L a whole-unit width gave.
  assert.ok(rows[0]!.litres > 200 && rows[0]!.litres < 280, `got ${rows[0]!.litres} L`);
});

test('the total is the sum, and the rule reports it', () => {
  const two = p([base('a', 600, 2), base('b', 900, 2)]);
  assert.equal(totalLitres(two), storageOf(two).reduce((s, r) => s + r.litres, 0));
  const r = preflight(two).find((x) => x.rule === 13)!;
  assert.equal(r.status, 'pass');
  assert.match(r.messageAr, /لتر/);
});

test('his own kitchen has a real number', () => {
  const k = deserializeProject(readFileSync('test/fixtures/grey-matt.kcad.json', 'utf8'));
  const total = totalLitres(k);
  assert.ok(total > 1000, `a 20 unit kitchen holds more than a wardrobe: ${total} L`);
  assert.ok(total < 12000, `and less than a warehouse: ${total} L`);
});
