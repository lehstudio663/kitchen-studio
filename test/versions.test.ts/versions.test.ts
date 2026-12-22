import assert from 'node:assert/strict';
import { test } from 'node:test';
import { KEEP_VERSIONS, backupFileName, backupStamp, staleVersions, type VersionRow } from '../src/ui/store';

const row = (ts: number, projectId = 'prj-1'): VersionRow => ({ key: `${projectId}:${ts}`, projectId, ts, json: `{"ts":${ts}}` });

test('the version ring keeps the newest five and forgets the rest', () => {
  assert.equal(KEEP_VERSIONS, 5);
  const rows = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => row(n * 1000));
  const stale = staleVersions(rows);
  assert.deepEqual(stale, ['prj-1:3000', 'prj-1:2000', 'prj-1:1000'], 'the three oldest go');
  assert.equal(rows.length - stale.length, 5, 'five stay');
  assert.deepEqual(staleVersions(rows.slice(0, 3)), [], 'fewer than five: nothing to drop');
  // Order of arrival must not change the answer: the ring is decided by time, not by how the rows came back.
  assert.deepEqual(staleVersions([...rows].reverse()), stale);
});

test('a backup file name carries the day and the time, so two backups never land on one name', () => {
  const d = new Date(2026, 11, 22, 13, 45);
  assert.equal(backupStamp(d), '2026-12-22-1345');
  assert.equal(backupFileName('مطبخ جديد', d), 'مطبخ جديد-نسخة-2026-12-22-1345.kcad.json');
  const later = new Date(2026, 11, 22, 13, 46);
  assert.notEqual(backupFileName('مطبخ جديد', d), backupFileName('مطبخ جديد', later), 'one minute apart is two names');
  assert.equal(backupFileName('   ', d), 'مطبخ-نسخة-2026-12-22-1345.kcad.json', 'a nameless project still gets a name');
  // Local clock, not UTC: 00:05 on the 1st must not print as the day before.
  assert.equal(backupStamp(new Date(2026, 0, 1, 0, 5)), '2026-01-01-0005');
});
