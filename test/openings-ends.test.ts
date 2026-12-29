import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { openingEnds } from '../src/core/openings';
import { wallFrames } from '../src/core/room';
import { planSvg } from '../src/render2d/planSvg';
import { elevationSvg } from '../src/render2d/elevationSvg';
import { migrateProject } from '../src/model/project';
import { updateOpening } from '../src/model/commands';

const load = () => migrateProject(JSON.parse(readFileSync(new URL('./fixtures/user-kitchen-3000x2400.kcad.json', import.meta.url), 'utf8')));

test('the two distances and the opening always add up to the wall', () => {
  const p = load();
  assert.ok(p.openings.length > 0);
  for (const o of p.openings) {
    const len = wallFrames(p.room)[o.wall]!.length;
    const e = openingEnds(p.room, o);
    assert.equal(e.fromStart, o.along);
    assert.ok(Math.abs(e.fromStart + o.width + e.fromEnd - len) < 0.01, `${o.id}: ${e.fromStart} + ${o.width} + ${e.fromEnd} = ${len}`);
  }
});

test('moving an opening changes both numbers, and they still add up', () => {
  const p0 = load();
  const o0 = p0.openings[0]!;
  const before = openingEnds(p0.room, o0);
  const p1 = updateOpening(o0.id, { along: o0.along + 250 })(p0);
  const o1 = p1.openings.find((o) => o.id === o0.id)!;
  const after = openingEnds(p1.room, o1);
  assert.equal(after.fromStart, before.fromStart + 250);
  assert.equal(after.fromEnd, before.fromEnd - 250);
  const len = wallFrames(p1.room)[o1.wall]!.length;
  assert.ok(Math.abs(after.fromStart + o1.width + after.fromEnd - len) < 0.01);
});

test('a door 1 m from the right end of a wall reads 1 m from that end', () => {
  const p = load();
  const o = p.openings[0]!;
  const len = wallFrames(p.room)[o.wall]!.length;
  const moved = { ...p, openings: [{ ...o, along: len - o.width - 1000 }] };
  const e = openingEnds(moved.room, moved.openings[0]!);
  assert.equal(e.fromEnd, 1000);
  assert.equal(e.fromStart, len - o.width - 1000);
  assert.equal(e.fromStart + o.width + e.fromEnd, len);
});

test('the plan carries one row of numbers a side, and the openings are dimensioned on their wall', () => {
  const p = load();
  const svg = planSvg(p, {});
  // Four rows of numbers on the top wall and four on the bottom took half the sheet for numbers the elevation
  // already prints: the plan keeps the overall length and the chain of units, one row each side.
  assert.equal((svg.match(/data-kind="open-end"/g) ?? []).length, 0, 'the plan does not carry the opening bands');
  // The opening is still drawn, and the wall that holds it still carries both of its distances.
  for (const o of p.openings) {
    const elev = elevationSvg(p, o.wall);
    const e = openingEnds(p.room, o);
    if (e.fromStart >= 1) assert.ok(elev.includes(`>${Math.round(e.fromStart)}<`), `wall ${o.wall} start ${e.fromStart}`);
    if (e.fromEnd >= 1) assert.ok(elev.includes(`>${Math.round(e.fromEnd)}<`), `wall ${o.wall} end ${e.fromEnd}`);
  }
});

test('the elevation of a wall draws the same two distances for its openings', () => {
  const p = load();
  for (const o of p.openings) {
    const svg = elevationSvg(p, o.wall);
    const e = openingEnds(p.room, o);
    const block = svg.split(`data-kind="open-end" data-id="${o.id}"`)[1] ?? '';
    assert.ok(block.length > 0, `no end block for ${o.id}`);
    const body = block.split('</g>')[0] ?? '';
    if (e.fromStart >= 1) assert.ok(body.includes(`>${Math.round(e.fromStart)}<`), `start ${e.fromStart}`);
    if (e.fromEnd >= 1) assert.ok(body.includes(`>${Math.round(e.fromEnd)}<`), `end ${e.fromEnd}`);
  }
  const empty = wallFrames(p.room).find((f) => !p.openings.some((o) => o.wall === f.index));
  if (empty) assert.ok(!elevationSvg(p, empty.index).includes('data-kind="open-end"'));
});
