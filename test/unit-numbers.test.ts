import assert from 'node:assert/strict';
import { test } from 'node:test';
import { unitNumbers } from '../src/core/numbering';
import { planSvg } from '../src/render2d/planSvg';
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
