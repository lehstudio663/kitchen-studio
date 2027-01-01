/* م٣: the wireframe is ONE merged layer, not a line per edge.
 *
 * His kitchen is 41 boxes and 583 polygons, and the plan for this mode is explicit: one `LineSegments` for the whole
 * room. The reason is counted — measured on his own project the layer holds 12,498 segments and the frame's draw calls
 * went from 282 (technical, one outline per part) to 263 (wireframe, one outline for the room). A mesh per edge would
 * have been 624 more draw calls on the phone whose problem is draw calls.
 *
 * What is held here: one object, every part in it, and a room that changed rebuilds it while a mode that changed does
 * not.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { mergedEdges, disposeEdgeLayer } from '../src/ui/three/edgeLayer';
import { clearEdgeCache } from '../src/ui/three/presentation';

function box(name: string, x: number): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
  m.name = name;
  m.position.set(x, 0, 0);
  return m;
}

test('one object holds every part: two boxes are one buffer, twenty-four segments', () => {
  clearEdgeCache();
  const a = box('a', 0), b = box('b', 2);
  const layer = mergedEdges([a, b], 'k');
  assert.equal(layer.object.isLineSegments, true, 'the layer is a LineSegments');
  assert.equal(layer.segments, 24, 'a box has twelve edges and there are two boxes');
  const pos = layer.object.geometry.getAttribute('position');
  assert.equal(pos.count, 48, 'two vertices for each of the 24 segments, in one attribute');
  // The parts are placed: the second box's edges are two metres from the first's, in world space.
  const xs: number[] = [];
  for (let i = 0; i < pos.count; i += 1) xs.push(pos.getX(i));
  assert.ok(Math.min(...xs) < 0 && Math.max(...xs) > 2, 'the merged buffer carries the parts where they stand');
  disposeEdgeLayer(layer);
});

test('a part that is not drawn is not in the layer', () => {
  clearEdgeCache();
  const a = box('a', 0), b = box('b', 2);
  b.visible = false;
  const layer = mergedEdges([a, b], 'k');
  assert.equal(layer.segments, 12, 'a hidden part contributes no edges');
  disposeEdgeLayer(layer);
});

test('the layer is built for the room, never for the mode', () => {
  const src = readFileSync(new URL('../src/ui/ThreeView.tsx', import.meta.url), 'utf8');
  assert.ok(/const key = `\$\{dataRev\.current\}\|\$\{layoutKey\}\|\$\{meshes\.current\.size\}`/.test(src),
    'the layer is keyed by the room it was built from');
  assert.ok(/if \(!edgeLayer\.current \|\| edgeLayer\.current\.key !== key\)/.test(src),
    'a switch that does not change the room does not rebuild the layer');
  assert.ok(/mode === 'wireframe' \|\| mode === 'hidden'/.test(src), 'the layer serves both line modes');
  assert.ok(/layer\.object\.material = spec\.edges === 'hidden-line' \? mats\.mergedHidden : mats\.mergedAll/.test(src),
    'a mode swaps the material, not the geometry');
  assert.ok(/own\.visible = false/.test(src), 'the parts\' own outlines come out while the merged layer is in');
  // And the layer is not a mesh in the map: the mode-switch count must not see it.
  assert.ok(!/meshes\.current\.set\([^)]*merged-edges/.test(src), 'the layer is not a mesh of the room');
});

test('the two line modes are on the bar, and the wireframe is a drawing with every edge', async () => {
  const { PRESENTATIONS, TAB_MODES } = await import('../src/ui/three/presentation');
  assert.equal(PRESENTATIONS.wireframe.stage, 'done', 'wireframe is offered');
  assert.equal(PRESENTATIONS.wireframe.edges, 'all', 'every edge, hidden ones drawn too');
  assert.equal(PRESENTATIONS.hidden.edges, 'hidden-line', 'hidden removes them by depth, not by sorting');
  assert.ok(TAB_MODES.includes('wireframe') && TAB_MODES.includes('hidden'));
});

test('the wireframe is built from the room, not from the triangulation', async () => {
  const { wireframeEdges, polygonArea, WIREFRAME_MIN_FACE_MM2 } = await import('../src/ui/three/edgeLayer');
  const box = { min: { x: 0, y: 0, z: 0 }, max: { x: 600, y: 500, z: 900 } };
  const big = { points: [{ x: 0, y: 0 }, { x: 600, y: 0 }, { x: 600, y: 700 }, { x: 0, y: 700 }], z0: 900, z1: 930 };
  const small = { points: [{ x: 0, y: 0 }, { x: 20, y: 0 }, { x: 20, y: 20 }, { x: 0, y: 20 }], z0: 900, z1: 930 };
  assert.equal(polygonArea(big.points), 420000);
  const layer = wireframeEdges({ boxes: [box], polygons: [big, small] }, 'k');
  // Twelve edges for the box, and four for the worktop: a face under 4 cm thick is one rectangle, not a prism.
  assert.equal(layer.segments, 16, `expected 12 box edges and 4 face edges, got ${layer.segments}`);
  // The fitting is not in the drawing at all.
  assert.ok(polygonArea(small.points) < WIREFRAME_MIN_FACE_MM2, 'a 20 mm square is a fitting');
  // Millimetres become metres: the box is 0.6 x 0.5 x 0.9, and nothing is left in millimetres.
  const pos = layer.object.geometry.getAttribute('position');
  let max = 0;
  for (let i = 0; i < pos.count; i += 1) max = Math.max(max, Math.abs(pos.getX(i)), Math.abs(pos.getY(i)), Math.abs(pos.getZ(i)));
  assert.ok(max < 2, `the buffer is in metres: largest coordinate ${max}`);
  layer.object.geometry.dispose();
});

test('glass is not a face in a line drawing, so it never enters the layer', async () => {
  const { wireframeEdges, isGlassFace } = await import('../src/ui/three/edgeLayer');
  assert.equal(isGlassFace('front-glass'), true);
  assert.equal(isGlassFace('display-shelf-glass'), true);
  assert.equal(isGlassFace('front'), false);
  assert.equal(isGlassFace(undefined), false);
  const pane = { points: [{ x: 0, y: 0 }, { x: 600, y: 0 }, { x: 600, y: 700 }, { x: 0, y: 700 }], z0: 1500, z1: 1520, cue: 'front-glass' };
  const leaf = { points: [{ x: 0, y: 0 }, { x: 600, y: 0 }, { x: 600, y: 700 }, { x: 0, y: 700 }], z0: 1500, z1: 1520, cue: 'front' };
  assert.equal(wireframeEdges({ boxes: [], polygons: [pane] }, 'k').segments, 0, 'a pane draws nothing');
  assert.equal(wireframeEdges({ boxes: [], polygons: [leaf] }, 'k').segments, 4, 'a leaf draws its rectangle');
});

test('hidden removes the lines the surfaces cover, and the fill is pushed back so the lines stand on it', async () => {
  const { PRESENTATIONS, drawingMaterials } = await import('../src/ui/three/presentation');
  const { readFileSync } = await import('node:fs');
  assert.equal(PRESENTATIONS.hidden.stage, 'done', 'the mode is offered');
  assert.equal(PRESENTATIONS.hidden.edges, 'hidden-line', 'hidden lines are removed by the depth buffer');
  const mats = drawingMaterials();
  assert.equal(mats.mergedHidden.depthTest, true, 'the merged lines test the depth buffer');
  assert.equal(mats.mergedAll.depthTest, false, 'the wireframe draws every line');
  const solid = mats.solid as THREE.MeshBasicMaterial;
  assert.equal(solid.polygonOffset, true, 'the fill is pushed back by a depth unit');
  assert.equal(solid.polygonOffsetFactor, 1);
  assert.equal(solid.depthWrite, true, 'the fill writes the depth the lines are tested against');
  const src = readFileSync(new URL('../src/ui/ThreeView.tsx', import.meta.url), 'utf8');
  assert.ok(/spec\.edges === 'hidden-line' \? mats\.mergedHidden : mats\.mergedAll/.test(src), 'the mode picks the material');
});
