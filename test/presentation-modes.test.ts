/* The display-mode table, and the one rule it exists to hold: a mode switch rebuilds nothing.
 *
 * What went wrong before this table: `technical` and `flat` were two booleans with two functions that each turned the
 * other off, so a third mode had nowhere to stand; and `ThreeView` cleared its whole mesh map whenever the drawing was
 * switched on or off. Measured on his own kitchen (360x800, DPR 2): 4,363 new GL buffers and 7,665 draw calls to put
 * the same geometry back, every time he pressed the button.
 *
 * These tests hold the table and the paint pass as pure functions, with real `three` objects and no WebGL: what is
 * pinned is that a switch touches materials and layers, never the list of meshes.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import {
  PRESENTATIONS, TAB_MODES, modeFrom, isDrawing, paintPresentation, unpaint, hideDecorations, drawingMaterials,
  clearEdgeCache, type Presentation,
} from '../src/ui/three/presentation';
import { DEFAULT_VIEW_3D, setPresentation, withFlat, withFullShot, withTechnical } from '../src/ui/viewMode';

/** A stand-in for one painted surface: a mesh with a name, a finish and the drawing's own surface rule. */
function surface(name: string, kind: 'solid' | 'hide' | 'keep' = 'solid', opts: { unitId?: string; map?: boolean } = {}): THREE.Mesh {
  const material = new THREE.MeshStandardMaterial({ color: 0x8c7a55 });
  if (opts.map) material.map = new THREE.Texture();
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), material);
  mesh.name = name;
  mesh.userData.tech = kind;
  if (opts.unitId) mesh.userData.unitId = opts.unitId;
  return mesh;
}

function scene(): Map<string, THREE.Object3D> {
  const map = new Map<string, THREE.Object3D>();
  map.set('floor', surface('floor'));
  map.set('wall-0', surface('wall-0'));
  map.set('body', surface('body', 'solid', { unitId: 'u1' }));
  map.set('door-0', surface('door-front1', 'solid', { unitId: 'u1' }));
  map.set('ceiling', surface('ceiling', 'hide'));
  map.set('wash', surface('contact-ao', 'solid', { map: true }));
  return map;
}

test('every mode the tab offers is a row of the table, named the way the office measures it', () => {
  assert.deepEqual(TAB_MODES, ['top', 'elevation', 'wireframe', 'hidden', 'flat']);
  const seen = new Set<string>();
  for (const mode of Object.keys(PRESENTATIONS) as Presentation[]) {
    const spec = PRESENTATIONS[mode];
    assert.ok(spec.testId.startsWith('viewmode-'), `${mode}: the control carries its own name`);
    assert.ok(!seen.has(spec.testId), `${mode}: two modes cannot share a control`);
    seen.add(spec.testId);
    assert.ok(spec.note.length > 20, `${mode}: a row says what it is for`);
  }
  assert.equal(PRESENTATIONS.lit.testId, 'viewmode-lit', 'the lit render has a row even though the tab does not offer it');
});

test('the two old booleans still name the same two modes, and neither of them is the lit render', () => {
  assert.equal(modeFrom({ technical: true, flat: false }), 'technical');
  assert.equal(modeFrom({ technical: false, flat: true }), 'flat');
  assert.equal(modeFrom({ technical: false, flat: false }), 'lit', 'the export asks for the lit render by turning both off');
  assert.equal(modeFrom({ presentation: 'hidden', technical: true, flat: true }), 'hidden', 'the table wins over the leftovers');
});

test('the drawings have no light and no shadow map, and the lit render has both', () => {
  for (const mode of ['top', 'elevation', 'wireframe', 'hidden', 'technical'] as Presentation[]) {
    assert.equal(PRESENTATIONS[mode].lights, false, `${mode} is a drawing: it has no light in it`);
    assert.equal(PRESENTATIONS[mode].shadow, false, `${mode}: a shadow map on a drawing is 4.2 M texels of nothing`);
  }
  assert.equal(PRESENTATIONS.flat.lights, false);
  assert.equal(PRESENTATIONS.flat.shadow, false, 'flat colour has nothing to cast a shadow on');
  assert.equal(PRESENTATIONS.lit.lights, true);
  assert.equal(PRESENTATIONS.lit.shadow, true);
  assert.equal(isDrawing('technical'), true);
  assert.equal(isDrawing('flat'), false);
});

