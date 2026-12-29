import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { DEFAULT_WORKTOP, carriesWorktop, slabFor, worktopOf, worktopSlabs } from '../src/core/worktop';
import { isSinkUnit } from '../src/core/baseDetails';
import { unitFootprint } from '../src/core/units';
import { createProject, migrateProject } from '../src/model/project';

const load = () => migrateProject(JSON.parse(readFileSync(new URL('./fixtures/user-kitchen-3000x2400.kcad.json', import.meta.url), 'utf8')));

test('the slab sits on top of the unit and is as thick as the model says', () => {
  const p = load();
  const base = p.units.find((u) => carriesWorktop(u))!;
  const slab = slabFor(p, base)!;
  assert.equal(slab.z0, base.elevation + base.height);
  assert.equal(slab.z1, base.elevation + base.height + 30);
});

test('a project without a worktop field still gets the default 30 mm slab', () => {
  const p = load();
  assert.equal(p.worktop, undefined);
  assert.deepEqual(worktopOf(p), DEFAULT_WORKTOP);
  assert.equal(worktopOf(p).thickness, 30);
});

test('his own thickness is read from the model, not typed anywhere else', () => {
  const p = { ...load(), worktop: { thickness: 40, frontOverhang: 20, sideOverhang: 0 } };
  const base = p.units.find((u) => carriesWorktop(u))!;
  const slab = slabFor(p, base)!;
  assert.equal(slab.z1 - slab.z0, 40);
});

test('the slab reaches past the front face by the overhang and no further', () => {
  const p = load();
  const base = p.units.filter((u) => u.shape === 'straight' && carriesWorktop(u))[0]!;
  const slab = slabFor(p, base)!;
  const foot = unitFootprint(p.room, base);
  const slabArea = Math.abs(
    slab.points.reduce((s, q, i) => {
      const r = slab.points[(i + 1) % slab.points.length]!;
      return s + (q.x * r.y - r.x * q.y);
    }, 0) / 2,
  );
  const footArea = Math.abs(
    foot.reduce((s, q, i) => {
      const r = foot[(i + 1) % foot.length]!;
      return s + (q.x * r.y - r.x * q.y);
    }, 0) / 2,
  );
  // A sink unit's slab reaches 15 mm past its front — his own number — and a plain run 20. Either way it is the
  // footprint plus exactly one front lip, and no further.
  const lip = base.shape === 'straight' && isSinkUnit(base) ? 15 : 20;
  if (base.shape === 'straight') assert.ok(Math.abs(slabArea - (footArea + base.width * lip)) < 1, `slab = footprint + a ${lip} mm front lip`);
});

test('wall units, tall units and separators never carry a slab', () => {
  const p = load();
  for (const u of p.units) {
    const want = !u.panel && u.category === 'base' && u.elevation < 1000;
    assert.equal(carriesWorktop(u), want, `${u.name} (${u.category})`);
  }
});

test('every base unit in his kitchen gets one slab, and nothing else does', () => {
  const p = load();
  const slabs = worktopSlabs(p);
  assert.equal(slabs.length, p.units.filter(carriesWorktop).length);
  assert.ok(slabs.length >= 3);
  for (const s of slabs) assert.ok(s.points.length >= 4);
});

test('a new project carries the 30 mm worktop in its own file', () => {
  const p = createProject({ name: 'x', width: 4000, length: 3000 });
  assert.equal(p.worktop?.thickness, 30);
  assert.deepEqual(worktopSlabs(p), []);
});

test('the plan draws the slab and the elevation draws its band at the model thickness', async () => {
  const { planSvg } = await import('../src/render2d/planSvg');
  const { elevationSvg } = await import('../src/render2d/elevationSvg');
  const p = load();
  const plan = planSvg(p, {});
  assert.equal((plan.match(/data-kind="worktop"/g) ?? []).length, worktopSlabs(p).length);
  const baseU = p.units.find((u) => u.shape === 'straight' && carriesWorktop(u))!;
  const wall = baseU.shape === 'straight' ? baseU.wall : 0;
  const elev = elevationSvg(p, wall);
  assert.ok(elev.includes('data-kind="worktop"'), 'the wall with base units shows the band');
  const heights = (svg: string): number[] =>
    [...svg.matchAll(/data-kind="worktop"[^>]*/g)].map((m) => {
      const h = /height="([\d.]+)"/.exec(m[0]!.slice(0, m[0]!.indexOf('data-kind'))) ?? /height="([\d.]+)"/.exec(m[0]!);
      return h ? Number(h[1]) : NaN;
    });
  // the band is drawn at the model's thickness, so a 40 mm top gives 40 mm bands
  const thick = { ...p, worktop: { thickness: 40, frontOverhang: 20, sideOverhang: 0 } };
  const forty = elevationSvg(thick, wall);
  const rects = [...forty.matchAll(/<rect x="[\d.]+" y="[\d.]+" width="[\d.]+" height="([\d.]+)" class="work"[^>]*data-kind="worktop"/g)];
  assert.ok(rects.length > 0, 'worktop bands are drawn');
  for (const r of rects) assert.equal(Number(r[1]), 40);
  void heights;
});
