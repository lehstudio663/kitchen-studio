import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createProject } from '../src/model/project';
import { elevationSvg } from '../src/render2d/elevationSvg';
import { withHeading } from '../src/export/sheet';
import type { Project } from '../src/core/types';

/**
 * «الأرقام بتتقلب: الشيت بيطبع ٣٠٠٠×٣٦٠٠ والأوضة ٣٦٠٠×٣٠٠٠، وعنوان الصفحة بيتقطع».
 *
 * The room is printed as width × length, in the order the room gives it: the run along the first wall, then the run
 * along the second. Sorting the pair by size printed the right numbers for one room and the wrong ones for the next,
 * and a workshop reading a size backwards builds a room backwards. The heading is printed inside the drawing, so a
 * long one has to be sized to fit the sheet instead of running off its edge.
 */

/** The line the title block prints for the room, as text. */
const roomLine = (p: Project): string => {
  const svg = elevationSvg(p, 0, { fontScale: 2 });
  const m = /الأوضة: ([^<]*)</.exec(svg);
  assert.ok(m, 'the title block prints the room size');
  // The sheet puts an LRM on each side of the × to keep the pair in model order; the digits are what a reader sees.
  // Isolates are invisible: strip them and read what a person sees.
  return m![1]!.replace(/[\u200e\u2066\u2069]/g, '').trim();
};

test('the room prints width × length in the room’s own order, not sorted by size', () => {
  // 3000 along the first wall, 3600 along the second: sorted by size this printed «3600×3000».
  const deep = createProject({ name: 'deep', width: 3000, length: 3600 });
  assert.equal(roomLine(deep), '3000×3600 مم');
  // …and the other way round stays the other way round.
  const wide = createProject({ name: 'wide', width: 3600, length: 3000 });
  assert.equal(roomLine(wide), '3600×3000 مم');
});

test('a long heading is sized to the sheet instead of running off it', () => {
  const p = createProject({ name: 'x', width: 4100, length: 3600 });
  const svg = elevationSvg(p, 0, { fontScale: 2 });
  const long = 'مطبخ تجربة طويل الاسم جداً لعميل في الإسكندرية — أرضية بورسلين · سيراميك 60.5×121 · رخامة ستاتواريو';
  const headed = withHeading(svg, long);
  const text = /<text[^>]*font-size="([\d.]+)"[^>]*>([^<]*)<\/text>\s*<\/svg>/.exec(headed);
  assert.ok(text, 'the heading is written');
  const size = Number(text![1]);
  const w = Number(/viewBox="[^"]*? ([\d.]+) [\d.]+"/.exec(svg)![1]);
  // The size times the length of the run may not pass the drawing's width: a heading wider than the sheet prints
  // cut in half, which is what a reader takes for a broken page.
  assert.ok(size * long.length * 0.62 <= w * 1.02, `heading ${size.toFixed(1)}px x ${long.length} chars fits ${w.toFixed(0)}`);
});
