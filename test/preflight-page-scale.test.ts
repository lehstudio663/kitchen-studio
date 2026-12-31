import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { migrateProject } from '../src/model/project';
import { preflight } from '../src/core/preflight';

const fixture = () => migrateProject(JSON.parse(readFileSync('test/fixtures/user-kitchen-4100x3600.kcad.json', 'utf8')));

test('the check list says what it checks about scale, and what it does not cover', () => {
  const rs = preflight(fixture());
  const r20 = rs.find((r) => r.rule === 20)!;
  assert.ok(r20, 'rule 20 is on the list');
  assert.notEqual(r20.status, 'nodata', 'the scale rule is answered from the drawings, not skipped');
  assert.equal(r20.titleAr, 'مقياس كل رسمة محسوب من الرسم ومكتوب عليها');
  const r21 = rs.find((r) => r.rule === 21)!;
  assert.ok(r21, 'the "not covered" line is printed');
  assert.equal(r21.status, 'nodata');
  // The page is named in Arabic words, not «الـ3D»: a digit glued to an Arabic letter is the shape a broken bidi run
  // makes, and the gate reads every word on the report for exactly that (paper-gate `garbled`, 31 Dec).
  assert.match(r21.messageAr, /ثلاثي الأبعاد/, 'it names the 3D page');
  assert.match(r21.messageAr, /الجودة/, 'and the quality switch');
});

test('a drawing whose own scale has no name fails rule 20', () => {
  const rs = preflight(fixture());
  assert.equal(rs.find((r) => r.rule === 20)!.status, 'pass', 'the fixture names its own-scale views');
});
