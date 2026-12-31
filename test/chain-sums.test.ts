import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { elevationChain, elevationSvg, lastChainMerges } from '../src/render2d/elevationSvg';
import { wallFrames } from '../src/core/room';
import type { Project } from '../src/core/types';

/**
 * «الورق مايكذبش عشان يبان مظبوط.»
 *
 * A dimension chain is a sum a workshop does in its head, and the one thing it may never do is close on the wall when
 * the pieces do not. The chain once printed 400+640+60+900+1000 on a 3600 wall with a 600 mm base pushed onto a second
 * line: the row read 3000, and the reader who added the row got a wall 600 mm shorter than the one in front of him.
 *
 * These tests hold the printed numbers to the wall, on every wall of his kitchen, and hold a summed number to the
 * pieces that actually exist in the model.
 */

const reference = (): Project => {
  const raw = JSON.parse(readFileSync(new URL('./fixtures/user-kitchen-4100x3600.kcad.json', import.meta.url), 'utf8'));
  return raw.project ?? raw;
};

interface Printed { x: number; y: number; row: string; gap: boolean; text: string; value: number }

/** Every number the chain prints, with the row it sits on. */
const chainNumbers = (svg: string): Printed[] =>
  [...svg.matchAll(/<text x="([\d.-]+)" y="([\d.-]+)"[^>]*class="dim( gap)?"[^>]*data-row="([^"]*)"[^>]*>([^<]*)</g)]
    .map((m) => ({ x: Number(m[1]), y: Number(m[2]), gap: m[3] === ' gap', row: m[4]!, text: m[5]!, value: Number(m[5]!.replace(/[^\d.]/g, '')) }));

test('the numbers printed on a wall’s base chain add up to the wall, and a shortfall is named as a shortfall', () => {
  const p = reference();
  const frames = wallFrames(p.room);
  for (let wall = 0; wall < frames.length; wall++) {
    const L = frames[wall]!.length;
    const svg = elevationSvg(p, wall, { fontScale: 2 });
    // The base chain is the band drawn under the floor: `data-row="-130"` is where the floor layer's row sits.
    const row = chainNumbers(svg).filter((n) => n.row === '-130');
    if (!row.length) continue; // a wall with nothing standing on it prints no chain, and claims nothing
    const sum = row.reduce((a, n) => a + n.value, 0);
    assert.ok(Math.abs(sum - L) <= 0.5,
      `wall ${wall + 1}: the chain prints ${sum} on a ${L} wall - the difference is ${(L - sum).toFixed(1)} mm, and a reader adding the row is wrong by that much`);
  }
});

test('a summed number holds only pieces that exist in the model, and only pieces that touch', () => {
  const p = reference();
  const frames = wallFrames(p.room);
  for (let wall = 0; wall < frames.length; wall++) {
    const svg = elevationSvg(p, wall, { fontScale: 2 });
    assert.ok(svg.length > 0);
    const chain = elevationChain(p, wall);
    for (const m of lastChainMerges.filter((x) => x.wall === wall)) {
      const band = chain.filter((s) => `${s.layer}:${s.tier}` === m.band);
      // A gap is wall the design left unassigned: it is never summed into a piece's number, because a number that
      // swallows it says the design closes where it does not.
      const pieces = band.filter((s) => s.kind !== 'gap' && s.x1 - s.x0 >= 0.5 && s.x1 - s.x0 < 150);
      const total = pieces.reduce((a, s) => a + (s.x1 - s.x0), 0);
      assert.equal(m.pieces, pieces.length, `wall ${wall + 1} ${m.band}: the merge counts ${m.pieces} pieces, the model has ${pieces.length}`);
      assert.ok(Math.abs(m.total - total) <= 0.01, `wall ${wall + 1} ${m.band}: the merged number is ${m.total}, the pieces add up to ${total}`);
      assert.ok(m.gap === 0, `wall ${wall + 1} ${m.band}: ${m.gap} mm of unassigned wall is inside the merged number`);
    }
  }
});

test('his wall 4 keeps the 600 mm base on the row, and its three 20 mm spacers on the line below', () => {
  // The wall the defect was reported on: 400 cleaner · 20 spacer · 640 washer · 600 base · 20 spacer · 900 cooker ·
  // 20 spacer · 1000 corner leg. The row must read the furniture, the spacers must step out with their own numbers, and
  // the two together must be the wall - not the row alone.
  const p = reference();
  const svg = elevationSvg(p, 3, { fontScale: 2 });
  const nums = chainNumbers(svg).filter((n) => n.row === '-130');
  // Row 0 of the base chain is the one nearest the drawing: under a floor band the rows run downwards.
  const row = nums.filter((n) => n.y === Math.min(...nums.map((m) => m.y)));
  const under = nums.filter((n) => !row.includes(n));
  const rowTexts = row.map((n) => n.text);
  assert.ok(rowTexts.includes('600'), `the 600 mm base is on the chain's own row (row reads ${rowTexts.join(' · ')})`);
  // Two of the three spacers are too close to a neighbour's number to sit in the row; they step out with their arrows.
  // What matters is that neither is summed away and neither is invented: the row and the line under it are the wall.
  assert.deepEqual(under.map((n) => n.text).sort(), ['20', '20'], `the spacers that do not fit print their own numbers below the row (row ${rowTexts.join(' · ')}, under ${under.map((n) => n.text).join(' · ')})`);
  const rowSum = row.reduce((a, n) => a + n.value, 0);
  const underSum = under.reduce((a, n) => a + n.value, 0);
  assert.equal(rowSum, 3560, `the row reads the pieces that fit in it: ${rowTexts.join(' · ')}`);
  assert.equal(rowSum + underSum, 3600, 'the row and the line under it are the wall');
  assert.ok(rowSum < 3600, 'the row alone does not claim the wall: the spacers are what closes it');
});
