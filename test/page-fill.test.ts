import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fillShare, paperFor, PAGE } from '../src/render2d/pageFill';
import { unitDetailSvg } from '../src/render2d/unitDetailSvg';
import type { Project } from '../src/core/types';

test('the paper takes the drawing\'s orientation', () => {
  assert.deepEqual(paperFor({ w: 2400, h: 800 }), { w: PAGE.long, h: PAGE.short }, 'a wide drawing gets the landscape sheet');
  assert.deepEqual(paperFor({ w: 800, h: 2400 }), { w: PAGE.short, h: PAGE.long }, 'a tall drawing gets the portrait sheet');
  // and a drawing that is square to within a millimetre is not pushed onto the wrong sheet by one comparison
  assert.deepEqual(paperFor({ w: 2086, h: 2080 }), { w: PAGE.short, h: PAGE.long });
});

test('a drawing whose shape matches the paper fills most of it', () => {
  // A4 landscape's own proportions inside the frame's box: the ceiling on any page.
  const paper = { w: PAGE.long, h: PAGE.short };
  const avail = { w: paper.w - PAGE.pad, h: paper.h - PAGE.pad - PAGE.head - PAGE.foot };
  const fill = fillShare({ w: avail.w, h: avail.h });
  assert.ok(fill > 0.69, `the best any page can do is ${(fill * 100).toFixed(1)}%`);
  // A square drawing lands just over half the paper: the frame's heading and footer bands are what it loses.
  const square = fillShare({ w: 2000, h: 2000 });
  assert.ok(square > 0.55 && square < 0.60, `a square fills ${(square * 100).toFixed(1)}%`);
});

test('every detail page is fitted on the paper it actually gets', () => {
  // No page may be laid out for the wrong orientation: the share is measured with the paper the drawing's own shape picks.
  for (const f of readdirSync('test/fixtures').filter((x) => x.endsWith('.kcad.json'))) {
    const p = JSON.parse(readFileSync(join('test/fixtures', f), 'utf8')) as Project;
    for (const u of p.units) {
      const svg = unitDetailSvg(p, u.id);
      if (!svg) continue;
      const vb = /viewBox="(-?[\d.]+) (-?[\d.]+) ([\d.]+) ([\d.]+)"/.exec(svg)!;
      const fill = fillShare({ w: Number(vb[3]), h: Number(vb[4]) });
      assert.ok(fill > 0.35, `${f} ${u.id}: a detail page filling ${(fill * 100).toFixed(0)}% of its paper`);
    }
  }
});
