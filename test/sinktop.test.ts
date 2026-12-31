import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { frontsOf } from '../src/core/fronts2';
import { sinkTopHeight, SINK_FIXED_HEIGHT } from '../src/core/baseDetails';
import { elevationSvg } from '../src/render2d/elevationSvg';
import { exportScene } from '../src/render3d/sceneExport';
import { sceneGroup } from '../src/render3d/glb';
import type { Project, Unit } from '../src/core/types';

const project = JSON.parse(readFileSync(new URL('./fixtures/user-kitchen-4100x3600.kcad.json', import.meta.url), 'utf8')) as Project;
const sink = project.units.find((u) => u.id === 'u_us18sj5f')! as Unit;

test('his sink unit is a fixed strip at the top with two doors under it', () => {
  // His own file records a 200 mm drawer front at the top of the sink. That drawer is a different part of the cabinet
  // and is not the fixed strip: the strip is SINK_FIXED_HEIGHT, 65, from his own unit. The 200 was the only number
  // anyone had and won by default, so the sheet printed a 200 mm panel over a 65 mm strip (workshop review, defect 3).
  assert.equal(sinkTopHeight(sink), 65);
  const fronts = frontsOf(sink);
  assert.equal(fronts.filter((f) => f.kind === 'panel').length, 1, 'one fixed strip');
  assert.equal(fronts.filter((f) => f.kind === 'leaf').length, 2, 'two doors');
  const strip = fronts.find((f) => f.kind === 'panel')!;
  const doors = fronts.filter((f) => f.kind === 'leaf');
  // PANEL_GAP is 2.5 now, not 2: the strip's top edge is 900 - 2.5 = 897.5, and the doors start at 80 + 2.5 = 82.5
  // (this sink unit stands on the 80 plinth like every base).
  assert.equal(strip.y + strip.height, sink.height - 2.5, 'the strip is at the very top');
  assert.ok(strip.y > Math.max(...doors.map((d) => d.y + d.height)), 'the strip is above both doors');
  // This unit stands at an elevation, so its body starts at 0 and the plinth is a separate part under it: the doors
  // start one PANEL_GAP (2.5, was 2) above the body's own bottom.
  assert.equal(doors[0]!.y, 2.5, 'the doors sit on the bottom of the unit, above its plinth');
});

test('a new sink unit with no field reads his 200 mm standard, and the height can be changed', () => {
  const fresh = { ...sink, id: 'new', sinkTop: undefined, drawers: 0, drawerHeights: undefined } as Unit;
  assert.equal(sinkTopHeight(fresh), SINK_FIXED_HEIGHT);
  assert.equal(sinkTopHeight({ ...fresh, sinkTop: { present: true, height: 300 } }), 300);
  assert.equal(sinkTopHeight({ ...fresh, sinkTop: { present: false, height: 200 } }), 0);
  const off = frontsOf({ ...fresh, sinkTop: { present: false, height: 0 } });
  assert.equal(off.filter((f) => f.kind === 'panel').length, 0, 'no strip when it is switched off');
  assert.equal(off.filter((f) => f.kind === 'leaf').length, 2);
});

test('the elevation, the scene file and the GLB all carry the strip and the two doors', () => {
  const svg = elevationSvg(project, 0);
  const leaves = (svg.match(/data-kind="leaf"/g) ?? []).length;
  const strips = (svg.match(/data-kind="sink-fixed-panel"/g) ?? []).length;
  assert.ok(leaves >= 2, 'the doors are drawn');
  assert.ok(strips >= 1, 'the fixed strip is drawn on the wall that carries the sink');
  const scene = exportScene(project);
  const inScene = scene.units3d.find((u) => u.id === 'u_us18sj5f')!;
  assert.equal(inScene.fronts.filter((f) => f.kind === 'panel').length, 1);
  assert.equal(inScene.fronts.filter((f) => f.kind === 'leaf').length, 2);
  // The GLB is built from the same front list, so the exported model carries the strip as its own plate.
  const group = sceneGroup(project);
  const plates: string[] = [];
  group.traverse((o) => { if (o.name.startsWith('u_us18sj5f-front')) plates.push(o.name); });
  assert.equal(plates.length, 3, 'the GLB carries the strip and the two doors');
});
