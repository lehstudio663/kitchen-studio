import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { migrateProject } from '../src/model/project';
import { elevationSvg } from '../src/render2d/elevationSvg';
import { planSvg } from '../src/render2d/planSvg';
import { unitTableRows } from '../src/render2d/unitTableSvg';
import { unitNumbers } from '../src/core/numbering';
import { wallFrames } from '../src/core/room';

/**
 * A corner is a cabinet, and it is numbered where it is drawn.
 *
 * A corner's leg lands on two walls, so the workshop sees the shape on both elevations — and the tag loop only walked
 * straight units, so the shape was drawn twice and named nowhere. The number goes in the leg's own top corner, the same
 * reference mark a straight unit carries, and the same number the plan and the unit table print.
 */
const his = () => {
  const raw = JSON.parse(readFileSync('test/fixtures/user-kitchen-4100x3600.kcad.json', 'utf8'));
  return migrateProject(raw.project ?? raw);
};

test('every corner leg carries its number on the elevation that shows it', () => {
  const p = his();
  const numbers = unitNumbers(p);
  const corners = p.units.filter((u) => u.shape === 'corner');
  assert.ok(corners.length > 0, 'the fixture has corners');
  const walls = wallFrames(p.room).length;
  for (const c of corners) {
    const prev = (c.vertex - 1 + walls) % walls;
    for (const wall of [c.vertex, prev]) {
      const svg = elevationSvg(p, wall, { fontScale: 2 });
      assert.ok(svg.includes(`data-kind="unit-number" data-id="${c.id}"`), `corner ${c.name} has no number on wall ${wall + 1}`);
      assert.ok(svg.includes(`>${numbers.get(c.id)}</text>`), `corner ${c.name} prints the wrong number`);
    }
  }
});

test('the unit table gives every corner a row with its number', () => {
  const p = his();
  const numbers = unitNumbers(p);
  const rows = unitTableRows(p);
  for (const c of p.units.filter((u) => u.shape === 'corner')) {
    const row = rows.find((r) => r.kind === c.name && r.no === String(numbers.get(c.id)));
    assert.ok(row, `corner ${c.name} has no row in the unit table`);
  }
});

test('a wall number is not a unit number: it carries «ح»', () => {
  // A bare «٢» is wall 2 on the plan and unit 2 on the same sheet. The ring told them apart on screen; a photocopy or a
  // phone photo loses it. Every numbering on the paper is told apart by a letter, never by its shape alone.
  const svg = planSvg(his(), { fontScale: 2 });
  const rings = [...svg.matchAll(/data-kind="wall-number">([^<]*)</g)].map((m) => m[1]!);
  assert.ok(rings.length >= 4, `only ${rings.length} wall numbers`);
  for (const r of rings) assert.match(r, /^ح\d+$/, `wall number «${r}» has no letter`);
  const units = [...svg.matchAll(/data-kind="unit-number" data-id="[^"]+">(\d+)</g)].map((m) => m[1]!);
  assert.ok(units.length > 40);
  for (const u of units) assert.match(u, /^\d+$/, 'a unit number stays a bare figure');
});
