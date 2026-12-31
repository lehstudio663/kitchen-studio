import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { unitDetailNumbers, detailPageTitle } from '../src/render2d/unitDetailSvg';
import { cornerLeaves, cornerMechOf, cornerMechInfo, CORNER_LEAF_GAP } from '../src/core/corner';
import type { CornerUnit, Project } from '../src/core/types';

const corner = (over: Partial<CornerUnit> = {}): CornerUnit => ({
  shape: 'corner', id: 'c', name: 'ركنة L', category: 'base', vertex: 0, legA: 1000, legB: 1000,
  depthA: 600, depthB: 600, height: 820, elevation: 0, cornerKind: 'lFold', ...over,
} as CornerUnit);
const proj = (u: CornerUnit): Project => ({
  schemaVersion: 1, id: 'p', name: 'p', ceilingHeight: 2700, wallThickness: 100,
  room: [{ x: 0, y: 0 }, { x: 4000, y: 0 }, { x: 4000, y: 3000 }, { x: 0, y: 3000 }],
  openings: [], columns: [], settings: { windowClearance: 0, minUnitWidth: 200 }, units: [u],
  worktop: { thickness: 30, frontOverhang: 20, sideOverhang: 0 }, points: [],
} as Project);
const r = (n: number) => Math.round(n * 10) / 10;

test('a corner face is where its pieces end, never the sum of their positions', () => {
  // Two 397.5 leaves with the owner's 2.5 reveal: 2.5 + 397.5 + 2.5 + 397.5 + 2.5 = 802.5.
  const n = unitDetailNumbers(proj(corner()), corner());
  // Half millimetres are printed, not rounded: 397.5 + 397.5 + 3 x 2.5 = 802.5.
  assert.equal(n.widthMm, 802.5, 'the folded pair flattened');
  // It was 1202.5 on the old line (the last leaf's offset counted twice) and 3603 once `along` became the corner's own
  // offset. Neither is a face.
  assert.notEqual(n.widthMm, 1203);
  assert.notEqual(n.widthMm, 3603);
});

test('a single face - the 135 door or the drawer fronts - is the face, and its pieces sit inside it', () => {
  const chamfer = corner({ cornerKind: 'chamfer135', legA: 900, legB: 900 });
  const chord = Math.hypot(900 - 600, 900 - 600);
  const n = unitDetailNumbers(proj(chamfer), chamfer);
  assert.ok(Math.abs(n.widthMm - chord) <= 0.1, `the face is the diagonal (${n.widthMm} vs ${chord.toFixed(2)})`);
  const leaf = cornerLeaves(chamfer)[0]!;
  assert.ok(Math.abs((n.widthMm - leaf.width) - 2 * CORNER_LEAF_GAP) <= 1, 'and the door is the face less its two reveals');
  // The drawer corner: three fronts of the same width, all on the one face, so the face is still the diagonal.
  const drawers = corner({ cornerKind: 'chamfer135', legA: 900, legB: 900, mech: 'drawers', drawers: 3 } as Partial<CornerUnit>);
  const dn = unitDetailNumbers(proj(drawers), drawers);
  const leaves = cornerLeaves(drawers);
  if (cornerMechInfo(cornerMechOf(drawers)).door === 'drawers') {
    assert.ok(leaves.length >= 1);
    assert.ok(Math.abs(dn.widthMm - chord) <= 0.1, 'the face does not grow with the number of drawers');
  }
});

test('the detail title names the mechanism the drawing shows, not the stored name', () => {
  const fold = corner({ name: 'ركنة L بضلفتين' });
  assert.match(detailPageTitle(proj(fold), 'c') ?? '', /بضلفتين/);
  // A corner called «بضلفتين» whose fronts are drawers says so.
  const drawers = corner({ name: 'ركنة L بضلفتين', mech: 'drawers', drawers: 3 } as Partial<CornerUnit>);
  const title = detailPageTitle(proj(drawers), 'c') ?? '';
  if (cornerMechInfo(cornerMechOf(drawers)).door === 'drawers') {
    assert.match(title, /بأدراج/);
    assert.ok(!title.includes('بضلفتين'), title);
  }
  // A straight unit keeps its own name.
  const straight = { shape: 'straight', id: 's', name: 'قاعدة', category: 'base', wall: 0, along: 0, width: 600, depth: 600, height: 900, elevation: 0 } as never;
  assert.match(detailPageTitle({ ...proj(fold), units: [straight] }, 's') ?? '', /قاعدة/);
});

test('every corner in every stored kitchen: the face is the span of its pieces, and the pieces are inside it', () => {
  for (const f of readdirSync('test/fixtures').filter((x) => x.endsWith('.kcad.json'))) {
    const p = JSON.parse(readFileSync(join('test/fixtures', f), 'utf8')) as Project;
    for (const u of p.units.filter((x) => x.shape === 'corner') as CornerUnit[]) {
      const n = unitDetailNumbers(p, u);
      const leaves = cornerLeaves(u);
      const widest = Math.max(...leaves.map((l) => l.width));
      assert.ok(n.widthMm >= Math.round(widest), `${f} ${u.id}: the face holds its widest piece`);
      assert.ok(n.widthMm <= u.legA + u.legB, `${f} ${u.id}: the face is not a sum of legs (${n.widthMm})`);
    }
  }
});

test('every front on a corner page sits inside the face it is drawn on', () => {
  // The face shrank from 3603 to 803 while the leaves kept their old x, which would have put the second leaf a metre
  // past the edge of the cabinet. The rule: every piece inside the face, on every corner in every stored kitchen.
  for (const f of readdirSync('test/fixtures').filter((x) => x.endsWith('.kcad.json'))) {
    const p = JSON.parse(readFileSync(join('test/fixtures', f), 'utf8')) as Project;
    for (const u of p.units.filter((x) => x.shape === 'corner') as CornerUnit[]) {
      const n = unitDetailNumbers(p, u);
      for (const fr of n.fronts) {
        assert.ok(fr.xMm >= 0, `${f} ${u.id}: ${fr.kind} starts before the face (${fr.xMm})`);
        assert.ok(fr.xMm + fr.widthMm <= n.widthMm + 0.05, `${f} ${u.id}: ${fr.kind} runs past the face (${fr.xMm}+${fr.widthMm} > ${n.widthMm})`);
        assert.ok(fr.fromBottomMm >= 0 && fr.fromBottomMm + fr.heightMm <= u.height, `${f} ${u.id}: ${fr.kind} is outside the height`);
      }
    }
  }
});

test('a drawer corner says where each drawer starts, not «from the bottom 0» three times', () => {
  const drawers = corner({ cornerKind: 'chamfer135', legA: 900, legB: 900, mech: 'drawers', drawers: 3, height: 900 } as Partial<CornerUnit>);
  const n = unitDetailNumbers(proj(drawers), drawers);
  const fronts = n.fronts.filter((f) => f.kind === 'ضلفة قطرية');
  assert.ok(fronts.length >= 2, `the drawer corner has fronts (${fronts.length})`);
  const froms = fronts.map((f) => f.fromBottomMm);
  assert.ok(froms.some((y) => y > 0), `the drawer fronts start at different heights: ${froms.join(', ')}`);
  assert.equal(new Set(froms).size, froms.length, 'each one at its own height');
});
