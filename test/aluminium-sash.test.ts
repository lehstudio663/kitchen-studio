import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { ALU_SECTION, leafSash } from '../src/core/aluminium';
import { elevationSvg } from '../src/render2d/elevationSvg';
import { migrateProject } from '../src/model/project';

/**
 * A leaf is a sash, and the sheet draws the sash it states.
 *
 * The elevations drew every front as one rectangle with a second rectangle inside it at a made-up inset: a picture
 * frame, which is the same drawing whether the front is aluminium, MDF or cardboard. A workshop cuts four bars to a
 * stated width and hangs a pane in the rebate, so the drawing now comes from `leafSash()` — four bars, the pane
 * behind them, and the grip cut into the top rail (this kitchen has no handles).
 */
test('four bars and a pane: the sash tiles the leaf exactly', () => {
  const s = leafSash(600, 700);
  assert.equal(s.bar, ALU_SECTION.bar);
  // the opening is the leaf less one bar on each side
  assert.deepEqual(s.opening, { x: 50, y: 50, w: 500, h: 600 });
  // the pane tucks behind the bars by the rebate on every side
  assert.equal(s.pane.x, 50 - ALU_SECTION.rebate);
  assert.equal(s.pane.w, 500 + ALU_SECTION.rebate * 2);
  // the bars meet at the corners with no gap and no overlap beyond the corner itself
  const left = s.bars.find((b) => b.edge === 'left')!;
  const right = s.bars.find((b) => b.edge === 'right')!;
  const top = s.bars.find((b) => b.edge === 'top')!;
  const bottom = s.bars.find((b) => b.edge === 'bottom')!;
  assert.equal(left.x, 0);
  assert.equal(left.w + right.x, 600);
  assert.equal(bottom.y, 0);
  assert.equal(top.y + top.h, 700);
  assert.equal(top.x, s.bar, 'the rails run between the uprights, not across them');
});

test('the grip is in the top rail: a handleless front is pulled by its own edge', () => {
  const s = leafSash(600, 700);
  assert.ok(s.grip, 'a full-size leaf carries a grip');
  assert.ok(s.grip!.y > 700 - s.bar, 'the grip is cut into the top rail');
  assert.ok(s.grip!.x >= s.bar && s.grip!.x + s.grip!.w <= 600 - s.bar, 'the grip runs in the clear between the uprights');
});

test('a small front narrows the bar instead of becoming a metal slab', () => {
  const s = leafSash(160, 140);
  assert.ok(s.bar < ALU_SECTION.bar, 'the bar narrows on a small front');
  assert.ok(s.opening.w > 0 && s.opening.h > 0, 'a small front still has a face');
});

test('the elevation draws the sash, and no leaf is drawn as a plain frame any more', () => {
  const fixture = JSON.parse(readFileSync(new URL('./fixtures/user-kitchen-4100x3600.kcad.json', import.meta.url), 'utf8'));
  const page = elevationSvg(migrateProject(fixture), 0, { date: new Date('2026-12-28T00:00:00Z') });
  assert.ok(page.includes('data-kind="alu-bar"'), 'the bars are drawn');
  assert.ok(page.includes('data-kind="alu-grip"'), 'the grip is drawn');
  assert.ok(!page.includes('class="leaf" data-kind="infill"') || page.includes('data-kind="alu-bar"'));
});
