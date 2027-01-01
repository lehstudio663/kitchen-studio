import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { migrateProject } from '../src/model/project';
import { preflight, type RuleResult } from '../src/core/preflight';
import { preflightPages, verdictCounts, verdictOf } from '../src/export/preflightSheet';

/**
 * A verdict the report page has not been taught is not a pass.
 *
 * The table was `Record<string, ...>` and the row read `COLOURS[r.status] ?? COLOURS.pass`: rule 4 answers «محتاج
 * اختيار» — a decision the designer still owes the sheet — and the paper printed it green, with the word «تمام», on
 * the same page where the gate said the field was missing. Absence read as success, in the one place every future
 * status lands.
 */
const his = () => {
  const raw = JSON.parse(readFileSync('test/fixtures/user-kitchen-4100x3600.kcad.json', 'utf8'));
  return migrateProject(raw.project ?? raw);
};

test('every verdict has its own word, and an unknown one is not green', () => {
  assert.equal(verdictOf('pass').word, 'تمام');
  assert.equal(verdictOf('warn').word, 'تحذير');
  assert.equal(verdictOf('need').word, 'محتاج اختيار', 'rule 4 decides something, it does not finish it');
  assert.equal(verdictOf('nodata').word, 'مش متاح');
  assert.equal(verdictOf('fail').word, 'يمنع');
  const unknown = verdictOf('invented');
  assert.equal(unknown.word, 'غير معروف');
  assert.notEqual(unknown.ink, verdictOf('pass').ink, 'an unknown status must not wear the pass colour');
});

test('a rule with a status nobody taught the page prints «غير معروف», not «تمام»', () => {
  const p = his();
  const one: RuleResult[] = [{ rule: 1, titleAr: 'قاعدة', status: 'invented' as RuleResult['status'], messageAr: '', walls: [], unitIds: [] }];
  const svg = preflightPages(p, one)[0]!;
  assert.match(svg, /1\. غير معروف/);
  assert.ok(!/1\. تمام/.test(svg), 'the page printed an unknown status as a pass');
  const c = verdictCounts(one);
  assert.equal(c.complete, false, 'a rule the counters cannot place has to show');
  assert.equal(c.total - c.sum, 1);
});

test('the five counters account for every rule', () => {
  const p = his();
  const rs = preflight(p);
  const c = verdictCounts(rs);
  assert.equal(c.total, rs.length);
  assert.equal(c.sum, rs.length, `counters sum to ${c.sum} over ${rs.length} rules`);
  assert.equal(c.complete, true);
  // The numbers this fixture answers today, so a rule that changes verdict changes this test on purpose.
  assert.deepEqual({ pass: c.pass, warn: c.warn, need: c.need, nodata: c.nodata, fail: c.fail }, { pass: 9, warn: 1, need: 1, nodata: 13, fail: 2 });
});
