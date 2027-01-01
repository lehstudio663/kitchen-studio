import assert from 'node:assert/strict';
import { test } from 'node:test';
import { preflightPages } from '../src/export/preflightSheet';
import { indexEntries, reportFirstPage } from '../src/export/sheet';
import { preflight } from '../src/core/preflight';
import { sampleKitchen } from '../src/model/sample';

/**
 * «الورق لازم يقول» — an export taken past a blocking rule prints, on the report's first page, the rule that was
 * overridden in words and not only by its number: «⚠ متجاوز: 6 — فاصل ٢ سم على جنبين كل جهاز». The page mark carries
 * the numbers; this page is where a craftsman can read what they mean.
 */
const page = (overridden: number[]): string => preflightPages(sampleKitchen(), preflight(sampleKitchen()), new Date('2026-12-31T00:00:00Z'), overridden)[0]!;
const titleOf = (n: number): string => preflight(sampleKitchen()).find((r) => r.rule === n)!.titleAr;
/** The page wraps every number in bidi isolates; the words are what this test is about. */
const plain = (s: string): string => s.replace(/[\u2066-\u2069]/g, '');

test('the report names every overridden rule, with its own title', () => {
  const svg = plain(page([6, 25]));
  assert.match(svg, /data-kind="override-report"/);
  for (const n of [6, 25]) {
    assert.ok(svg.includes(titleOf(n)), `rule ${n}'s own title is on the page`);
    assert.ok(svg.includes(`متجاوز: ${n}`), `rule ${n} is named with its number`);
  }
});

test('an export with no override prints no override line at all', () => {
  const svg = page([]);
  assert.ok(!svg.includes('data-kind="override-report"'), 'no override block');
  assert.ok(!svg.includes('متجاوز'), 'and no word about it');
});

/**
 * «ص٢» is a page number, and a page number typed into a string is wrong the moment the set gains a page — which it is
 * about to, with the unit tables moving to pages of their own. The mark asks `reportFirstPage`, and the index numbers
 * the same page with the same arithmetic: this test fails if the two ever drift apart.
 */
test('the mark points at the page the index gives the report', () => {
  const entry = indexEntries(['تقرير الفحص قبل التصدير'])[0]!;
  const n = reportFirstPage();
  const words = '٠١٢٣٤٥٦٧٨٩';
  const arabic = String(n).replace(/\d/g, (d) => words[Number(d)]!);
  assert.ok(entry.startsWith(arabic), `the index says «${entry}», the mark would say «ص${arabic}»`);
});
