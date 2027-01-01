import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { preflightPages } from '../src/export/preflightSheet';
import { preflight } from '../src/core/preflight';
import { fitPage } from '../src/export/sheet';
import type { Project } from '../src/core/types';

/**
 * The report's header line has one job that was broken three times in one day: every field must print in its own
 * place, and each number must stay with the words it belongs to.
 *
 *  - in one Arabic run, bidi swapped the two numbers (the «1» of «1 يمنع التصدير» printed in the total's slot);
 *  - laid out as `<text>` runs by an estimated width, the fields printed on top of each other in the export, because
 *    the page is rasterised as an isolated image that cannot see the document's fonts - the arithmetic and the glyphs
 *    were two different layouts;
 *  - squeezed with `textLength`/`lengthAdjust`, the glyphs came out compressed.
 *
 * The line is now a request on the page (`data-line`) that the canvas that paints the page draws itself, so the engine
 * that measures and the engine that prints are the same one. This test owns what can be checked before the paper:
 * the fields are all there, in the sheet's order, and every number is pinned in its own isolate.
 *
 * It does NOT check the geometry any more - the canvas owns that, and the printed PDF owns the verdict.
 */
const fixture = (): Project => JSON.parse(
  readFileSync(new URL('./fixtures/user-kitchen-4100x3600.kcad.json', import.meta.url), 'utf8'),
) as Project;

type Run = { t: string; c: string; g: number };
type Line = { fs: number; y: number; right: number; runs: Run[] };

const lineOf = (svg: string): Line => {
  const m = / data-line="([^"]*)"/.exec(svg);
  assert.ok(m, 'the report page carries no data-line: the header line is not on the page at all');
  return JSON.parse(decodeURIComponent(m[1]!)) as Line;
};

const plain = (s: string): string => s.replace(/[\u2066-\u2069\u200e\u200f]/g, '');

test('the report line carries its own fields; identity appears once per page', () => {
  const p = fixture();
  const results = preflight(p);
  const pages = preflightPages(p, results, new Date('2026-12-31T00:00:00Z'));
  const fails = results.filter((r) => r.status === 'fail').length;
  const warns = results.filter((r) => r.status === 'warn').length;

  for (const [i, svg] of pages.entries()) {
    const line = lineOf(svg);
    assert.ok(line.fs >= 40, `page ${i + 1}: the header type is ${line.fs} units`);
    const words = line.runs.filter((r) => r.t !== '·').map((r) => plain(r.t));
    assert.ok(words.length >= 3, `page ${i + 1}: only ${words.length} fields on the report line`);

    // Identity is the page header line's job, and it is on every page once. The report line below it carries the
    // page's own fields only: printing the name and the date here too put two dates, in two formats, in one band.
    assert.ok(!words.some((w) => w === p.name), `page ${i + 1}: the report line repeats the project's name`);
    assert.ok(!words.some((w) => /^\d{2}\/\d{2}\/\d{4}$/.test(w)), `page ${i + 1}: the report line carries a second date format`);
    assert.ok(words.some((w) => w.endsWith('يمنع التصدير')), `page ${i + 1}: no blocking count`);
    assert.ok(words.some((w) => w.endsWith('تحذير')), `page ${i + 1}: no warning count`);
    // Five counters, one per verdict, and together they have to account for every rule: a status the page cannot
    // classify used to fall through `?? COLOURS.pass` and print as green «تمام» (rule 4's «محتاج اختيار»).
    for (const word of ['تمام', 'تحذير', 'محتاج اختيار', 'مش متاح', 'يمنع التصدير']) {
      assert.ok(words.some((w) => w.endsWith(word)), `page ${i + 1}: no «${word}» count`);
    }
    const counted = words
      .map((w) => /^([\d\u2066-\u2069]+)\s/.exec(w))
      .filter((m): m is RegExpExecArray => m !== null)
      .length;
    assert.ok(counted >= 5, `page ${i + 1}: ${counted} counters, five verdicts`);
    const sum = preflightPages(p, results, new Date('2026-12-31T00:00:00Z'));
    assert.equal(sum.length >= 1, true);
    assert.ok(words.some((w) => w.startsWith(String(fails))), `page ${i + 1}: the blocking count is wrong`);
    assert.ok(words.some((w) => w.startsWith(String(warns))), `page ${i + 1}: the warning count is wrong`);

    if (pages.length > 1) {
      const label = words.find((w) => w.startsWith('صفحة'));
      assert.ok(label, `page ${i + 1}: no page label on a report that has ${pages.length} pages`);
      assert.equal(label, `صفحة ${i + 1} من ${pages.length}`, `page ${i + 1}: the page label reads «${label}»`);
    }
  }
});

test('every number on the header line is pinned in its own isolate', () => {
  const p = fixture();
  const pages = preflightPages(p, preflight(p), new Date('2026-12-31T00:00:00Z'));
  for (const [i, svg] of pages.entries()) {
    const line = lineOf(svg);
    for (const run of line.runs) {
      const digits = /\d/.test(run.t);
      if (!digits) continue;
      // A run that carries a number is wrapped in isolates: the renderer is told the run is a unit, so the bidi
      // algorithm cannot move a digit out of the field it belongs to.
      assert.ok(/^\u2066/.test(run.t) || /[\u2066][^]*[\u2069]/.test(run.t),
        `page ${i + 1}: «${plain(run.t)}» carries a number with no isolate around it`);
    }
  }
});

test('the header line is not printed as SVG text any more', () => {
  const p = fixture();
  const pages = preflightPages(p, preflight(p), new Date('2026-12-31T00:00:00Z'));
  for (const [i, svg] of pages.entries()) {
    // The title keeps its <text>; the subtitle must not: a page rasterised as an isolated image lays out its own
    // <text> with a font it can see, which is how the fields ended up on top of each other on paper.
    const subtitle = [...svg.matchAll(/<text[^>]*font-size="48"[^>]*>([\s\S]*?)<\/text>/g)];
    assert.equal(subtitle.length, 0, `page ${i + 1}: the subtitle is still ${subtitle.length} SVG text run(s)`);
  }
});

test('the frame keeps the header line request: a page rebuilt without it prints no line', async () => {
  const p = fixture();
  const pages = preflightPages(p, preflight(p), new Date('2026-12-31T00:00:00Z'));
  const framed = await fitPage(pages[0]!, 'تقرير الفحص');
  // `fitPage` throws the page's own `<svg ...>` tag away and builds a new one with `data-scale`, `data-page-units-per-mm`
  // and `data-kind` on it. The header line travels as `data-line`, and the first canvas build put the line in the page
  // and then lost it here: the report printed with a title and no header at all. The request has to survive the frame.
  const found = / data-line="([^"]*)"/.exec(framed);
  assert.ok(found, 'fitPage rebuilt the page without data-line: the line never reaches the canvas');
  const line = JSON.parse(decodeURIComponent(found[1]!)) as Line;
  assert.ok(line.runs.length > 0, 'the line survived as an empty request');
  assert.match(framed, /data-kind="page"/, 'the framed page is not the page the canvas paints');
});
