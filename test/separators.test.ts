import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { migrateProject } from '../src/model/project';
import { separatorRows, separatorsSvg } from '../src/render2d/separatorsSvg';
import { unitDetailSvg } from '../src/render2d/unitDetailSvg';

/**
 * A separator is a 20 mm board standing beside an appliance. It used to get a whole detail page of its own — seven of
 * them in his kitchen — so the sheet grew by seven pages that said nothing. They have one page together now.
 */
const kitchen = () => migrateProject(JSON.parse(readFileSync(new URL('./fixtures/user-kitchen-4100x3600.kcad.json', import.meta.url), 'utf8')));

test('every separator is on the one page, with its thickness and its place on the wall', () => {
  const p = kitchen();
  const panels = p.units.filter((u) => u.panel);
  assert.ok(panels.length > 1, `the kitchen has separators (${panels.length})`);
  const rows = separatorRows(p);
  assert.equal(rows.length, panels.length, 'one row per separator');
  for (const r of rows) {
    assert.equal(r.thicknessMm, 20, `${r.name}: a separator is 20 mm`);
    assert.ok(r.heightMm > 0);
    assert.notEqual(r.wall, null, `${r.name}: it stands on a wall`);
    assert.notEqual(r.fromStartMm, null);
  }
  const svg = separatorsSvg(p)!;
  assert.match(svg, /data-kind="separators"/);
  assert.match(svg, /data-scale="20"/);
  assert.equal((svg.match(/data-kind="separator-name"/g) ?? []).length, rows.length);
});

test('a separator has no detail page of its own', () => {
  const p = kitchen();
  for (const u of p.units.filter((x) => x.panel)) assert.equal(unitDetailSvg(p, u.id), null, `${u.name}: no sheet of its own`);
});