test('a switch paints the meshes that are there and builds none', () => {
  clearEdgeCache();
  const map = scene();
  const before = [...map.entries()].map(([k, m]) => [k, m] as const);
  const ids = before.map(([, m]) => m.id);

  for (const mode of ['technical', 'flat', 'technical', 'hidden', 'wireframe', 'flat'] as Presentation[]) {
    unpaint(map);
    paintPresentation(map, mode, { transparent: false });
    assert.equal(map.size, before.length, `${mode}: the map is the same size`);
    assert.deepEqual([...map.keys()], before.map(([k]) => k), `${mode}: the same parts, in the same order`);
    assert.deepEqual([...map.values()].map((m) => m.id), ids, `${mode}: not one mesh was replaced`);
  }
});

test('the drawing hands every surface the drawing material, and puts the finish back on the way out', () => {
  clearEdgeCache();
  const map = scene();
  const body = map.get('body') as THREE.Mesh;
  const own = body.material;
  unpaint(map);
  paintPresentation(map, 'technical', { transparent: false });
  assert.equal(body.material, drawingMaterials().solid, 'a carcass is white on paper');
  assert.equal((map.get('door-0') as THREE.Mesh).material, drawingMaterials().door, 'a front keeps its own weight');
  assert.equal((map.get('ceiling') as THREE.Mesh).visible, false, 'the reference drawing is open-topped');
  // The washes of light are taken off by `hideDecorations`, on the materials the build gave them, before this pass:
  // after it every surface wears the drawing's white and a wash can no longer be told from a wall.
  assert.equal((map.get('wash') as THREE.Mesh).visible, true, 'the paint pass does not guess which surfaces are washes');
  const room = new THREE.Group();
  for (const [, m] of map) room.add(m);
  hideDecorations(room, true);
  assert.equal((map.get('wash') as THREE.Mesh).visible, false, 'a wash of light is not a line');
  assert.equal((map.get('body') as THREE.Mesh).visible, true, 'a carcass with a grain map is a surface, not a wash');
  hideDecorations(room, false);
  assert.equal((map.get('wash') as THREE.Mesh).visible, true, 'the colouring puts the light back');
  unpaint(map);
  assert.equal(body.material, own, 'the finish the mesh was built with comes back');
  // The slab is the one surface a paint pass does not put back: its visibility belongs to the ceiling rule in the
  // camera pass, which is the only thing that knows where the camera stands. Restoring it here laid a lid over the
  // colouring — 17.7% of the frame, measured against the build before the table.
  assert.equal((map.get('ceiling') as THREE.Mesh).visible, false, 'the slab stays off until the ceiling rule says otherwise');
});

test('a see-through carcass is the drawing option, and the fronts stay opaque', () => {
  clearEdgeCache();
  const map = scene();
  unpaint(map);
  paintPresentation(map, 'technical', { transparent: true });
  assert.equal((map.get('body') as THREE.Mesh).material, drawingMaterials().ghost);
  assert.equal((map.get('door-0') as THREE.Mesh).material, drawingMaterials().door, 'a glass door is the unit\'s job');
});

test('the outlines are made once and reused, so a second switch into the drawing costs no new geometry', () => {
  clearEdgeCache();
  const map = scene();
  unpaint(map);
  const first = paintPresentation(map, 'technical', { transparent: false });
  assert.ok(first.edged > 0, 'the drawing carries outlines');
  const body = map.get('body') as THREE.Mesh;
  const lines = body.getObjectByName('body-edges') as THREE.LineSegments;
  assert.ok(lines, 'the outline is a child of the part it belongs to');
  const geometry = lines.geometry;
  unpaint(map);
  assert.equal(body.getObjectByName('body-edges'), undefined, 'leaving the drawing takes the outline off the mesh');
  paintPresentation(map, 'technical', { transparent: false });
  const again = body.getObjectByName('body-edges') as THREE.LineSegments;
  assert.equal(again.geometry, geometry, 'the same outline geometry, not a second one measured again');
});

test('the flat colouring asks for the flat material and nothing else', () => {
  clearEdgeCache();
  const map = scene();
  unpaint(map);
  paintPresentation(map, 'flat', { transparent: false });
  const body = map.get('body') as THREE.Mesh;
  assert.equal((body.material as THREE.Material).userData.flat, true, 'flat colour is a basic material, so it lights nothing');
  assert.equal((map.get('ceiling') as THREE.Mesh).visible, true, 'the slab is a surface like any other in the colouring');
});

