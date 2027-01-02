/* The 3D tab's display modes as ONE table.
 *
 * Before this file there were two booleans, `technical` and `flat`, and two functions that disagreed about them
 * (`viewMode.ts`): each one turned the other off, and a third mode had nowhere to stand. The owner's list is five —
 * top · elevation · wireframe · hidden · flat — and the reference program's own SDK lists its display styles as
 * `ViewMode`s, not as camera angles, so the tab is a table of modes over one geometry, not a set of cameras.
 *
 * The rule this table exists to hold: **changing the mode rebuilds nothing.** A switch walks the meshes that are
 * already there and hands each one the material and the layer its mode asks for. The lit material every mesh was born
 * with is kept on the mesh (`userData.litMaterial`) so it can be put back, which is the only state a switch needs.
 *
 * What is NOT here, on purpose: the mode that draws nothing in WebGL (`top`, `elevation`) is the 2D drawing mounted in
 * the tab, and it never reaches this module's paint pass.
 */
import * as THREE from 'three';
import { applyFlat } from './materials';

/** The five the tab offers, plus the lit render the sheet's page asks for. */
export type Presentation = 'top' | 'elevation' | 'wireframe' | 'hidden' | 'technical' | 'flat' | 'lit';

export interface PresentationSpec {
  /** The mode's own control in the tab. The office measures against these names. */
  testId: string;
  /** Drawn by WebGL at all. `top` and `elevation` are the 2D drawings, mounted in the tab instead. */
  webgl: boolean;
  /** What a surface is painted with: its own finish, one flat colour, or the drawing's white. */
  surfaces: 'finish' | 'flat' | 'drawing';
  /** Which stage of the 3D plan builds this row, and so whether the row is implemented or only reserved. */
  stage: 'm1' | 'm2' | 'm3' | 'm4' | 'done';
  /** Lights in the scene at all. A drawing has none: every surface is `MeshBasicMaterial`. */
  lights: boolean;
  /** The 2048² shadow map. It costs 4.2 M texels and every caster, and only the lit render has a shadow. */
  shadow: boolean;
  /** Edges over the surfaces: none, the drawing's two weights with hidden lines removed, or every edge drawn. */
  edges: 'none' | 'hidden-line' | 'all';
  /** Tone mapping: the filmic curve for the lit render, none for anything that is a sheet. */
  tone: 'filmic' | 'none';
  /** One line the tab can show, and the sentence a test reads when it asks what the row is for. */
  note: string;
}

/**
 * `PerspectiveWireframe`, `PerspectiveHiddenFaces` and `PerspectiveRealistic` are the reference's three perspective
 * styles, and they are the three this table carries: every edge with the hidden ones drawn too, the hidden ones
 * removed by the depth buffer, and flat colour. `technical` is the app's own drawing (white faces, two line weights,
 * the room's two overall sizes) — it is not in the reference's list and is kept because it is the view the owner opens.
 */
export const PRESENTATIONS: Record<Presentation, PresentationSpec> = {
  top: {
    testId: 'viewmode-top', webgl: false, surfaces: 'drawing', stage: 'done', lights: false, shadow: false, edges: 'none', tone: 'none',
    note: 'the plan, mounted in the tab: the sheet\'s own drawing with its dimensions',
  },
  elevation: {
    testId: 'viewmode-elevation', webgl: false, surfaces: 'drawing', stage: 'done', lights: false, shadow: false, edges: 'none', tone: 'none',
    note: 'a wall seen square on, one per wall: the sheet\'s own elevation',
  },
  wireframe: {
    testId: 'viewmode-wireframe', webgl: true, surfaces: 'drawing', stage: 'done', lights: false, shadow: false, edges: 'all', tone: 'none',
    note: 'every edge, the hidden ones drawn as well: the perspective wireframe',
  },
  hidden: {
    testId: 'viewmode-hidden', webgl: true, surfaces: 'drawing', stage: 'done', lights: false, shadow: false, edges: 'hidden-line', tone: 'none',
    note: 'the hidden edges removed by the depth buffer, not by a painter sort: the perspective with hidden faces',
  },
  technical: {
    testId: 'viewmode-technical', webgl: true, surfaces: 'drawing', stage: 'done', lights: false, shadow: false, edges: 'hidden-line', tone: 'none',
    note: 'the app\'s own drawing: white faces, two line weights, the room\'s two overall sizes',
  },
  flat: {
    // The tone curve stays: a coloured room is a picture of a room, on the room's own cream background. Only the
    // drawings are white paper with nothing filmic in them.
    testId: 'viewmode-flat', webgl: true, surfaces: 'flat', stage: 'done', lights: false, shadow: false, edges: 'none', tone: 'filmic',
    note: 'the same geometry in its own colours, with no light, no shadow and no sheen',
  },
  lit: {
    testId: 'viewmode-lit', webgl: true, surfaces: 'finish', stage: 'done', lights: true, shadow: true, edges: 'none', tone: 'filmic',
    note: 'the lit render: built for the sheet\'s perspective page, never a mode of the tab',
  },
};

