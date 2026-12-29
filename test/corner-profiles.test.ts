import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cutListRows } from '../src/render2d/cutListSvg';
import { createProject } from '../src/model/project';
import { newUnitOr } from '../src/ui/logic';
import { cornerFronts } from '../src/core/fronts';
import { frontsOf } from '../src/core/fronts2';
import type { Project } from '../src/core/types';

/**
 * «بروفايلات أبواب الركنات ناقصة من قايمة القص — ٥ بارات مرسومة مش في القايمة، وw04 في القايمة مش مرسوم = ٤ بارات
 * فرق».
 *
 * A leaf with an integrated handle is cut from a profile as long as the leaf is wide, and a corner unit's leaves are
 * leaves like any other. The corner branch of the cut list used to `continue` past the profile block, so the corner's
 * profiles were drawn in the 3D and never appeared on the sheet the workshop cuts from. This holds the count both
 * ways: every profile the drawing carries is on the list, and the list carries none the drawing does not.
 */

const rowsFor = (p: Project) => cutListRows(p).filter((r) => r.bar === 'بروفايل');

/** Every leaf that carries an integrated profile, straight off the same functions the drawing reads. */
const wantedProfiles = (p: Project): number => {
  let n = 0;
  for (const u of p.units as unknown as Array<Record<string, unknown>>) {
    if (u.panel) continue;
    const unit = u as unknown as Parameters<typeof frontsOf>[0];
    if (u.shape === 'corner') {
      if (u.handleStyle === 'integrated') n += cornerFronts(unit as never).length;
      continue;
    }
    if (u.category === 'appliance') continue;
    if (u.handleStyle === 'integrated') n += frontsOf(unit).filter((f) => f.kind !== 'panel').length;
  }
  return n;
};

test("a corner unit's profiles are on the cut list, one per leaf", () => {
  const p = createProject({ name: 'corner-profiles', width: 4100, length: 3600 });
  const corner = {
    shape: 'corner', id: 'c', name: 'ركنة', category: 'base', vertex: 0,
    legA: 900, legB: 900, depthA: 600, depthB: 600, height: 900, elevation: 0,
    cornerKind: 'lFold', handleStyle: 'integrated',
  };
  const withCorner: Project = { ...p, units: [corner as never] };
  const leaves = cornerFronts(corner as never).length;
  assert.ok(leaves >= 2, `the corner has its two legs (got ${leaves})`);
  const rows = rowsFor(withCorner);
  const cut = rows.reduce((a, r) => a + r.count, 0);
  assert.equal(cut, leaves, `the list carries ${cut} profiles for ${leaves} leaves`);
  assert.equal(wantedProfiles(withCorner), cut, 'and the drawing wants exactly those');
});

test('a kitchen of plain leaves carries no profiles at all', () => {
  const p = createProject({ name: 'plain', width: 4100, length: 3600 });
  const base = newUnitOr(p, 'base', 0, 'قاعدة').unit!;
  assert.equal(rowsFor({ ...p, units: [{ ...base, handleStyle: 'bar' } as never] }).length, 0);
});
