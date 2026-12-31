import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { deserializeProject } from '../src/model/project';
import { buildScene } from '../src/render3d/scene';
import { FRONT_GAP } from '../src/core/fronts';
import { carriesWorktop } from '../src/core/worktop';
import { frontsAreDrawn, frontsOf } from '../src/core/fronts2';

/**
 * «الرخام مش لازق في الوحدة» — a leaf stops FRONT_GAP below the unit's top and the worktop's underside sits exactly on
 * that top, so a 3 mm slot is open at the door plane. On a sink unit the carcass is cut down to the bowl, so the slot
 * had nothing behind it and the paper showed through as a bright line under the worktop's front edge. A top rail closes
 * it. This test asks the scene, not a screenshot.
 */

const p = deserializeProject(readFileSync('test/fixtures/grey-matt.kcad.json', 'utf8'));

test('every unit under a worktop has a rail closing the slot above its leaves', () => {
  const s = buildScene(p, { internals: false } as never) as unknown as { polygons: Array<{ id: string; z0: number; z1: number; unitId?: string }> };
  const withWorktop = p.units.filter((u) => u.shape === 'straight' && carriesWorktop(u) && frontsAreDrawn(u) && frontsOf(u).length);
  assert.ok(withWorktop.length > 0, 'this kitchen has cabinets under a top');
  for (const u of withWorktop) {
    const rail = s.polygons.find((q) => q.id === `${u.id}-top-rail`);
    assert.ok(rail, `${u.name} has a top rail`);
    const top = u.elevation + u.height;
    assert.equal(Math.round(rail!.z1), Math.round(top), `${u.name}: the rail reaches the underside of the top`);
    // FRONT_GAP is 2.5, so the reveal is compared as a measurement, not through Math.round (which turned 2.5 into 3).
    assert.ok(Math.abs((top - rail!.z0) - FRONT_GAP) < 0.5, `${u.name}: and fills exactly the reveal`);
  }
});

test('the sink unit — the one whose carcass is cut for the bowl — is closed too', () => {
  const s = buildScene(p, { internals: false } as never) as unknown as { polygons: Array<{ id: string }> };
  const sink = p.units.find((u) => u.name.includes('حوض'))!;
  assert.ok(sink, 'the fixture has a sink unit');
  assert.ok(s.polygons.some((q) => q.id === `${sink.id}-top-rail`), 'the sink unit gets the rail as well');
});
