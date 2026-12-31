import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { separatorsSvg } from '../src/render2d/separatorsSvg';
import { legendSvg } from '../src/render2d/legendSvg';
import { doorScheduleSvg } from '../src/render2d/doorScheduleSvg';
import { SEPARATOR_MM } from '../src/model/commands';
import { FRONT_GAP } from '../src/core/frontMath';
import { fmtMm } from '../src/core/format';
import type { Project } from '../src/core/types';

/**
 * Numbers printed on a sheet that were written as literals next to the constant that decides them.
 *
 * «فاصل ٢٠ مم» on the key, «الفاصل الأمامي 2.5 مم» under the door schedule, «زجاج ٤ مم» in a callout: each one was
 * correct the day it was typed and each one is a lie the moment the thing it describes changes. The sheet reads the
 * constant now. These tests hold the page against the constant, and - the part that matters - against the VALUE in the
 * model, so a page that agrees with a constant nobody changed still has to agree with what is drawn.
 */

/** The sheet wraps Latin and digit runs in isolates; they are invisible in print and must not break a match. */
const plain = (s: string): string => s.replace(/[\u2066-\u2069]/g, '');

const reference = (): Project => {
  const raw = JSON.parse(readFileSync(new URL('./fixtures/user-kitchen-4100x3600.kcad.json', import.meta.url), 'utf8'));
  return raw.project ?? raw;
};

test('the key names the thickness a separator is added at, from the constant', () => {
  const svg = plain(legendSvg(reference()));
  assert.ok(svg.includes(`فاصل ${fmtMm(SEPARATOR_MM)} مم`), 'the key does not print the separator thickness');
  // And not the old literal as a separate claim: a key saying 20 while the constant says 40 is the defect.
  const m = /فاصل\s+([\d.]+)\s+مم/.exec(svg);
  assert.ok(m, 'no separator thickness on the key at all');
  assert.equal(Number(m[1]), SEPARATOR_MM);
});

test('the separators page states one thickness when it has one, and no number when it has several', () => {
  const p = reference();
  const panel = (id: string, width: number): never => ({
    shape: 'straight', id, name: `فاصل ${id}`, category: 'base', panel: true, wall: 0, along: 100, width, depth: 580, height: 850, elevation: 0,
  } as never);
  // The kitchen's own separators are dropped first: they are one thickness of their own, and a page that already has
  // two thicknesses on it can never be the «one thickness» case.
  const bare = p.units.filter((u) => !u.panel);
  const one = { ...p, units: [...bare, panel('sep-a', 30)] };
  const many = { ...p, units: [...bare, panel('sep-b', 30), panel('sep-c', 45)] };
  const oneSvg = plain(separatorsSvg(one) ?? '');
  assert.ok(oneSvg, 'no separators page for a project with a separator');
  assert.ok(oneSvg!.includes(`الفاصل لوح ${fmtMm(30)} مم`), 'one thickness on the page and it is not printed');
  const manySvg = plain(separatorsSvg(many) ?? '');
  assert.ok(manySvg, 'no separators page for a project with two thicknesses');
  assert.ok(!/الفاصل لوح [\d.]+ مم/.test(manySvg!), 'the page states a single thickness while the rows disagree');
  assert.ok(manySvg!.includes('التفصيل في الجدول'), 'the page is silent without sending the reader to the table');
});

test('the door schedule prints the reveal the arithmetic uses', () => {
  const svg = plain(doorScheduleSvg(reference()) ?? '');
  assert.ok(svg, 'the reference kitchen has no door schedule');
  assert.ok(svg!.includes(`الفاصل الأمامي ${fmtMm(FRONT_GAP)} مم`), 'the reveal on the page is not the one the fronts are laid out with');
  const m = /الفاصل الأمامي\s+([\d.]+)\s+مم/.exec(svg!);
  assert.ok(m, 'no reveal on the schedule at all');
  assert.equal(Number(m[1]), FRONT_GAP);
});
