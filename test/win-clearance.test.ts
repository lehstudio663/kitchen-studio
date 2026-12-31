import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { preflight } from '../src/core/preflight';
import { elevationSvg } from '../src/render2d/elevationSvg';
import { fitPage, setOverrideNote } from '../src/export/sheet';
import type { Project } from '../src/core/types';

/**
 * The window clearance: the designer asks for 250, the drawing measures 50, and the paper printed «خلوص 50» alone.
 *
 * Two faults, one cause. The label tried three wordings and printed the shortest that fit - the bare gap - with no
 * hint that something larger was asked for; and no rule in the check list mentioned a window at all, so nothing else
 * on the sheet said it either. A workshop reading 50 builds the kitchen nobody designed.
 */

const reference = (): Project => {
  const raw = JSON.parse(readFileSync(new URL('./fixtures/user-kitchen-4100x3600.kcad.json', import.meta.url), 'utf8'));
  return raw.project ?? raw;
};

/** The reference kitchen with a tall cabinet standing `gap` mm to the right of its window. */
function withUnitBesideWindow(gap: number, want = 250): Project {
  const p = reference();
  const win = p.openings.find((o) => o.kind === 'window');
  assert.ok(win, 'the fixture has no window');
  const unit = {
    shape: 'straight', id: 'win-test', name: 'علوي جنب الشباك', category: 'wall', wall: win.wall,
    along: win.along + win.width + gap, width: 400, depth: 350, height: 700,
    elevation: win.sill + 100,
  } as never;
  // The kitchen's own units in the window's height band are cleared first: this fixture already has one standing 50 mm
  // from its window, which is the defect this rule exists for - a test that only ADDS a unit would measure that one.
  const kept = p.units.filter((u) => !(u.shape === 'straight' && u.wall === win.wall
    && u.elevation < win.head && u.elevation + u.height > win.sill));
  return { ...p, settings: { ...(p.settings ?? {}), windowClearance: want }, units: [...kept, unit] } as Project;
}

const rule25 = (p: Project) => preflight(p).find((r) => r.rule === 25);

test('a clearance short of what he asked for is a failed rule, and it says both numbers', () => {
  const r = rule25(withUnitBesideWindow(50));
  assert.ok(r, 'no rule 25 on the check list at all');
  assert.equal(r!.status, 'fail', 'a 50 mm reveal against a 250 mm requirement passed');
  assert.match(r!.messageAr, /المطلوب 250/, `the failure does not say what was asked for: ${r!.messageAr}`);
  assert.match(r!.messageAr, /خلوص 50/, `the failure does not say what is there: ${r!.messageAr}`);
});

test('a clearance that meets the requirement passes, and no requirement is «not available» not a failure', () => {
  assert.equal(rule25(withUnitBesideWindow(300))!.status, 'pass', 'a 300 mm reveal against 250 failed');
  const none = { ...reference(), settings: { ...(reference().settings ?? {}), windowClearance: 0 } } as Project;
  assert.equal(rule25(none)!.status, 'nodata', 'a project with no requirement asked for one');
});

test('the requirement never leaves the page: «المطلوب» is on the drawing or in its schedule', () => {
  const p = withUnitBesideWindow(50);
  const win = p.openings.find((o) => o.kind === 'window')!;
  const svg = elevationSvg(p, win.wall);
  assert.ok(svg, 'no elevation for the window wall');
  // The three wordings are tried longest first and the shortest is printed when none of the long ones has bare wall
  // to stand on. Whichever one printed, the number that was ASKED FOR has to be somewhere on the page.
  assert.match(svg!, /المطلوب 250/, 'the page prints the measured gap and drops the requirement');
});

test('an export past a blocking rule carries its mark on every page', async () => {
  const page = await fitPage('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 700"><text x="10" y="40" font-size="20">x</text></svg>', 'صفحة تجربة');
  assert.ok(!page.includes('override-mark'), 'a clean export carries the override mark');
  setOverrideNote('⚠ صُدِّر بقاعدة متجاوزة: 6');
  const marked = await fitPage('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 700"><text x="10" y="40" font-size="20">x</text></svg>', 'صفحة تجربة');
  setOverrideNote('');
  assert.ok(marked.includes('data-kind="override-mark"'), 'an overridden export prints a page with no mark on it');
  assert.match(marked, /صُدِّر بقاعدة متجاوزة/);
  assert.match(marked, /6/, 'the mark does not name the rule that was overridden');
});
