import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { SheetCancelled, SheetRun } from '../src/export/progress';

/**
 * The export is a hundred seconds of work on a phone. Before this, the screen said «بيجهّز الملف…» and nothing else,
 * so a client watching a dead screen for a minute and a half concludes the app has crashed. The page count is the one
 * honest measure of progress the sheet has, and a cancel has to actually stop the work rather than hide the bar.
 */

test('every finished page is counted and named, in order', () => {
  const seen: Array<[number, string]> = [];
  const run = new SheetRun({ onPage: (done, label) => seen.push([done, label]) });
  run.page('المسقط');
  run.page('واجهة حيطة ١');
  run.page('تفصيل وحدة');
  assert.deepEqual(seen, [[1, 'المسقط'], [2, 'واجهة حيطة ١'], [3, 'تفصيل وحدة']]);
  assert.equal(run.done, 3);
});

test('a cancel stops the sheet between pages, not after the whole set', () => {
  let asked = 0;
  const run = new SheetRun({ cancelled: () => { asked += 1; return asked > 2; } });
  run.page('المسقط');          // counts, asks (1)
  run.page('واجهة حيطة ١');    // counts, asks (2)
  assert.throws(() => run.page('واجهة حيطة ٢'), SheetCancelled);
  assert.equal(run.done, 3, 'the page that finished is still counted');
  assert.throws(() => run.check(), SheetCancelled, 'and every later check still refuses to go on');
});

test('a cancel is not a crash, so it carries its own name', () => {
  const run = new SheetRun({ cancelled: () => true });
  try {
    run.check();
    assert.fail('the sheet should not have started');
  } catch (e) {
    assert.ok(e instanceof SheetCancelled);
    assert.equal((e as Error).name, 'SheetCancelled');
  }
});

test('an export with nobody watching runs to the end and reports nothing', () => {
  const run = new SheetRun();
  for (let i = 0; i < 40; i += 1) run.page('صفحة');
  assert.equal(run.done, 40);
});

test('the sheet counts every page it adds, and the export button shows the count', () => {
  const sheet = readFileSync(new URL('../src/export/sheet.ts', import.meta.url), 'utf8');
  assert.ok(sheet.includes('const run = new SheetRun(progress)'), 'the sheet keeps a run');
  assert.ok(/pages\.push\(page\);[\s\S]{0,220}run\.page\(label\)/.test(sheet), 'every added page is counted');
  const app = readFileSync(new URL('../src/ui/App.tsx', import.meta.url), 'utf8');
  assert.ok(app.includes('data-testid="export-progress"'), 'the export screen shows the count');
  assert.ok(app.includes('data-testid="export-cancel"'), 'and offers a cancel');
  assert.ok(app.includes('stopExport.current = true'), 'the cancel reaches the sheet');
});
