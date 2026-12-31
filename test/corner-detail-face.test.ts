import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { deserializeProject } from '../src/model/project';
import { unitDetailNumbers } from '../src/render2d/unitDetailSvg';
import { cornerFronts } from '../src/core/fronts';

/**
 * The detail page drew a corner's LEG as its face. «تفصيل وحدة — ركنة (600×800)» showed one 305x794 leaf on a 600 mm
 * face, which reads as a door on half a face - the workshop read it as two leaves of 305 and reported a 610 door on a
 * 600 box. The face is the span the leaves take: the diagonal for the 135 corner, the two legs flattened for the
 * folding pair. Both corners are in the workshop's own file, so this runs on their project, not on one a test built.
 */
const p = deserializeProject(readFileSync('test/fixtures/kitchen-fixture-L3500x2800.kcad.json', 'utf8'));

for (const id of ['corner0', 'corner0u']) {
  test(`${id}: the face is the span its leaves take, and every leaf fits inside it`, () => {
    const u = p.units.find((x) => x.id === id);
    assert.ok(u, `${id} must be in the fixture`);
    assert.equal(u.shape, 'corner');
    const cu = u as Extract<typeof u, { shape: 'corner' }>;
    const n = unitDetailNumbers(p, u);
    const leaves = cornerFronts(u);
    assert.equal(leaves.length, 1, 'a 135 corner has one door across the diagonal');
    const leaf = leaves[0]!;
    // The chamfer's face is its diagonal: hypot(legA - depthB, legB - depthA).
    const across = Math.hypot(cu.legA - cu.depthB, cu.legB - cu.depthA);
    assert.ok(Math.abs(n.widthMm - across) <= 1, `face ${n.widthMm} must be the diagonal ${across.toFixed(3)}`);
    // The invariant that was missing everywhere: the leaf plus its gaps fits inside the face it hangs on.
    assert.ok(leaf.along + leaf.width + leaf.along <= n.widthMm + 0.5, `leaf ${leaf.width.toFixed(3)} does not fit ${n.widthMm}`);
    for (const fr of n.fronts) {
      assert.ok(fr.xMm + fr.widthMm <= n.widthMm, `${fr.kind} runs past the face`);
    }
  });
}
