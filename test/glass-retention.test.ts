import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cutListPages, cutListRows } from '../src/render2d/cutListSvg';
import { migrateProject } from '../src/model/project';
import type { Project } from '../src/core/types';

/**
 * `glassRetention` decides two things at once — the bead rows on the cut list and the order the leaf is assembled in —
 * and nothing guarded it: `glass-thickness.test.ts` was repaired in the same patch (it was finding the glass page by a
 * word the list's head now prints on every page), but its subject is the pane's thickness, not how the pane is held.
 * This is the guard: the closed default says on the paper that the bead is not counted, and the press bead puts four
 * pieces per glass leaf on it.
 */
const base = (): Project => migrateProject(JSON.parse(readFileSync(join(process.cwd(), 'test', 'fixtures', 'user-kitchen-4100x3600.kcad.json'), 'utf8'))) as Project;
const withRetention = (p: Project, glassRetention: 'none' | 'pressBead'): Project => ({ ...p, settings: { ...(p.settings ?? { windowClearance: 0, minUnitWidth: 200 }), glassRetention } });
/** The head of the list is bidi-processed before it is drawn: the words are there, the isolates are in between. */
const plain = (x: string): string => x.replace(/[\u2066-\u2069]/g, '');
const beadPieces = (p: Project): number => cutListRows(p).filter((r) => r.bar === 'بروفايل').reduce((a, r) => a + r.count, 0);
const glassPanes = (p: Project): number => cutListRows(p).filter((r) => r.bar === 'زجاج').reduce((a, r) => a + r.count, 0);

test('the closed default puts no bead on the list, and says so on the paper', () => {
  const p = withRetention(base(), 'none');
  assert.equal(beadPieces(p), 0, 'a groove and rubber carry no bead pieces');
  const pages = plain(cutListPages(p).join(''));
  assert.match(pages, /التلبيسة: غير محسوبة/, 'the list says the bead is not counted');
});

test('a press bead puts four pieces per glass leaf on the list, and drops the warning', () => {
  const p = withRetention(base(), 'pressBead');
  const panes = glassPanes(p);
  assert.ok(panes > 0, 'the fixture has glass panes');
  assert.equal(beadPieces(p), panes * 4, `four pieces per pane: ${beadPieces(p)} for ${panes} panes`);
  const pages = plain(cutListPages(p).join(''));
  assert.doesNotMatch(pages, /التلبيسة: غير محسوبة/, 'nothing is missing when the bead is counted');
  assert.match(pages, /التلبيسة: محسوبة/, 'and the list says it counted it');
});

test('the default is the closed one', () => {
  assert.equal(base().settings?.glassRetention ?? 'none', 'none');
});