test('the tab\'s own state has one mode, and the two old booleans follow it', () => {
  assert.equal(DEFAULT_VIEW_3D.presentation, 'technical');
  const flat = setPresentation(DEFAULT_VIEW_3D, 'flat');
  assert.equal(flat.presentation, 'flat');
  assert.equal(flat.technical, false);
  assert.equal(flat.flat, true);
  assert.equal(flat.ceiling, true, 'a coloured room keeps its ceiling');
  const hidden = setPresentation(flat, 'hidden');
  assert.equal(hidden.presentation, 'hidden');
  assert.equal(hidden.technical, false, 'only the technical row is the technical view');
  assert.equal(hidden.flat, false);
  assert.equal(hidden.ceiling, false, 'every drawing is read from above, so none of them keeps the slab');
  // The old switches are the same two moves, and they cannot reach the lit render.
  assert.equal(withTechnical(DEFAULT_VIEW_3D, false).presentation, 'flat');
  assert.equal(withFlat(flat, false).presentation, 'technical');
  assert.equal(withFullShot(hidden).presentation, 'hidden', '«لقطة كاملة» moves the camera, never the mode');
});

test('the view no longer rebuilds its meshes to change a mode', () => {
  const src = readFileSync(new URL('../src/ui/ThreeView.tsx', import.meta.url), 'utf8');
  // The one `clear()` left is the teardown, where the meshes are being disposed anyway: a second one is a switch.
  assert.equal(src.split('meshes.current.clear()').length - 1, 1, 'a mode switch cleared the mesh map, which is what rebuilt the kitchen');
  assert.ok(!/techMode\.current\s*!==/.test(src), 'the old "a different material set, so rebuild" block is back');
  assert.ok(src.includes('paintPresentation(meshes.current, mode'), 'the mode is a paint pass over the meshes that are there');
  // And the geometry must not be a function of the mode either: `internals` used to be `technical === true`.
  assert.ok(!/internals:\s*swing !== 'closed'/.test(src), 'the inside of a carcass is built for every mode');
  assert.ok(!/\[project, showsInside, swing, selected, technical\]/.test(src), 'the scene data still depends on the mode');
});

test('the paint pass runs when the mode changes: the button and the picture cannot disagree', () => {
  // «ملوّن» changed the state, changed the mode, and the picture did not move a pixel: the paint pass lives inside the
  // room's build effect and `mode` was not one of its dependencies, so nothing that reads the mode ever ran again
  // (owner, 31 Dec). The effect is React wiring inside a component with a WebGL scene; the one thing a test can hold is
  // that the dependency list still carries the mode the pass reads.
  //
  // The pass was then the tail of the build effect, and `mode` was in that effect's list, so every press built the room
  // again: four parts and 59 GL buffers per switch, measured. It now has an effect of its own, and the two halves of
  // the rule are separate claims: the build must NOT run on a mode switch, and the pass MUST.
  const src = readFileSync(new URL('../src/ui/ThreeView.tsx', import.meta.url), 'utf8');
  const pass = src.indexOf('modePaint.current = paintTail;');
  assert.ok(pass > 0, 'the paint pass is still kept for the mode effect');
  const deps = [...src.matchAll(/\}, \[([^\]]*)\]\);/g)].map((m) => ({ at: m.index!, list: m[1]! }));
  const build = deps.filter((d) => d.at > pass).sort((a, b) => a.at - b.at)[0];
  assert.ok(build, 'the effect that builds has a dependency list');
  assert.ok(!/\bmode\b/.test(build!.list), `the build effect still runs on a mode switch: [${build!.list}]`);
  assert.ok(/spec\.lights/.test(build!.list), 'the one thing the mode decides in the build is whether the strips get lights');
  const paint = src.indexOf('modePaint.current?.();');
  assert.ok(paint > 0, 'a mode effect runs the pass on its own');
  const painter = deps.filter((d) => d.at > paint).sort((a, b) => a.at - b.at)[0];
  assert.ok(painter, 'the effect that paints has a dependency list');
  assert.ok(/\bmode\b/.test(painter!.list), `the effect that paints does not re-run when the mode changes: [${painter!.list}]`);
});

test('the mode bar offers only the modes that are built', () => {
  const src = readFileSync(new URL('../src/ui/ThreeView.tsx', import.meta.url), 'utf8');
  assert.ok(/TAB_MODES\] as Presentation\[\]\)\.filter\(\(m\) => PRESENTATIONS\[m\]\.stage === 'done'\)/.test(src),
    'the bar filters the owner’s list to the modes whose stage is done');
});
