import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { unitDetailSvg } from '../src/render2d/unitDetailSvg';
import { fitPage } from '../src/export/sheet';
import type { Project } from '../src/core/types';

/**
 * A label names a thing from outside the drawing, never on top of it.
 *
 * «زجاج ٤ مم» sat inside the section, 2 mm above the bottom panel on 16 pages: a number that close to a board edge reads
 * as a size for the board, and the gate saw text drawn through a line. The rule is the same for every label: it lives
 * outside the unit's body, a clear 8 mm from its edge, with a leader to the thing it names. 8 mm is the number the owner
 * gave; it is also what a workshop needs to read a figure without a rule.
 */
const CLEAR_MM = 8; // on the PAPER: the number the owner gave, and the one the gate measures

const attr = (tag: string, name: string): number | null => {
  const m = new RegExp(`\\s${name}="(-?[\\d.]+)"`).exec(tag);
  return m ? Number(m[1]) : null;
};

function section(svg: string): { x: number; y: number; w: number; h: number; bottomPanelY: number | null } | null {
  const m = /<rect[^>]*data-kind="detail-section"[^>]*>/.exec(svg);
  if (!m) return null;
  const x = attr(m[0], 'x'), y = attr(m[0], 'y'), w = attr(m[0], 'width'), h = attr(m[0], 'height');
  if (x === null || y === null || w === null || h === null) return null;
  const bp = /<rect[^>]*data-kind="detail-bottom-panel"[^>]*>/.exec(svg);
  return { x, y, w, h, bottomPanelY: bp ? attr(bp[0], 'y') : null };
}

test('no label is drawn inside the unit body, and every label is 8 mm clear of it', async () => {
  const dir = new URL('./fixtures/', import.meta.url);
  const seen: string[] = [];
  for (const f of readdirSync(dir).filter((n) => n.endsWith('.kcad.json'))) {
    const p = JSON.parse(readFileSync(join(dir.pathname, f), 'utf8')) as Project;
    for (const u of p.units) {
      const svg = unitDetailSvg(p, u.id);
      if (!svg) continue;
      const sec = section(svg);
      if (!sec) continue;
      // Measured on the PLACED page, not on the drawing's own claim about itself: the sheet transforms the drawing by
      // `scale(k)`, and a millimetre of paper is 10/k drawing units. Reading `data-scale` here passed while the page
      // printed 6.93 mm, because the drawing assumed one scale and the sheet chose another.
      const page = await fitPage(svg, 'x');
      const placed = Number(/scale\(([\d.]+)\)/.exec(page)![1]);
      const unitsPerPaperMm = 10 / placed;
      for (const kind of ['glass-label', 'shelf-label', 'hinge-label']) {
        for (const m of svg.matchAll(new RegExp(`<text[^>]*data-kind="${kind}"[^>]*>`, 'g'))) {
          const x = attr(m[0], 'x'), y = attr(m[0], 'y');
          if (x === null || y === null) continue;
          // anchored at its end, so `x` is the label's right edge: it must stand a clear 8 mm off the section's edge
          const gapMm: number = (sec.x - (x as number)) / unitsPerPaperMm;
          seen.push(`${f} · ${u.id} · ${kind}: ${gapMm.toFixed(1)} mm clear`);
          assert.ok(gapMm >= CLEAR_MM - 0.05, `${f} · ${u.id} · ${kind} is ${gapMm.toFixed(1)} mm from the section, needs 8`);
        }
      }
      // and the glass label, the one the gate read on the bottom panel, stays 8 mm above the board under it
      const gl = /<text[^>]*data-kind="glass-label"[^>]*>/.exec(svg);
      if (gl && sec.bottomPanelY !== null) {
        const y = attr(gl[0], 'y')!;
        const aboveMm = (sec.bottomPanelY - y) / unitsPerPaperMm;
        assert.ok(aboveMm >= CLEAR_MM - 0.05, `${f} · ${u.id} · glass label is ${aboveMm.toFixed(1)} mm above the bottom panel, needs 8`);
      }
    }
  }
  assert.ok(seen.length > 0, 'no labels were measured - the guard is looking at nothing');
});
