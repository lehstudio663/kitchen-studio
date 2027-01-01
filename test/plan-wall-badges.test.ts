import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { migrateProject } from '../src/model/project';
import { planSvg } from '../src/render2d/planSvg';
import { unitNumbers } from '../src/core/numbering';
import { depthOf } from '../src/core/units';

/**
 * Every unit that has a number carries it on the plan.
 *
 * The plan drew a badge for the floor layer only: 13 of the owner's 44 numbered units. The 31 wall units were drawn on
 * the sheet — dashed, so nobody read them as bases — and named nowhere, so a workshop standing at the wall with the
 * plan in hand could not find the unit in front of it. The badge for a wall unit stands in front of its own body on a
 * short leader, hollow and dashed like the body it belongs to, and it steps out of the way of every badge already
 * placed: at its own middle it landed on the base unit's badge, ten pairs overlapped, two exactly on top of each other.
 */
const his = () => {
  const raw = JSON.parse(readFileSync('test/fixtures/user-kitchen-4100x3600.kcad.json', 'utf8'));
  return migrateProject(raw.project ?? raw);
};
const badgesOf = (svg: string) => [...svg.matchAll(/<g data-kind="unit-badge"[^>]*data-r="([\d.]+)"[^>]*>[\s\S]*?<circle cx="([\d.-]+)" cy="([\d.-]+)"/g)]
  .map((m) => ({ r: Number(m[1]), x: Number(m[2]), y: Number(m[3]) }));

test('every numbered unit carries its number on the plan, floor and wall alike', () => {
  const p = his();
  const svg = planSvg(p, { fontScale: 2 });
  const printed = new Set([...svg.matchAll(/data-kind="unit-number"[^>]*>(\d+)</g)].map((m) => Number(m[1])));
  const want = [...unitNumbers(p).values()];
  assert.ok(want.length > 40, 'the fixture numbers 44 units');
  for (const n of want) assert.ok(printed.has(n), `unit ${n} has no badge on the plan`);
});

test('no two badges are printed on top of each other', () => {
  const svg = planSvg(his(), { fontScale: 2 });
  const badges = badgesOf(svg);
  assert.ok(badges.length > 40, `only ${badges.length} badges`);
  for (let i = 0; i < badges.length; i += 1) {
    for (let j = i + 1; j < badges.length; j += 1) {
      const a = badges[i]!, b = badges[j]!;
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      assert.ok(d >= a.r + b.r, `two badges ${d.toFixed(0)} apart, they need ${(a.r + b.r).toFixed(0)}`);
    }
  }
});

test('a corner unit is deep too: depthOf answers for every shape', () => {
  // `Unit` is a union. A corner carries depthA/depthB and no `depth`, so a badge path that reads `u.depth` compiles on
  // a straight unit and is a type error on the union — the build refused the patch while 913 tests were green, because
  // the run that counts is `npm test`, and because a fixture can be green and still not be the product.
  const p = his();
  const corners = p.units.filter((u) => u.shape === 'corner');
  assert.ok(corners.length > 0, 'the owner\'s kitchen has corners; a fixture without one proves nothing about them');
  for (const c of corners) {
    assert.equal(depthOf(c), Math.max(c.depthA, c.depthB));
    assert.ok(depthOf(c) > 0);
  }
  const straight = p.units.find((u) => u.shape === 'straight')!;
  assert.equal(depthOf(straight), straight.depth);
});

test('the plan draws on a kitchen that has a corner in it', () => {
  const p = his();
  const svg = planSvg(p, { fontScale: 2 });
  assert.ok(svg.includes('<svg'), 'the plan rendered');
  const corners = p.units.filter((u) => u.shape === 'corner');
  const printed = new Set([...svg.matchAll(/data-kind="unit-number" data-id="([^"]+)"/g)].map((m) => m[1]!));
  for (const c of corners) assert.ok(printed.has(c.id), `corner ${c.name} is drawn with no number`);
});
