import assert from 'node:assert/strict';
import { test } from 'node:test';
import { unitNumbers } from '../src/core/numbering';
import { planSvg } from '../src/render2d/planSvg';
import { unitPositionsSvg } from '../src/render2d/unitPositionsSvg';
import { elevationSvg } from '../src/render2d/elevationSvg';
import { sampleKitchen } from '../src/model/sample';
import { preflight } from '../src/core/preflight';

/**
 * «الرقم ظاهر على المسقط والواجهة وجدول الوحدات بنفس الرقم». One numbering for the whole kitchen: it used to restart at 1
 * on each wall, so «رقم 1» was four different cabinets, and the plan carried no number at all.
 */

const p = sampleKitchen();

test('every built unit has one number, and no two share it', () => {
  const nums = unitNumbers(p);
  const built = p.units.filter((u) => !u.panel);
  assert.equal(nums.size, built.length, 'a number per unit that gets built, spacers excluded');
  assert.equal(new Set(nums.values()).size, nums.size, 'no number twice');
  assert.deepEqual([...nums.values()].sort((a, b) => a - b), built.map((_, i) => i + 1), 'and the count is 1..n');
});

test('the plan prints the same number the elevation tags', () => {
  const nums = unitNumbers(p);
  const plan = planSvg(p, { fontScale: 2 });
  for (const u of p.units.filter((x) => x.shape === 'straight' && !x.panel && x.wall === 0).slice(0, 3)) {
    const n = nums.get(u.id)!;
    // The number is its own line above the name, tagged so a reader (and this test) can find it by unit.
    assert.ok(plan.includes(`data-kind="unit-number" data-id="${u.id}">${n}</text>`), `the plan prints ${n} on ${u.name}`);
    const el = elevationSvg(p, 0);
    assert.ok(el.includes(`data-kind="unit-number" data-id="${u.id}"`), 'and the elevation tags it');
  }
});

test('the rule answers for real', () => {
  const r = preflight(p).find((x) => x.rule === 9)!;
  assert.equal(r.status, 'pass');
  assert.match(r.messageAr, /نفس الرقم/);
});

test('the positions table carries the same number, in its own column', () => {
  const svg = unitPositionsSvg(p) ?? '';
  assert.ok(svg.length > 0, 'the positions table is drawn');
  const nums = unitNumbers(p);
  const heads = svg.match(/>الرقم</g) ?? [];
  assert.ok(heads.length >= 1, 'the table has a «الرقم» column');
  // The cells come out of bidi(), so the isolate marks are stripped before comparing.
  const cells = [...svg.matchAll(/data-kind="position-number"[^>]*>([^<]*)</g)].map((m) => m[1]!.replace(/[\u2066\u2069]/g, ''));
  assert.ok(cells.length >= p.units.length, 'a number on every row — a corner is listed on both walls it touches');
  // The rows are in the table's own order, so compare the sets: every unit's number is printed once.
  // A 20 mm spacer is a row in the table and not an item to build, so its number is a dash — never a number shared with a
  // cabinet.
  const real = [...new Set(cells.filter((c) => c !== '—'))].map(Number).sort((a, b) => a - b);
  assert.deepEqual(real, [...nums.values()].sort((a, b) => a - b), 'every unit number appears, and only the kitchen\'s own');
});

test('a unit name on the plan is written right to left, so the number is not pushed to the end', () => {
  const svg = planSvg(p, { fontScale: 2 });
  for (const m of svg.matchAll(/<text[^>]*data-kind="unit-name"[^>]*>/g)) {
    assert.match(m[0], /direction="rtl"/, 'the unit text carries the direction the dimension line already had');
  }
});