/**
 * The tab's own order, left to right. The lit render was export-only, and the tab's coloured mode is the flat one - no
 * light, no shadow, no sheen - which is the picture the owner called «بوكسات رمادية مسطحة» (1 Jan). The lit render is
 * the same geometry with its own finishes, a key light, a sky, a fill, a shadow and the filmic curve; it is a mode of
 * the tab now, and the first button on the right is where a man looks for "show me the kitchen".
 */
export const TAB_MODES: Presentation[] = ['top', 'elevation', 'wireframe', 'hidden', 'flat', 'lit'];

export const isDrawing = (mode: Presentation): boolean => PRESENTATIONS[mode].surfaces === 'drawing';
export const isWebgl = (mode: Presentation): boolean => PRESENTATIONS[mode].webgl;

/**
 * The mode a view is in, from either the new field or the two old booleans.
 *
 * The old pair is still what `App.tsx` passes while the tab's own buttons are being moved, and the mapping has to be
 * exact or a switch would land in a different mode than the button says: `technical` was the drawing, `flat` the
 * colouring, and neither of them was the lit render — which the export asks for by turning both off.
 */
export function modeFrom(v: { presentation?: Presentation; technical?: boolean; flat?: boolean }): Presentation {
  if (v.presentation) return v.presentation;
  if (v.technical) return 'technical';
  if (v.flat) return 'flat';
  return 'lit';
}

/** The drawing's shared materials. One instance each, never disposed with a mesh that happens to wear it. */
interface DrawingMaterials {
  solid: THREE.MeshBasicMaterial;
  ghost: THREE.MeshBasicMaterial;
  door: THREE.MeshBasicMaterial;
  edge: THREE.LineBasicMaterial;
  edgeLight: THREE.LineBasicMaterial;
  /** The wireframe layer: every edge, the hidden ones drawn too — one buffer, one call. */
  mergedAll: THREE.LineBasicMaterial;
  /** The same layer with the depth buffer on, which is what removes the hidden lines (م٤). */
  mergedHidden: THREE.LineBasicMaterial;
}

let drawing: DrawingMaterials | null = null;

export function drawingMaterials(): DrawingMaterials {
  if (drawing) return drawing;
  const mk = (o: THREE.MeshBasicMaterialParameters): THREE.MeshBasicMaterial => {
    const m = new THREE.MeshBasicMaterial(o);
    m.userData = { shared: true };
    return m;
  };
  drawing = {
    // The fill pushes itself back by one depth unit so the lines it closes stand on it instead of fighting it: a white
    // face and a black line in the same place is a dotted line, which is what the first hidden-line pass drew.
    solid: mk({ color: 0xffffff, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }),
    // See-through carcasses: white at low opacity, so a shelf behind it still reads and the unit keeps its shape.
    ghost: mk({ color: 0xffffff, side: THREE.DoubleSide, transparent: true, opacity: 0.18, depthWrite: false }),
    door: mk({ color: 0xffffff, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }),
    edge: new THREE.LineBasicMaterial({ color: 0x111111 }),
    edgeLight: new THREE.LineBasicMaterial({ color: 0x9a9a9a }),
    mergedAll: new THREE.LineBasicMaterial({ color: 0x111111, depthTest: false, depthWrite: false }),
    mergedHidden: new THREE.LineBasicMaterial({ color: 0x111111, depthTest: true, depthWrite: false }),
  };
  drawing.edge.userData = { shared: true };
  drawing.edgeLight.userData = { shared: true };
  drawing.mergedAll.userData = { shared: true };
  drawing.mergedHidden.userData = { shared: true };
  return drawing;
}

