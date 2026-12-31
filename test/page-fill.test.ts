import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fillShare, paperFor, PAGE } from '../src/render2d/pageFill';
import { unitDetailSvg } from '../src/render2d/unitDetailSvg';
import type { Project } from '../src/core/types';

test('every page is landscape, whatever the drawing\'s shape', () => {
  // One orientation for the whole file: a sheet that turns over every other page is a sheet a joiner turns over in his
  // hands. The gate found 16 portrait pages among 60 and the owner refused the mix.
  const landscape = { w: PAGE.long, h: PAGE.short };
  assert.deepEqual(paperFor({ w: 2400, h: 800 }), landscape);
  assert.deepEqual(paperFor({ w: 800, h: 2400 }), landscape);
  assert.deepEqual(paperFor({ w: 2000, h: 2000 }), landscape);
});

test('a drawing whose shape matches the paper fills most of it', () => {
  const paper = { w: PAGE.long, h: PAGE.short };
  const avail = { w: paper.w - PAGE.pad * 2, h: paper.h - PAGE.pad - PAGE.head - PAGE.foot };
  const fill = fillShare({ w: avail.w, h: avail.h });
  assert.ok(fill > 0.75, `the best any page can do is ${(fill * 100).toFixed(1)}%`);
  // A tall drawing on the landscape sheet leaves paper empty, and that is accepted: the fill is a soft goal now.
  assert.ok(fillShare({ w: 800, h: 2400 }) < 0.35);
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
