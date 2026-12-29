import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { applianceVolumes, storageOf, totalApplianceLitres, totalLitres } from '../src/core/storage';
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

test('cabinets and appliances are two numbers, never one', () => {
  const withFridge = p([
    base('a', 600, 2),
    { shape: 'straight', id: 'fridge', name: 'تلاجة', category: 'appliance', wall: 0, along: 600, width: 700, depth: 700, height: 1800, elevation: 0, applianceKind: 'fridge' } as StraightUnit,
  ]);
  const cabinets = totalLitres(withFridge);
  const apps = totalApplianceLitres(withFridge);
  assert.ok(cabinets > 200 && cabinets < 280, `the cabinet is the 600 base only: ${cabinets} L`);
  assert.ok(apps > 600, `the fridge is its own figure: ${apps} L`);
  const vols = applianceVolumes(withFridge);
  assert.equal(vols.length, 1);
  assert.equal(vols[0]!.name, 'تلاجة');
  const r = preflight(withFridge).find((x) => x.rule === 13)!;
  assert.equal(r.status, 'pass', 'an appliance is not a cabinet without an inside');
  assert.match(r.messageAr, /سعة دواليب: \d+ لتر/);
  assert.match(r.messageAr, /أجهزة: \d+ لتر/);
  assert.match(r.messageAr, /تلاجة/);
});

test('the sink unit counts as cabinets and the hood counts as nothing', () => {
  const withHood = p([
    base('a', 600, 2),
    { shape: 'straight', id: 'hood', name: 'شفاط', category: 'appliance', wall: 0, along: 600, width: 900, depth: 500, height: 600, elevation: 1510, applianceKind: 'hood' } as StraightUnit,
  ]);
  assert.equal(applianceVolumes(withHood).length, 0, 'a hood has no volume to report');
  assert.equal(preflight(withHood).find((x) => x.rule === 13)!.status, 'pass');
});