/**
 * The outline of every part, kept across switches.
 *
 * An `EdgesGeometry` is not cheap — a room of two hundred parts recomputes every one of them — and it is the same
 * outline every time, so it is keyed by the part's name and its own size: a part that really changed gets a fresh
 * outline and one that did not is not measured twice. This is what makes a second switch into the drawing cost no new
 * GPU buffers at all.
 */
const edgeCache = new Map<string, THREE.EdgesGeometry>();

export function edgeGeometryFor(mesh: THREE.Mesh, threshold = 25): THREE.EdgesGeometry | null {
  const geo = mesh.geometry as THREE.BufferGeometry | undefined;
  if (!geo?.attributes?.position) return null;
  geo.computeBoundingSphere();
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const r = geo.boundingSphere ? geo.boundingSphere.radius.toFixed(3) : '0';
  const key = `${mesh.name}|${pos.count}|${r}|${threshold}`;
  let eg = edgeCache.get(key);
  if (!eg) {
    eg = new THREE.EdgesGeometry(geo, threshold);
    edgeCache.set(key, eg);
  }
  return eg;
}

/** Only for tests and for a project switch: the cache is geometry, and geometry belongs to the scene it came from. */
export function clearEdgeCache(): void {
  for (const [, g] of edgeCache) g.dispose();
  edgeCache.clear();
}

export interface PaintOptions {
  /** Carcasses see-through, the drawing's own option: what is inside a cabinet without opening it. */
  transparent: boolean;
}

export interface PaintStats {
  mode: Presentation;
  meshes: number;
  /** Surfaces whose material this pass changed. */
  painted: number;
  /** Parts wearing an outline of their own. */
  edged: number;
  /** Parts this pass hid (the ceiling, the light washes), restored by `unpaint`. */
  hidden: number;
}

const HIDDEN = 'paintHidden';
const LIT = 'litMaterial';

/**
 * The material a mesh was built with, remembered the moment a paint pass takes it away.
 *
 * It is read fresh every pass, not once per mesh: the build replaces a material outright when a finish changes (a
 * splashback band, a floor), and a stored pointer to the material that was there before the change would put the old
 * one back the next time the mode moved.
 */
function litOf(mesh: THREE.Mesh, mats: DrawingMaterials): THREE.Material | THREE.Material[] {
  const own = mesh.material;
  const shared = own === mats.solid || own === mats.ghost || own === mats.door;
  if (!shared) mesh.userData[LIT] = own;
  return (mesh.userData[LIT] as THREE.Material | THREE.Material[] | undefined) ?? own;
}

/**
 * Put every mesh back the way it was built: its own lit material, no outline of the drawing's, and visible.
 *
 * This runs at the top of the scene pass and before any paint, because the build writes colours and texture maps onto
 * `mesh.material` — and a shared white `MeshBasicMaterial` handed to it would repaint the whole drawing at once.
 */
export function unpaint(map: Map<string, THREE.Object3D>): number {
  let n = 0;
  for (const [, o] of map) {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) continue;
    const lit = mesh.userData[LIT] as THREE.Material | THREE.Material[] | undefined;
    if (lit && mesh.material !== lit) { mesh.material = lit; n += 1; }
    const edges = mesh.getObjectByName(`${mesh.name}-edges`);
    if (edges) mesh.remove(edges);
    // The slab is NOT put back here: its visibility belongs to the ceiling rule in the camera pass (`ceilingVisible`),
    // which is the one thing that knows where the camera stands. Restoring it here put a lid over the colouring — the
    // room came back as a closed box and 17.7% of the frame changed.
    if (mesh.userData[HIDDEN] === true && mesh.userData.tech !== 'hide') { mesh.visible = true; delete mesh.userData[HIDDEN]; }
  }
  return n;
}

/**
 * Paint the meshes that are already in the scene for one mode. No mesh is created, disposed or re-measured here: a
 * switch is a pass over a map, which is the whole reason the tab has a table instead of a rebuild.
 */
