import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { indexEntries } from '../src/export/sheet';

/**
 * «كل سطر في الفهرس بيشاور على الصفحة اللي جنبه.»
 *
 * The index is written from the list of page labels, and it counts the index page itself: `labels[0]` is page 2. The
 * check list is printed as page one when the kitchen has anything to report, so its label has to be in that list BEFORE
 * the index is written. It went in after, and every line of the index pointed one page short — «المسقط العام ٢» on a
 * sheet where the plan was page 3.
 */

const AR = '٠١٢٣٤٥٦٧٨٩';
const num = (s: string): number => Number([...s].map((d) => String(AR.indexOf(d))).join(''));

/** What the index prints, parsed back: the page number(s) and the name on each line. */
function parsed(labels: string[]): Array<{ from: number; to: number; name: string }> {
  return indexEntries(labels).map((line) => {
    const m = /^([٠-٩]+)(?:–([٠-٩]+))? · (.+?)(?: \([٠-٩]+\))?$/.exec(line);
    assert.ok(m, `the index line does not read back: «${line}»`);
    return { from: num(m![1]!), to: num(m![2] ?? m![1]!), name: m![3]! };
  });
}

test('every line of the index names the page that is really at that number', () => {
  const drawings = ['المسقط العام', 'دليل الرموز', 'واجهة حيطة 1', 'واجهة حيطة 2', 'تفصيل وحدة', 'تفصيل وحدة', 'قايمة القص'];
  for (const withReport of [false, true]) {
    // The list as the sheet builds it: the report first when there is one, then the drawings.
    const labels = withReport ? ['تقرير الفحص قبل التصدير', ...drawings] : drawings;
    for (const line of parsed(labels)) {
      for (let n = line.from; n <= line.to; n++) {
        assert.equal(labels[n - 2], line.name, `page ${n} is «${labels[n - 2]}» and the index calls it «${line.name}»`);
      }
    }
  }
});

test('the report page is counted in the index before the index is written', () => {
  // The order inside `sheetPdf` is the defect, and it lives in an async function that needs a browser to run. The one
  // thing a test can hold is the order of the two lines: the label goes into the list, and only then the list is read.
  const src = readFileSync(new URL('../src/export/sheet.ts', import.meta.url), 'utf8');
  // The report pushes one label per page, so the line that puts them in the list names the label in a variable.
  const label = src.indexOf('labels.unshift(label)');
  const index = src.indexOf('indexSvg(p, indexEntries(labels))');
  assert.ok(label > 0, 'the report page still puts its label in the list');
  assert.ok(index > 0, 'the index is still written from that list');
  assert.ok(label < index,
    'the report’s label is added to the page list AFTER the index was written from it: every index line points one page short');
});
