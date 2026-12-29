import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { migrateProject } from '../src/model/project';
import { carriesWorktop, worktopSlabs } from '../src/core/worktop';
import { applianceParts } from '../src/core/applianceParts';
import { exportScene } from '../src/render3d/sceneExport';
import { unitFootprint, unitZ } from '../src/core/units';
import type { Project, Unit } from '../src/core/types';

const his = (): Project => migrateProject(JSON.parse(readFileSync(new URL('./fixtures/user-kitchen-4100x3600.kcad.json', import.meta.url), 'utf8')));
const cues = (p: Project, u: Unit): string[] => applianceParts(p, u).map((b) => b.cue);

test('the older «حوض» carries a worktop with a real opening centred on it', () => {
  const p = his();
  const sink = p.units.find((u) => u.id === 'u_us18sj5f')!;
  assert.equal(sink.category, 'appliance', 'his file has the older sink item, not the dedicated unit');
  assert.ok(carriesWorktop(sink), 'the counter runs over it');
  const slab = worktopSlabs(p).find((s) => s.unitId === sink.id)!;
  assert.ok(slab, 'the slab over the sink exists instead of a bare 800 mm gap in the counter');
  assert.equal(slab.holes?.length, 1);
  const xs = slab.holes![0]!.map((q) => q.x);
  assert.ok(Math.abs((Math.min(...xs) + Math.max(...xs)) / 2 - 2050) < 1, 'the opening is centred on the unit at 2050');
  assert.ok(Math.min(...xs) > 1650 && Math.max(...xs) < 2450, 'and stays inside the sink unit');
});

test('the bowl, the tap and the water are in the exported scene under that opening', () => {
  const sc = exportScene(his()) as unknown as { baseDetails?: Array<{ unitId: string; cue: string }> };
  const parts = (sc.baseDetails ?? []).filter((b) => b.unitId === 'u_us18sj5f').map((b) => b.cue);
  // The rim is four strips now, not one plate with a hole in it: a plate that relies on the renderer cutting the
  // hole draws the sink as a white board in a dark frame when it does not.
  for (const cue of ['sink-rim-back', 'sink-rim-front', 'sink-rim-left', 'sink-rim-right', 'sink-basin-side-back', 'sink-basin-side-left', 'sink-water', 'sink-tap-post', 'sink-tap-tip', 'sink-soap']) assert.ok(parts.includes(cue), cue);
});

test('every appliance in his kitchen carries a body, and every part stays inside its own unit', () => {
  const p = his();
  const expect: Array<[string, string[]]> = [
    ['u_r47i1b1k', ['burner-00', 'burner-01', 'burner-10', 'burner-11', 'oven-door', 'oven-window', 'knob-strip']],
    ['u_swtufwub', ['plinth-grille']],
    ['u_u3sepz76', ['control-strip']],
    ['u_fiaz7m7k', ['canopy']],
  ];
  for (const [id, wanted] of expect) {
    const u = p.units.find((x) => x.id === id)!;
    const got = cues(p, u);
    for (const c of wanted) assert.ok(got.includes(c), `${u.name}: ${c}`);
    const fp = unitFootprint(p.room, u);
    const [z0, z1] = unitZ(u);
    const xs = fp.map((q) => q.x), ys = fp.map((q) => q.y);
    for (const part of applianceParts(p, u)) {
      // A hob is the one part that is meant to leave the carcass: it sits on the worktop, not at the top of the
      // 850 mm box, and his cooker's top is below the counter. Every other part stays inside its unit.
      const onWorktop = part.cue.startsWith('hob-') || part.cue.startsWith('burner') || part.cue.startsWith('grate');
      // The hood's duct is the second part meant to leave its unit: it runs up through the box above the hood to the
      // ceiling, because that is where the smoke goes. Its own test holds the numbers (`hood-duct.test.ts`).
      const duct = part.cue === 'chimney';
      const topLimit = duct ? 10000 : onWorktop ? 1000 : z1 + 5;
      assert.ok(part.z0 >= z0 - 0.5 && part.z1 <= topLimit, `${u.name} ${part.cue}: height inside the unit`);
      assert.ok(part.z1 - part.z0 > 0, `${u.name} ${part.cue}: has a height`);
      for (const q of part.points) {
        assert.ok(q.x >= Math.min(...xs) - 30 && q.x <= Math.max(...xs) + 30, `${u.name} ${part.cue}: inside the width`);
        assert.ok(q.y >= Math.min(...ys) - 30 && q.y <= Math.max(...ys) + 30, `${u.name} ${part.cue}: inside the depth`);
        assert.ok(Math.hypot(q.x - part.points[0]!.x, q.y - part.points[0]!.y) < 4000, `${u.name} ${part.cue}: sane point`);
      }
    }
  }
});

test('a plain cabinet or a separator gets no appliance body', () => {
  const p = his();
  for (const u of p.units.filter((x) => x.category === 'base' || x.panel)) assert.deepEqual(cues(p, u), [], u.name);
});
