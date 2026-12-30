import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { unitRefs } from '../src/core/unitRef';
import { unitPositionRows } from '../src/render2d/unitPositionsSvg';
import { preflight } from '../src/core/preflight';
import type { Project } from '../src/core/types';

const fixture = (): Project => {
  const f = JSON.parse(readFileSync('test/fixtures/user-kitchen-4100x3600.kcad.json', 'utf8')) as { project?: Project };
  return (f.project ?? (f as unknown as Project));
};

test('every unit gets a ref, no two refs are the same, and the name is untouched', () => {
  const p = fixture();
  const refs = unitRefs(p);
  assert.equal(refs.size, p.units.filter((u) => u.shape !== 'free').length, 'every unit on a wall has a ref');
  const all = [...refs.values()];
  assert.equal(new Set(all).size, all.length, 'no two units share a ref — that is the whole point');
  for (const r of all) assert.match(r, /^W\d+-\d{2}$/, `ref shape ${r}`);
  // The name is his: the ref is added beside it and never replaces it.
  const named = p.units.find((u) => u.name === 'ركنة L بضلفتين');
  assert.ok(named, 'the unit still carries the name he gave it');
});

test('the two same-named corners in his kitchen get different refs, and the check line prints them', () => {
  const p = fixture();
  const refs = unitRefs(p);
  const twins = p.units.filter((u) => u.name === 'ركنة L بضلفتين');
  assert.ok(twins.length >= 2, 'his file really does have two units with this name');
  const twinRefs = twins.map((u) => refs.get(u.id));
  assert.equal(new Set(twinRefs).size, twinRefs.length, 'two units, two refs');
  const r4 = preflight(p).find((r) => r.rule === 4)!;
  assert.equal(r4.status, 'need');
  for (const ref of r4.unitRefs ?? []) assert.match(ref, /^W\d+-\d{2}$/);
  assert.match(r4.messageAr, /W\d+-\d{2}/, 'the line the fitter reads carries the ref, not only the name');
});

test('the sheet prints the ref beside the name, and every row has one', () => {
  const rows = unitPositionRows(fixture());
  assert.ok(rows.length > 40, 'his kitchen is on the sheet');
  for (const r of rows) assert.ok(r.ref && r.ref.length > 0, `row ${r.name} has a ref`);
  const corner = rows.filter((r) => r.name.includes('رجل A'));
  assert.ok(corner.length >= 1, 'a corner leg is a row of its own');
  assert.match(corner[0]!.ref, /^W\d+-\d{2}\/A$/, 'a leg says which leg it is');
  // Same-named rows are still told apart on the paper.
  const twinRows = rows.filter((r) => r.name === 'ركنة L بضلفتين · رجل A');
  if (twinRows.length >= 2) assert.equal(new Set(twinRows.map((r) => r.ref)).size, twinRows.length, 'two rows, two refs');
});

test('no page of the sheet says «حيطة 0»: the walls count from one, with the wall named', async () => {
  const { wallLabel } = await import('../src/core/wallLabel');
  const p = fixture();
  for (let w = 0; w < 4; w += 1) {
    const label = wallLabel(p, w);
    assert.ok(!/حيطة 0/.test(label), `wall ${w} prints as ${label}`);
    assert.ok(label.startsWith(`حيطة ${w + 1}`), `wall ${w} counts from one: ${label}`);
  }
  // The window wall is named, not just numbered: a number alone is what two people counting from different corners
  // disagree about.
  const windowWall = p.openings.find((o) => o.kind === 'window');
  if (windowWall) assert.match(wallLabel(p, windowWall.wall), /الشباك/, 'the wall with the window says so');
});