export function paintPresentation(map: Map<string, THREE.Object3D>, mode: Presentation, opts: PaintOptions): PaintStats {
  const spec = PRESENTATIONS[mode];
  const stats: PaintStats = { mode, meshes: map.size, painted: 0, edged: 0, hidden: 0 };
  if (spec.surfaces !== 'drawing') {
    if (spec.surfaces === 'flat') {
      // The flat pass keeps the map and swaps each finish for one cached basic material: a marble keeps its veins and
      // a wood its grain, and nothing in it computes a light.
      applyFlat(map, true);
    }
    return stats;
  }
  const mats = drawingMaterials();
  // The two line weights: the outline of the thing is the heaviest line and what sits inside it is lighter. WebGL
  // draws a line one pixel wide and no wider, so the second weight is carried by value.
  mats.edge.depthTest = spec.edges === 'hidden-line';
  mats.edgeLight.depthTest = spec.edges === 'hidden-line';
  for (const [, o] of map) {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) continue;
    const surface = (mesh.userData.tech ?? 'solid') as 'keep' | 'solid' | 'hide';
    const lit = litOf(mesh, mats);
    // A strip of light is not a surface of a drawing. Everything else that is a wash rather than a thing — the contact
    // shadow, the band at the foot of a wall, the sky behind a window — is taken off by `hideDecorations` before this
    // pass, on the materials the build gave them; here the material is already the drawing's white and a wash cannot
    // be told from a wall.
    if (surface === 'hide' || mesh.userData.decorative === true) {
      mesh.visible = false;
      mesh.userData.hiddenBy = 'paint';
      mesh.userData[HIDDEN] = true;
      stats.hidden += 1;
      continue;
    }
    if (mesh.userData[HIDDEN] === true) { mesh.visible = true; delete mesh.userData[HIDDEN]; }
    if (surface === 'keep') continue;
    const isFront = mesh.userData.unitId !== undefined && /-front\d+$/.test(mesh.name);
    mesh.material = isFront ? mats.door : (opts.transparent ? mats.ghost : mats.solid);
    // A drawing has no shading: the outlines carry the form, and a shadow under a unit only muddies the line.
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    stats.painted += 1;
    if (!mesh.getObjectByName(`${mesh.name}-edges`)) {
      const eg = edgeGeometryFor(mesh);
      if (eg) {
        const inside = /front|drawer|shelf|plinth|internal/i.test(mesh.name);
        const lines = new THREE.LineSegments(eg, inside ? mats.edgeLight : mats.edge);
        lines.name = `${mesh.name}-edges`;
        mesh.add(lines);
        stats.edged += 1;
      }
    }
  }
  return stats;
}

/**
 * The scene-wide decorations a drawing does not draw: every surface that is a wash of light rather than a thing.
 * Hidden by the pass and put back by it — the list is kept here, because the build no longer rebuilds them.
 */
const decorated = new WeakSet<THREE.Object3D>();

/**
 * A wash is a picture of light laid OVER the picture: it is transparent, it writes no depth, or it is one of the light
 * cards by name. The test used to be "any surface with a texture", which is not the same set at all — a wood front has
 * a grain map, a stone top has its veins, a tiled splashback and the floor have theirs, and a rule that took every
 * mapped mesh out of the drawing took those units with it. Measured: 112 parts of his kitchen were dropped from the
 * merged drawing, and a whole tall run disappeared from the picture.
 */
function isWash(m: THREE.Mesh): boolean {
  if (m.userData.decorative === true) return true;
  if (/^(sky-|contact-ao$|ao-skirt$|ceil-grad$|glow$)/.test(m.name)) return true;
  const mats = Array.isArray(m.material) ? m.material : [m.material];
  return mats.some((x) => {
    const mat = x as (THREE.Material & { map?: unknown }) | undefined;
    return !!mat?.map && mat.transparent === true && mat.depthWrite === false;
  });
}

export function hideDecorations(scene: THREE.Object3D, drawing: boolean): number {
  let n = 0;
  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const washed = isWash(m);
    if (drawing) {
      if (!washed || m.visible === false) return;
      m.visible = false;
      m.userData.hiddenBy = 'decoration';
      decorated.add(m);
      n += 1;
    } else if (decorated.has(m)) {
      m.visible = true;
      decorated.delete(m);
      n += 1;
    }
  });
  return n;
}
