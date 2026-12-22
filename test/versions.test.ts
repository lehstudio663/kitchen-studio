import assert from 'node:assert/strict';
import { test } from 'node:test';
import { KEEP_VERSIONS, SNAPSHOT_GAP_MS, backupFileName, backupStamp, bigChange, isPrev, prevKey, staleVersions, versionPlan, type VersionRow } from '../src/ui/store';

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

/* ---------- the ring after the fix: one step back, plus snapshots spaced in time ---------- */

const proj = (units: number, extra = ''): string =>
  JSON.stringify({ id: 'prj-1', name: 'k', room: [{ x: 0, y: 0 }], openings: [], units: Array.from({ length: units }, (_, i) => ({ id: 'u' + i })), extra });

/** Run a series of saves through versionPlan the way saveNow does, and return the ring it leaves. */
function run(saves: Array<{ ts: number; json: string }>): VersionRow[] {
  let rows: VersionRow[] = [];
  let prev: string | null = null;
  for (const s of saves) {
    const plan = versionPlan({ projectId: 'prj-1', rows, prevJson: prev, newJson: s.json, ts: s.ts });
    const byKey = new Map(rows.map((r) => [r.key, r]));
    for (const r of plan.put) byKey.set(r.key, r);
    for (const k of plan.del) byKey.delete(k);
    rows = [...byKey.values()];
    prev = s.json;
  }
  return rows;
}

test('five edits in five seconds do not empty the ring', () => {
  const t0 = 1_000_000;
  const rows = run([0, 1, 2, 3, 4].map((i) => ({ ts: t0 + i * 1000, json: proj(1, 's' + i) })));
  const snaps = rows.filter((r) => !isPrev(r));
  assert.equal(snaps.length, 1, 'one snapshot, not five');
  const prev = rows.find(isPrev);
  assert.ok(prev, 'the one-step-back row exists');
  assert.equal(prev!.json, proj(1, 's3'), 'it holds the state just before the last save');
});

test('a long drag still gets a snapshot every three minutes', () => {
  const t0 = 1_000_000;
  // Ten minutes of continuous editing: a save every 30 seconds.
  const saves = Array.from({ length: 21 }, (_, i) => ({ ts: t0 + i * 30_000, json: proj(1, 'e' + i) }));
  const snaps = run(saves).filter((r) => !isPrev(r)).sort((a, b) => a.ts - b.ts);
  assert.equal(snaps.length, 4, 'minutes 0, 3, 6 and 9 get one');
  const gaps = snaps.slice(1).map((r, i) => r.ts - snaps[i]!.ts);
  for (const g of gaps) assert.ok(g >= SNAPSHOT_GAP_MS, `gap ${g} is at least three minutes`);
});

test('a big change gets a snapshot at once, inside the gap', () => {
  const t0 = 1_000_000;
  const rows = run([
    { ts: t0, json: proj(1) },
    { ts: t0 + 1000, json: proj(1, 'x') },
    { ts: t0 + 2000, json: proj(6) }, // five units added: worth keeping now
  ]);
  const snaps = rows.filter((r) => !isPrev(r));
  assert.equal(snaps.length, 2, 'the room change made a second snapshot without waiting');
  assert.equal(JSON.parse(snaps.sort((a, b) => a.ts - b.ts)[1]!.json).units.length, 6);
});

test('the ring keeps five snapshots and never drops the one-step-back row', () => {
  const t0 = 1_000_000;
  const saves = Array.from({ length: 12 }, (_, i) => ({ ts: t0 + i * SNAPSHOT_GAP_MS, json: proj(1, 'n' + i) }));
  const rows = run(saves);
  assert.equal(rows.filter((r) => !isPrev(r)).length, KEEP_VERSIONS, 'five snapshots stay');
  assert.equal(rows.filter(isPrev).length, 1, 'exactly one one-step-back row');
  const del = staleVersions(rows);
  assert.equal(del.length, 0, 'nothing left to drop');
  assert.ok(!del.includes(prevKey('prj-1')), 'the previous-save row is never in the drop list');
});

test('fine-tuning the ceiling is not a big change; moving the room is', () => {
  const base = JSON.stringify({ room: [{ x: 0, y: 0 }, { x: 4100, y: 0 }, { x: 4100, y: 3600 }, { x: 0, y: 3600 }], ceilingHeight: 2800, openings: [], units: [] });
  const nudged = JSON.stringify({ room: [{ x: 0, y: 0 }, { x: 4100, y: 0 }, { x: 4100, y: 3600 }, { x: 0, y: 3600 }], ceilingHeight: 2810, openings: [], units: [] });
  assert.equal(bigChange(base, nudged), false, 'ten millimetres is not a snapshot');
  const taller = JSON.stringify({ room: [{ x: 0, y: 0 }, { x: 4100, y: 0 }, { x: 4100, y: 3600 }, { x: 0, y: 3600 }], ceilingHeight: 3100, openings: [], units: [] });
  assert.equal(bigChange(base, taller), true, 'a 300 mm ceiling change is');
  const wider = JSON.stringify({ room: [{ x: 0, y: 0 }, { x: 4400, y: 0 }, { x: 4400, y: 3600 }, { x: 0, y: 3600 }], ceilingHeight: 2800, openings: [], units: [] });
  assert.equal(bigChange(base, wider), true, 'a wall moved 300 mm is');
});
