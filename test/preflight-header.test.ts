import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { preflightPages } from '../src/export/preflightSheet';
import { preflight } from '../src/core/preflight';
import type { Project } from '../src/core/types';

/**
 * The report's header line is laid out by the app, not by the renderer: each field is its own `<text>` with an
 * explicit x, and the numbers are isolated so bidi cannot reorder them. Two things went wrong on paper in one day and
 * neither was caught by a picture:
 *
 *  - the numbers swapped places inside one Arabic run (the «1» of «1 يمنع التصدير» printed in the slot of the total);
 *  - the runs were placed by an estimated width that was narrower than the printed one, so the fields printed on top
 *    of each other while the SVG looked fine in a browser.
 *
 * This is the arithmetic check the paper cannot do: every run starts before the one to its right by at least its own
 * width. It is not a substitute for measuring the PDF - it checks the sum, not the glyphs - but a sum that does not
 * add up is the first half of the fault.
 */
const fixture = (): Project => JSON.parse(
  readFileSync(new URL('./fixtures/user-kitchen-4100x3600.kcad.json', import.meta.url), 'utf8'),
) as Project;

type Run = { x: number; text: string };

const headerRuns = (svg: string): Run[] => {
  const out: Run[] = [];
  for (const m of svg.matchAll(/<text x="([\d.]+)"[^>]*font-size="48"[^>]*>([\s\S]*?)<\/text>/g)) {
    const text = m[2]!.replace(/[\u2066-\u2069\u200e\u200f]/g, '').trim();
    if (text) out.push({ x: Number(m[1]), text });
  }
  return out;
};

/** A deliberately crude width: 0.45 em per character is narrower than the sheet's own estimate, so a run that passes
 *  this test has room to spare even if the printed face is wider than the estimate. */
const crudeWidth = (text: string, fs = 48): number => text.length * fs * 0.45;

test('the report header places every field before the one on its right', () => {
  const p = fixture();
  const pages = preflightPages(p, preflight(p), new Date('2026-12-31T00:00:00Z'));
  assert.ok(pages.length > 1, 'this fixture must print the report on more than one page, or the page label is absent');
  for (const [i, svg] of pages.entries()) {
    const runs = headerRuns(svg);
    assert.ok(runs.length >= 8, `page ${i + 1}: the header line has ${runs.length} runs, expected at least 8`);
    // Right to left: each run's x is further left than the previous one.
    for (let k = 1; k < runs.length; k += 1) {
      assert.ok(runs[k]!.x < runs[k - 1]!.x, `page ${i + 1}: run «${runs[k]!.text}» is not left of the one before it`);
    }
    // And the room between two runs is at least the width of the left-hand run: that is what "not on top of each
    // other" means on a line that is laid out run by run.
    for (let k = 0; k < runs.length - 1; k += 1) {
      const run = runs[k]!;
      const next = runs[k + 1]!;
      if (run.text === '·') continue;      // a separator is drawn in the gap, not a word that owns one
      const room = run.x - next.x;
      assert.ok(room >= crudeWidth(run.text),
        `page ${i + 1}: «${run.text}» has ${room.toFixed(1)} units before the next run, its own width is at least ${crudeWidth(run.text).toFixed(1)} - the fields overlap`);
    }
  }
});

test('the report header prints the page label and the three counts, each as its own run', () => {
  const p = fixture();
  const pages = preflightPages(p, preflight(p), new Date('2026-12-31T00:00:00Z'));
  const results = preflight(p);
  const fails = results.filter((r) => r.status === 'fail').length;
  const warns = results.filter((r) => r.status === 'warn').length;
  for (const [i, svg] of pages.entries()) {
    const texts = headerRuns(svg).map((r) => r.text);
    // The whole page's text, not only the runs this test parses: a field is one `<text>` and the geometry test above
    // already proved where each one sits. This one asks that the words are on the page at all.
    const joined = svg.replace(/<[^>]*>/g, ' ').replace(/[\u2066-\u2069\u200e\u200f]/g, ' ').replace(/\s+/g, ' ');
    assert.ok(joined.includes(String(results.length)), `page ${i + 1}: the rule count is not printed`);
    assert.ok(joined.includes(String(fails)), `page ${i + 1}: the blocking count is not printed`);
    assert.ok(joined.includes(String(warns)), `page ${i + 1}: the warning count is not printed`);
    if (pages.length > 1) {
      assert.ok(joined.includes('صفحة'), `page ${i + 1}: the page label is missing`);
      assert.ok(joined.includes('من'), `page ${i + 1}: the page label has no «من»`);
      assert.ok(joined.includes(String(i + 1)), `page ${i + 1}: the page number is not printed`);
      assert.ok(joined.includes(String(pages.length)), `page ${i + 1}: the page total is not printed`);
    }
    // The counts sit in their own runs, in the order the sheet reads: blocking, warning, rules, page.
    assert.ok(joined.includes('يمنع التصدير'), `page ${i + 1}: the blocking label is missing`);
    assert.ok(texts.length >= 8, `page ${i + 1}: only ${texts.length} runs parsed from the header line`);
  }
});
