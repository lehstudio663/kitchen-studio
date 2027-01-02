
import { useCallback, useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import { createRoot } from 'react-dom/client';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { cityRows } from '../render3d/city';
import { sceneSig } from '../export/sceneSig';

/** The bevel cut into every cabinet box, in the mesh's own units. See the note where it is used. */
export const FRONT_BEVEL = 0.0012;
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import type { Opening, Project } from '../core/types';
import { buildScene, unitBoxMetres, type SceneBox, type SceneKind } from '../render3d/scene';
import { frameToWorld } from '../core/room';
import { unitNumbers } from '../core/numbering';
import { worktopOf, WORKTOP_EDGE_ROUND_MM } from '../core/worktop';
import { framingKey, sceneKeepIds } from '../render3d/keys';
import { applianceKindOf } from '../core/applianceNames';
import { colourHex, finishesOf, floorTileRepeat, jointMm as jointOf, splashTileRepeat, TILE_CELLS, tileSize, trimMm as trimOf, type Finishes } from '../core/finish';
import { doorFinishById, entryById, leafCarriesGrain } from '../core/catalogue';
import { wallFrames } from '../core/room';
import { worktopSlabs } from '../core/worktop';
import { mm } from '../render3d/units';
import { unitFootprint, unitSizeMm } from '../core/units';
import { brushedTexture, skyTexture, worktopStone, stoneTexture, boardTexture, doorBow, skyTex, skyCard, leafGrain, tileTexture } from './three/textures';
import { disposeMaterial, APPLIANCE, COLOURS, applyFlat, technicalSurface, polygonColour, disposeTextureSets } from './three/materials';
import { PRESENTATIONS, TAB_MODES, modeFrom, isDrawing as isDrawingMode, unpaint, paintPresentation, hideDecorations, drawingMaterials, type Presentation, type PaintStats } from './three/presentation';
import { topDrawing } from './three/topDrawing';
import { disposeEdgeLayer, wireframeEdges, type EdgeLayer } from './three/edgeLayer';
import { elevationDrawing, elevationFrame, wallCount } from './three/elevationDrawing';

/**
 * What the mode bar takes off the top of the tab, in CSS pixels: it stands 8 from the top edge and its controls are at
 * least 44 high (the size a finger is), plus the 8 under them.
 *
 * The plan is the one mode that has to be laid out around the bar instead of drawn under it: the first pass put the
 * room's own overall chain (4100) behind the buttons, which a screenshot showed and a passing test did not.
 */
export const MODE_BAR_SPACE = 60;

/**
 * The parts of the sheet that are not the drawing: the title block, the notes, the unit schedule, the hardware list,
 * the section detail and the two tables of set-out. The elevation mode crops to everything else, which is the wall with
 * its chains and its levels. The names are `elevationSvg`'s own `data-kind` values, and the test fails if one of them
 * stops being drawn.
 */
export const SHEET_FURNITURE: ReadonlySet<string> = new Set([
  'title-block', 'sheet-band', 'alu-section', 'alu-section-text', 'elevation-unit-schedule', 'elevation-facing',
  'hardware', 'legend-row', 'legend', 'legend-glass', 'setout',
]);
import { fovFor, planZ, azimuthArc, ceilingLightGrid, keyLightPlacement, drawsBox, ceilingVisible } from './three/presets';
import type { ViewPreset } from './three/presets';
import { isNearWall, makeCutaway, outwardPoint, unitCulled, wallBoundPoly } from './three/cutaway';
import { insetPolygon, ledGeometry, mergeGeometries, lightGain, SPLASH_GEO_Y_SHIFT, SPLASH_GEO_X_SHIFT, splashBandShape, trimSegments, splashHoles } from './three/splash';
export { insetPolygon, ledGeometry, mergeGeometries, lightGain, SPLASH_GEO_Y_SHIFT, SPLASH_GEO_X_SHIFT, splashBandShape, splashAlongFromShape, trimSegments, splashHoles } from './three/splash';
export { isNearWall, makeCutaway, outwardPoint, unitCulled, wallBoundPoly } from './three/cutaway';
// The same names, still reachable from here: the split moved the code, not the public surface.
export { fovFor, planZ, azimuthArc, ceilingLightGrid, keyLightPlacement, drawsBox, ceilingVisible } from './three/presets';
export type { ViewPreset } from './three/presets';
// The same four names, still reachable from here: the split moved the code, not the public surface.
export { applyFlat, technicalSurface, polygonColour, disposeTextureSets } from './three/materials';
export type { TechnicalSurface } from './three/materials';
export { PRESENTATIONS, TAB_MODES, modeFrom, isDrawing, paintPresentation, unpaint } from './three/presentation';
export type { Presentation, PresentationSpec } from './three/presentation';




interface Props {
  project: Project;
  selected: string | null;
  onSelect: (id: string | null) => void;
  showCeiling: boolean;
  showWalls: boolean;
  /**
   * The display mode, from the tab's own table. This is the field the tab is moving to; the two booleans below are
   * still accepted while `App.tsx` passes them, and `modeFrom` turns either into one row of the same table.
   */
  presentation?: Presentation;
  /** The technical drawing — now one row of the table. Kept for callers that have not moved yet. */
  technical?: boolean;
  /** Keep a print-size frame of this view, in colour, for the sheet's page. The paper mount sets it. */
  capturePaper?: boolean;
  /** Flat colour: the same geometry in the finishes' own colours, with no light, no shadow and no sheen. */
  flat?: boolean;
  /**
   * How the fronts stand: shut, every leaf open and every drawer out, or only the picked unit's. A workshop asks for
   * a particular shape of the same kitchen, so this is a control and not a default.
   */
  swing?: 'closed' | 'all' | 'one';
  /** Carcasses see-through in the technical view: what is inside a cabinet without opening it. */
  transparent?: boolean;
  preset: ViewPreset;
  presetSignal: number;
  /** The tape's two points in plan mm, drawn on the floor so the same measurement shows in 3D. */
  measure: { a: { x: number; y: number }; b: { x: number; y: number } } | null;
  /** The picked unit's size as it is drawn, so the panel says the same numbers the picture does. */
  onSize?: (size: { w: number; d: number; h: number } | null) => void;
}







/** A wall number as a camera-facing chip: a filled disc with the digit, drawn once into a canvas texture. */
function wallNumberSprite(wall: number): THREE.Sprite {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const g = c.getContext('2d')!;
  g.fillStyle = 'rgba(255,255,255,0.94)';
  g.beginPath();
  g.arc(size / 2, size / 2, size / 2 - 4, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = '#2f6fd0';
  g.lineWidth = 8;
  g.stroke();
  g.fillStyle = '#16324f';
  g.font = 'bold 76px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(String(wall), size / 2, size / 2 + 4);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  sp.scale.set(0.42, 0.42, 0.42);
  sp.renderOrder = 10;
  sp.userData.wall = wall;
  return sp;
}


/**
 * A unit's number as a camera-facing chip: the same number the plan and the sheet print, drawn once into a canvas
 * texture. 0.45 m across reads about 27 px wide on an 800x459 canvas at the default orbit - a 16 px digit - and about
 * 12 px of a 360 CSS px wide phone, where the digit is 7 px. 0.30 m measured 8 px of chip and 5 px of digit there,
 * under the 11 px a number has to be to be read in the hand.
 */
function unitNumberSprite(n: number): THREE.Sprite {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const g = c.getContext('2d')!;
  // The number is drawn on its own, with a white edge, and no disc behind it. A disc is what takes the space: at 26 px
  // across, two neighbouring units' chips measured a gap of 0 px (closest pair 26 px, chip 26 px) and the numbers read
  // as one cluster - 34 over 37, 32 over 34. The glyph is about half the width of the disc it used to sit in, and the
  // white edge is what makes it readable on a wood door and on plaster alike.
  const font = `bold ${n > 99 ? 74 : 104}px system-ui, sans-serif`;
  g.font = font;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineWidth = 14;
  g.strokeStyle = 'rgba(255,255,255,0.96)';
  g.lineJoin = 'round';
  g.strokeText(String(n), size / 2, size / 2 + 4);
  g.fillStyle = '#12351f';
  g.fillText(String(n), size / 2, size / 2 + 4);
  const glyph = Math.min(1, g.measureText(String(n)).width / size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  sp.scale.set(0.30, 0.30, 0.30);
  sp.renderOrder = 11;
  sp.userData.unitNumber = n;
  /** The drawn glyph's share of the sprite's width: the sprite is a square texture, the number inside it is not. */
  sp.userData.glyph = glyph;
  return sp;
}

/**
 * Where the corner view may stand, in radians of azimuth around the room centre. The kitchen's own bearings
 * take up one stretch of the circle; the camera is allowed in the widest stretch that has no unit in it, which
 * is the side of the room facing the kitchen. A kitchen along one wall leaves a half, an L leaves a quarter,
 * and a project with no units at all leaves everything: no arc, no limit.
 *
 * A stretch under 60 degrees is a slot, not a view — with units round three sides there is nowhere to stand
 * that shows them — so nothing is clamped rather than pinning the camera into a corner.
 */
/**
 * How a surface is drawn in the technical view. It is a display mode over the same geometry, so every surface
 * either keeps what it is (an appliance's own face, a window's glass), loses its colour to the drawing, or is not
 * drawn at all. The ceiling is the one that is not drawn: his reference is open-topped, and a lid — filled or
 * outlined — reads as geometry that failed to load over a view that is read from above. The walls stay solid: what
 * lets you see inside is the cutaway that already hides the near wall, not a transparency scheme.
 */
/**
 * The last engineering frame, as a JPEG data URL.
 *
 * The sheet is built from SVG at export time, when the 3D tab is unmounted and there is no renderer left to ask. So
 * the paper view keeps its own last frame here and the PDF takes it as a page. `preserveDrawingBuffer` is on, which
 * is what makes reading the canvas back possible at all.
 */
let paperShot: { dataUrl: string; width: number; height: number } | null = null;
let paperShotSig: string | null = null;
/**
 * How many frames the paper view has actually drawn. The capture waits for this to move, not for a clock: a timer says
 * "time has passed", a frame count says "the view drew" - and the frame that shipped as a black A4 was captured by the
 * clock while the canvas had drawn nothing.
 */
let paperFrames = 0;
/**
 * The print size for the sheet's engineering page: 1600x1200 CSS px, which at DPR 2 is a 3200x2400 image - a 180 mm
 * page at 450 dpi.
 *
 * There was a ladder here for a day, stepping down to 800x600 when the frame came back blank. It was treating a
 * symptom of the wrong design: the capture used to mount a SECOND WebGL view, and on a page that already had one that
 * is what lost the context - first a black frame, then the tab itself (`Target closed` at 16.8 s). Measured after the
 * frame was taken from the live canvas instead: three captures in a row at this size, `3200x2400` each, ~4.5 s each,
 * no console line at all. So there is one size, and a frame that comes back blank is reported as a page that did not
 * happen rather than silently printed smaller.
 */
/**
 * What was in the picture, written down at the moment the picture was taken.
 *
 * The window diagnostics (`__three.mats()`, `__three.pick()`) answer about a scene object that the paper capture does
 * not draw from: three reads of it during a capture returned `visibleCount: 0` and an empty raycast at the middle of
 * the kitchen, while the frame in hand clearly had a kitchen in it. So the list is taken HERE, inside the same render
 * tick as the readback, from the meshes that renderer draws - a mesh is in the picture or it is not, and this says
 * which, by name.
 */
export interface SceneEntry {
  id: string; kind: string; material: string; visible: boolean;
  transparent: boolean; opacity: number; box: [number, number, number, number, number, number];
}
let lastListing: SceneEntry[] | null = null;
export function lastSceneListing(): SceneEntry[] | null {
  return lastListing;
}
function listingOf(map: Map<string, THREE.Object3D>): SceneEntry[] {
  const out: SceneEntry[] = [];
  const bb = new THREE.Box3();
  for (const [id, m] of map) {
    const mat = (m as unknown as { material?: THREE.MeshStandardMaterial }).material;
    bb.setFromObject(m);
    out.push({
      id, kind: String(m.userData.kind ?? ''), material: mat?.name ?? '', visible: m.visible,
      transparent: mat?.transparent ?? false, opacity: mat?.opacity ?? 1,
      box: [bb.min.x, bb.min.y, bb.min.z, bb.max.x, bb.max.y, bb.max.z].map((n) => +n.toFixed(2)) as [number, number, number, number, number, number],
    });
  }
  return out;
}

/**
 * The page's own pixels: what the sheet's perspective page is a picture OF.
 *
 * The page prints on A4 landscape inside a 22 pt margin, so the picture lands 551 pt tall and 735 pt wide - 10.2
 * inches across. At 1600 px that printed at 157 ppi while every other page in the same PDF came out of `raster()` at
 * 300, so the one page with the kitchen on it was the soft one. 3064 px across 10.2 inches is 300 ppi, and the height
 * keeps the 4:3 the camera draws: a different aspect would change the fit, and the page would print at a size the
 * resolution was not chosen for. Measured with `pdfimages -list` on a PDF built by `src/export/pdf.ts`: 1600x1200 is
 * 157 ppi, 3064x2298 is 300 ppi.
 */
const PAPER_PX = { w: 3064, h: 2298 };
let lastPaperAt = 0;
/**
 * Is the page being captured right now? The live view captures a paper frame only while this is on, because a capture
 * costs a resize, a render and a 3200x2400 readback - not something to do on every frame of a kitchen he is turning.
 * The capture used to depend on `technical` instead, which is why the page came out as a wireframe: the only view that
 * captured was the technical one, and the coloured perspective he actually designed never reached the paper.
 */
let paperCaptureWanted = false;
export function setPaperCapture(on: boolean): void {
  paperCaptureWanted = on;
  if (on) lastPaperAt = 0;
}
/**
 * How many paper frames this view has drawn. The export waits for this to move, because a freshly mounted 3D view
 * needs seconds to build its scene and its textures - and on software WebGL it took longer than the 11-second clock
 * the capture used to run on, so the page came back «no frame» while the view was still drawing. A frame count says
 * «the view drew»; a clock says «time passed», which is not the same thing.
 */
export function paperFrameCount(): number {
  return paperFrames;
}

export function lastPaperShot(): { dataUrl: string; width: number; height: number } | null {
  return paperShot;
}

/** The signature of the model the stored frame was drawn from: what makes a fallback frame stale, not just old. */
export function lastPaperShotSig(): string | null {
  return paperShotSig;
}

/**
 * Render the engineering frame NOW, from the project as it stands, and hand it back.
 *
 * The frame used to be whatever the paper view last drew on screen. Export from a phone that never opened the 3D
 * tab in technical mode and the sheet carried an old picture — a page the client is given. So the export renders its
 * own frame: the same component, in the same technical mode, into a hidden host at print size, and the page takes
 * that. One drawing code path, so the page cannot drift from the view.
 */
/** Dev-only handle for measuring this path from a browser session; never used by the app itself. */
if (typeof window !== 'undefined' && import.meta.env?.DEV) {
  (window as unknown as { __paperShot?: unknown }).__paperShot = renderPaperShot;
}

/**
 * The paper view, mounted for one export.
 *
 * The preset is set twice on purpose: the view takes a preset when its signal CHANGES, so a fresh mount that asks
 * for «زاوية» on the first frame can be left with the camera where it started — inside the room, looking at a white
 * wall. A second signal a moment later puts the camera where the page needs it.
 */
function PaperMount({ project }: { project: Project }): ReactElement {
  const [signal, setSignal] = useState(0);
  useEffect(() => {
    // One nudge at 500 ms drew exactly two frames and stopped, and both were black: the view renders on demand, so a
    // capture that only waits for a clock gets whatever the mount happened to draw before the scene existed. Ten
    // nudges over three seconds keep it drawing until the kitchen is built, and the capture takes a frame from after
    // that.
    let n = 0;
    const t = setInterval(() => {
      n += 1;
      setSignal(Date.now());
      if (n >= 10) clearInterval(t);
    }, 320);
    return () => clearInterval(t);
  }, []);
  return (
    <ThreeView
      project={project} selected={null} onSelect={() => {}} showCeiling={false} showWalls capturePaper
      swing="closed" transparent={false} preset="paper" presetSignal={signal} measure={null}
    />
  );
}

/**
 * Is this frame a picture, or a blank the renderer handed over?
 *
 * Asked of the pixels at 64 px, and asked as a SPREAD rather than an average: a lost context hands back one flat
 * colour, so the question is whether the frame varies at all, not whether it is bright. An average was tried first and
 * it called the coloured kitchen blank - a white room on a white page averages above 250 while being a perfectly good
 * picture - which is how the technical wireframe got through and the real render did not. Synchronous on purpose: it
 * runs inside the render tick, while the drawing buffer is still readable.
 */
function isBlankCanvas(source: HTMLCanvasElement): boolean {
  try {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d');
    if (!ctx) return false;
    ctx.drawImage(source, 0, 0, 64, 64);
    const d = ctx.getImageData(0, 0, 64, 64).data;
    let lo = 255;
    let hi = 0;
    for (let i = 0; i < d.length; i += 4) {
      const l = 0.2126 * d[i]! + 0.7152 * d[i + 1]! + 0.0722 * d[i + 2]!;
      if (l < lo) lo = l;
      if (l > hi) hi = l;
    }
    return hi - lo < 6;
  } catch {
    return false;
  }
}

export async function renderPaperShot(p: Project): Promise<{ dataUrl: string; width: number; height: number } | null> {
  if (typeof document === 'undefined') return null;
  // One mount, and no second one behind it. Measured: the first capture on a page hands back a picture, and the SECOND
  // mount takes the tab down (`Target closed` after 16.8 s, then a dead frame). A retry here cannot rescue anything
  // anyway - after a context loss Chrome answers «A WebGL context could not be created» for every later attempt - so
  // the honest answer is null, and the export says the page did not happen instead of killing the app looking for it.
  return renderPaperShotOnce(p);
}

async function renderPaperShotOnce(p: Project): Promise<{ dataUrl: string; width: number; height: number } | null> {
  const host = document.createElement('div');
  host.setAttribute('data-paper-host', '');
  host.style.cssText = 'position:fixed;left:0;top:0;width:1200px;height:900px;pointer-events:none;z-index:-1';
  document.body.appendChild(host);
  const root = createRoot(host);
  const before = paperShot;
  paperShot = null;
  lastPaperAt = 0;
  const framesAtMount = paperFrames;
  try {
    root.render(<PaperMount project={p} />);
    // The first frame of a freshly mounted view is not the drawing: the scene is built inside the effect, the
    // textures arrive a frame or two later, and a capture taken at mount is a white room with nothing in it — which
    // is exactly what the first version of this put on the client's sheet. So a frame is only accepted once the
    // view has had SETTLE_MS to draw, and the capture loop runs every 1.5 s after that.
    // Long enough for the finishes to arrive: the first frames of a fresh mount are untextured, and an untextured
    // kitchen is a grey kitchen on the client's sheet.
    const SETTLE_MS = 3200;
    const shot = await new Promise<{ dataUrl: string; width: number; height: number } | null>((resolve) => {
      const t0 = Date.now();
      const tick = (): void => {
        // Two conditions, and both are about the view rather than the clock: it has had time for its textures, and it
        // has drawn at least two frames since it mounted. A view that has not drawn cannot hand over a picture.
        (window as unknown as { __paperFrames?: number }).__paperFrames = paperFrames - framesAtMount;
        const settled = Date.now() - t0 >= SETTLE_MS && paperFrames - framesAtMount >= 2;
        if (settled && paperShot && paperShot !== before) { resolve(paperShot); return; }
        if (Date.now() - t0 > 12000) { resolve(null); return; }
        setTimeout(tick, 120);
      };
      setTimeout(tick, 120);
    });
    return shot;
  } catch {
    return null;
  } finally {
    // Unmount before the host goes: the renderer, its canvas and its textures are released in the component's own
    // cleanup, and a host removed underneath them leaves a WebGL context behind.
    try { root.unmount(); } catch { /* already gone */ }
    host.remove();
  }
}


export function cameraFitRadius(
  bounds: { minX: number; maxX: number; minY: number; maxY: number; minZ: number; maxZ: number },
  target: { x: number; y: number; z: number },
  theta: number,
  phi: number,
  fovDeg: number,
  aspect: number,
  margin = 0.05,
): number {
  const edge = 1 - Math.max(0, Math.min(0.49, margin));
  const focal = 1 / Math.tan((fovDeg * Math.PI) / 360);
  const a = Math.max(0.2, aspect);
  const direction = [Math.sin(phi) * Math.cos(theta), Math.cos(phi), Math.sin(phi) * Math.sin(theta)];
  const right = [Math.sin(theta), 0, -Math.cos(theta)];
  const up = [-Math.cos(phi) * Math.cos(theta), Math.sin(phi), -Math.cos(phi) * Math.sin(theta)];
  let need = 0.1;
  for (const x of [bounds.minX, bounds.maxX]) for (const y of [bounds.minY, bounds.maxY]) for (const z of [bounds.minZ, bounds.maxZ]) {
    const q = [x - target.x, y - target.y, z - target.z];
    const along = q[0]! * direction[0]! + q[1]! * direction[1]! + q[2]! * direction[2]!;
    const horizontal = Math.abs(q[0]! * right[0]! + q[1]! * right[1]! + q[2]! * right[2]!);
    const vertical = Math.abs(q[0]! * up[0]! + q[1]! * up[1]! + q[2]! * up[2]!);
    need = Math.max(need, along + horizontal * focal / (a * edge), along + vertical * focal / edge);
  }
  return need;
}

export function zoomBounds(
  room: { w: number; d: number; h: number },
  fovDeg: number,
  aspect: number,
): { fit: number; min: number; max: number } {
  const box = Math.hypot(room.w / 2, room.d / 2, room.h * 0.55);
  const fovV = (fovDeg * Math.PI) / 180;
  const fovH = 2 * Math.atan(Math.tan(fovV / 2) * Math.max(0.2, aspect));
  const fit = (box / Math.sin(Math.min(fovH, fovV) / 2)) * 1.06;
  // The floor was `fit`, so a pinch that brought the eye nearer was clamped away and the whole gesture read as
  // «الزوم مش شغال» (owner, 1 Jan). A quarter of the fit is inside the room and on one unit; the wall clamp in `draw`
  // is what keeps the eye out of a cabinet, so the floor does not have to do that job as well.
  return { fit, min: fit * 0.25, max: fit * 3 };
}

























/**
 * The room a kitchen is photographed in, built small and pre-filtered. `RoomEnvironment` is a bright white box: every
 * surface reflected the same flat white, so a gold front came back beige, a steel face came back grey, and the metal
 * had no band of light to show it is metal. Here the ceiling is the bright surface, two strips of light run along it,
 * and the walls and floor are dark — so a lacquered front takes a highlight along its top edge and a steel face takes
 * a horizon. It is the reflection that tells the materials apart, and it costs one PMREM, built once.
 */
function kitchenEnvironment(): THREE.Scene {
  const sc = new THREE.Scene();
  const lit = (hex: number, k: number): THREE.MeshBasicMaterial =>
    new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k), side: THREE.DoubleSide });
  const W = 6, D = 6, H = 2.8;
  const plane = (w: number, h: number, hex: number, k: number, pos: [number, number, number], rot: [number, number, number]): void => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), lit(hex, k));
    m.position.set(pos[0], pos[1], pos[2]);
    m.rotation.set(rot[0], rot[1], rot[2]);
    sc.add(m);
  };
  // A dark box, not a white one. A bright white box reflects into everything and washes the room flat; the room's
  // own brightness comes from the key light. What the box is for is the shape of the reflection: one big opening,
  // two ceiling strips, and dark everywhere else. That is what puts a highlight on a door and a line along a worktop.
  plane(W, D, 0x1e1e1e, 1.0, [0, 0, 0], [-Math.PI / 2, 0, 0]);
  plane(W, D, 0x242424, 1.0, [0, H, 0], [Math.PI / 2, 0, 0]);
  plane(W, H, 0x1c1c1c, 1.0, [0, H / 2, -D / 2], [0, 0, 0]);
  plane(W, H, 0x1c1c1c, 1.0, [0, H / 2, D / 2], [0, Math.PI, 0]);
  plane(D, H, 0x202020, 1.0, [-W / 2, H / 2, 0], [0, Math.PI / 2, 0]);
  // The window: one large bright panel on the right wall, high up, so its reflection lands on the worktop and the
  // upper doors rather than on the floor.
  plane(2.2, 1.4, 0xffffff, 9.0, [W / 2 - 0.02, 1.75, 0], [0, -Math.PI / 2, 0]);
  // Two LED strips on the ceiling: the long highlight down a handle and along a worktop edge comes from these.
  plane(W * 0.75, 0.18, 0xffffff, 14.0, [0, H - 0.02, -1.1], [Math.PI / 2, 0, 0]);
  plane(W * 0.75, 0.18, 0xffffff, 14.0, [0, H - 0.02, 1.1], [Math.PI / 2, 0, 0]);
  // The wall the fronts face is the one their reflection actually reads, and it was the darkest in the box. A strip
  // high on it gives a door face a band of light that changes across the face instead of one flat value.
  plane(W * 0.9, 0.5, 0xffffff, 11.0, [0, 2.15, D / 2 - 0.02], [0, Math.PI, 0]);
  return sc;
}

/** The ceiling vignette is on by default; `?ceil=0` draws the ceiling exactly as it was before it. */
const ceilWanted = (): boolean => {
  try {
    return new URLSearchParams(window.location.search).get('ceil') !== '0';
  } catch {
    return true;
  }
};

/** The window's area light is on by default; `?win=0` leaves the room to the key alone, to measure the key's own falloff. */
const winWanted = (): boolean => {
  try {
    return new URLSearchParams(window.location.search).get('win') !== '0';
  } catch {
    return true;
  }
};

/** The sky fill is on by default; `?dir=0` drops the hemisphere and both directionals, to measure a local light alone. */
const dirWanted = (): boolean => {
  try {
    return new URLSearchParams(window.location.search).get('dir') !== '0';
  } catch {
    return true;
  }
};

/**
 * The last 400 frames, each with what it cost and what it drew: `total` is the whole `draw()` call, `render` is the
 * `renderer.render` inside it, `calls` and `tris` are what the driver was handed. «البرنامج تقيل في الحركة» is a claim
 * about milliseconds, and this is where the milliseconds are read from — the JS half and the GL half, separately,
 * because they are fixed in different places.
 */
const FRAME_COST: Array<{ total: number; render: number; calls: number; tris: number }> = [];

/** `?perf=1` records each draw's own duration, so a change is costed in milliseconds rather than argued about. */
const perfWanted = (): boolean => {
  try {
    return new URLSearchParams(window.location.search).get('perf') === '1';
  } catch {
    return false;
  }
};

/** Contact shading is on by default; `?ao=0` draws the frame exactly as it was before it existed. */
const contactWanted = (): boolean => {
  try {
    return new URLSearchParams(window.location.search).get('ao') !== '0';
  } catch {
    return true;
  }
};

/**
 * The name and size of the picked unit, drawn on a card that always faces the camera.
 *
 * The selection outline alone said "something is picked" and nothing else: no name, no measurement, so a man
 * standing at his phone had to go back to the plan to read the width of the box in front of him.
 */
function unitLabel(name: string, size: string): THREE.Sprite {
  const w = 700, h = 260;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  if (g) {
    g.fillStyle = 'rgba(17,25,33,0.9)';
    const r = 34;
    g.beginPath();
    g.moveTo(r, 0); g.lineTo(w - r, 0); g.quadraticCurveTo(w, 0, w, r);
    g.lineTo(w, h - r); g.quadraticCurveTo(w, h, w - r, h);
    g.lineTo(r, h); g.quadraticCurveTo(0, h, 0, h - r);
    g.lineTo(0, r); g.quadraticCurveTo(0, 0, r, 0);
    g.closePath(); g.fill();
    g.textAlign = 'center';
    g.fillStyle = '#ffffff';
    g.direction = 'rtl';
    g.font = '600 58px Cairo, "Noto Naskh Arabic", sans-serif';
    g.fillText(name, w / 2, 92, w - 60);
    g.direction = 'ltr';
    g.font = '700 72px "Roboto Mono", "DejaVu Sans Mono", monospace';
    g.fillStyle = '#9fd0ff';
    g.fillText(size, w / 2, 194, w - 60);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
  sprite.renderOrder = 10;
  sprite.scale.set(1.05, (1.05 * h) / w, 1);
  return sprite;
}

// Three scratch objects for the per-frame culling, reused instead of rebuilt. They are module-level because the draw
// runs on every camera move and allocating here is the one cost that grows with the size of the room.
const CULL_BOX = new THREE.Box3();
// Scratch for the wall test below: a ray from the orbit's target along the eye's own direction, and the box it meets.
const EYE_RAY = new THREE.Ray();
const EYE_DIR = new THREE.Vector3();
const EYE_HIT = new THREE.Vector3();
/**
 * One raycaster, one direction and one hit list for the unit-number visibility test. It runs over the whole room on
 * every frame the camera moves, so allocating here would hand the collector 44 arrays a frame for nothing.
 */
/** The clear space two unit numbers keep between them on the glass, in CSS px. */
const CHIP_GAP = 4;
const CHIP_RAY = new THREE.Raycaster();
const CHIP_DIR = new THREE.Vector3();
const CHIP_HITS: THREE.Intersection[] = [];
const CHIP_WALL_RAY = new THREE.Ray();
const CHIP_WALL_PT = new THREE.Vector3();
const CULL_VEC = new THREE.Vector3();
const CULL_CENTRE = new THREE.Vector3();

/**
 * Which way the doors are built: his, always.
 *
 * The technical view used to force every door open - «إغلاق الدرف» was a button that did nothing in the view the app
 * opens on, and he pressed it and the cabinets stayed open. The drawing needs the inside to exist, not the doors to
 * be open; `internals` already builds the inside, so the swing stays his.
 */
export function swingModeFor<T extends string>(swing: T, _drawing: boolean): T {
  // No mode has an opinion about the fronts any more. `auto` (open in the drawing, shut in the render) was the second
  // attempt at guessing what he wants, and he answered it the same way he answered the first: «أنا عايز الوحدات تتقفل
  // وتتفتح زي ما أنا عايز» (31 Dec). The swing is his, and `closed` is only where it starts.
  return swing;
}

export function ThreeView({
  project, selected, onSelect, showCeiling, showWalls, presentation, technical: technicalProp = false, capturePaper = false, flat = false, swing = 'closed', transparent = false,
  preset, presetSignal, measure, onSize,
}: Props): ReactElement {
  /**
   * ONE mode for the whole component, read from the table. Everything below asks the table what this mode is instead of
   * asking a boolean, which is what lets a third mode exist at all — and `mode` is what the switch changes, so a
   * switch is a repaint of the meshes that are already in the scene and never a rebuild of them.
   */
  /**
   * The tab's own mode control lives here, because `App.tsx` belongs to the 2D line: the view can be put into a mode
   * by its own bar without a line of the shell changing. A mode the shell sends still wins — pressing the old switch
   * clears the local choice, so the two controls can never disagree about which mode is on.
   */
  const [localMode, setLocalMode] = useState<Presentation | null>(null);
  /** Which wall the elevation mode is showing. Not saved with the project: it is where he is looking, not the file. */
  const [elevWall, setElevWall] = useState(0);
  /**
   * Zoom on a sheet, and it is BOUNDED: 1 is the whole drawing fitted, 4 is as close as he can get, and the drawing
   * cannot be dragged off the frame — a free zoom loses a man in his own plan. It is not saved with the project either:
   * a file that opens zoomed into a corner looks broken and nobody knows why.
   */
  const [sheetZoom, setSheetZoom] = useState(1);
  const [sheetPan, setSheetPan] = useState({ x: 0, y: 0 });
  /** The bar's real height, measured: five modes and «أرقام» do not fit one row on a 360 px screen, and a fixed number
   *  put the second row over the drawing. */
  const barRef = useRef<HTMLDivElement>(null);
  const [barHeight, setBarHeight] = useState(MODE_BAR_SPACE);
  /** The handlers read the live zoom and pan, never a closure from the render they were attached in. */
  const sheetZoomRef = useRef(1);
  const sheetPanRef = useRef({ x: 0, y: 0 });
  sheetZoomRef.current = sheetZoom;
  sheetPanRef.current = sheetPan;
  useEffect(() => { setLocalMode(null); }, [technicalProp, flat]);
  const mode: Presentation = localMode ?? modeFrom({ presentation, technical: technicalProp, flat });
  const spec = PRESENTATIONS[mode];
  /**
   * A drawing: white faces, black lines, no light. `technical`, `wireframe` and `hidden` are all drawings, so the
   * component's long-standing name for that question still answers it — and every place that asked it is asking about
   * the mode, not about the old boolean.
   */
  const drawing = isDrawingMode(mode);
  const technical = drawing;
  /** The diagnostics object is built in another effect, so it reads the mode through this mirror, never a closure. */
  const modeRef = useRef<Presentation>(mode);
  modeRef.current = mode;
  const host = useRef<HTMLDivElement>(null);
  const renderer = useRef<THREE.WebGLRenderer | null>(null);
  const scene = useRef<THREE.Scene | null>(null);
  const camera = useRef<THREE.PerspectiveCamera | null>(null);
  const meshes = useRef(new Map<string, THREE.Mesh>());
  /** Wall boxes with the direction that points away from the room, so a wall between the camera and the
   *  kitchen can be dropped instead of filling the frame (his «مزنوق في وسط المطبخ»). */
  const wallCull = useRef(new Map<string, { centre: THREE.Vector3; outward: THREE.Vector3 }>());
  /**
   * What the last paint pass did, for the window diagnostics. The office measures a mode switch by these numbers:
   * `switches` counts the switches, `meshes` must not move across one, and `painted` is the pass's own count.
   */
  const paintStats = useRef<PaintStats | null>(null);
  /** The mode the meshes are wearing. A switch changes this line and nothing about the geometry. */
  const paintedMode = useRef<Presentation | null>(null);
  /**
   * The paint pass, kept from the last build so that a mode switch can run it and nothing else.
   *
   * It was the tail of the build effect, with `mode` in that effect's dependencies, so every press of «ملوّن» ran the
   * whole room again: measured on his own kitchen, four parts (the contact shadow, the two sky cards, the LED strips)
   * were thrown away and built again per switch and 59 GL buffers went with them. The pass reads the mode from
   * `modeRef`, so the copy kept here always paints the mode that is on now, not the one it was built under.
   */
  const modePaint = useRef<(() => void) | null>(null);
  /** The wireframe layer: every edge of the room in one buffer, built once per room and kept across switches. */
  const edgeLayer = useRef<EdgeLayer | null>(null);
  /** The paint effect runs once on mount, after the build has already painted: the first run has nothing to do. */
  const paintFirst = useRef(true);
  /**
   * The drawing's merged copies, kept across a switch. Building them is what a switch into the drawing used to pay
   * for — 260 new GL buffers measured on his project — and the copies are the same copies until the room changes, so
   * they are keyed and reused. Leaving the drawing takes them out of the scene, not out of memory.
   */
  /** Why the merge left a part out, by reason. The drawing losing a unit is this list or it is a guess. */
  const mergeSkips = useRef<Record<string, number>>({});
  const mergeCache = useRef<{ key: string; objects: THREE.Object3D[]; groups: Array<{ obj: THREE.Object3D; members: THREE.Mesh[]; merged: boolean }> } | null>(null);
  /** `?nosh=1` renders with no shadow map at all, so the paint pass must not switch one back on. */
  const noshShadow = useRef(false);
  /** How many times the view has been put into a different mode since it mounted. */
  const switches = useRef(0);
  // What the drawing draws instead of one mesh per part, when the merge is on. Kept out of `meshes.current`: that
  // map is the model, and the cutaway, the wall test and the selection all walk it by name.
  const techMerged = useRef<THREE.Object3D[]>([]);
  // Each merged object and the parts it stands for: the culling in `draw` decides per part, as it always has, and the
  // group is drawn when any of its parts would have been.
  const mergeGroups = useRef<Array<{ obj: THREE.Object3D; members: THREE.Mesh[]; merged: boolean }>>([]);
  // The parts the merge took out of the scene, and only those: a blanket "put back anything that is not in the scene"
  // resurrected the meshes the build itself had left out, and the merged drawing then drew what the drawing never
  // drew - 5,496 triangles at the «قبل حيطة 1» camera, measured.
  const mergeDetached = useRef<THREE.Mesh[]>([]);
  // Everything standing on a wall goes with the wall: the cabinets are what he was seeing from behind, and the
  // back of a carcase reads worse than nothing at all.
  const boxCull = useRef(new Map<string, { centre: THREE.Vector3; outward: THREE.Vector3 }>());
  /**
   * Where each unit stands, by unit id, for the cutaway. A unit is drawn from several meshes — its body, its leaf,
   * its drawers, its appliance — and hiding the body alone left the leaf standing in the air over the cut edge.
   * The whole unit goes with the wall it is on, so the test is per unit, not per mesh.
   */
  const unitCull = useRef(new Map<string, { centre: THREE.Vector3; outward: THREE.Vector3 }>());
  /** The meshes this frame's culling hid, so the next frame can put back exactly those and nothing else. */
  const culledMeshes = useRef(new Set<THREE.Object3D>());
  /** What the export-only cull hid, so it is put back the moment the rule stops naming it and nothing else is touched. */
  const exportCulled = useRef(new Set<THREE.Object3D>());
  /** Where the first frame's milliseconds go: renderer, environment, scene build, first draw. «It feels slow» is
   * answered here or not at all, and a change to any of them can be costed against this. */
  const timings = useRef<{ t0: number; renderer: number; env: number; scene: number; firstDraw: number }>({ t0: 0, renderer: 0, env: 0, scene: 0, firstDraw: 0 });
  /** What the cut-wall rule hid last frame, so it can be put back the same way. */
  const cutWallMeshes = useRef(new Set<THREE.Object3D>());
  // The corner view may not swing round to the back of the kitchen: from there the units stand on the wall the
  // camera is behind, so the cutaway takes them with it and the room reads as an empty white box. The arc is
  // read from where the units actually are — the widest stretch of the plan with no unit in it is where the
  // camera may stand — so a one-wall kitchen and an L have different limits, and a project with no units has
  // no limit at all.
  const azClamp = useRef<{ min: number; max: number; mid: number } | null>(null);
  /** How many meshes this view has built and thrown away, so «a switch rebuilds nothing» is a number and not a claim. */
  const built = useRef(0);
  const thrown = useRef(0);
  /** The last ids built and thrown, so a non-zero count names its parts instead of being a number to argue with. */
  const builtIds = useRef<string[]>([]);
  const thrownIds = useRef<string[]>([]);
  /** How many times the scene data itself was rebuilt: a mode switch must not move this, it is the geometry. */
  const dataRev = useRef(0);
  const lastData = useRef<unknown>(null);
  const shadowKey = useRef<THREE.DirectionalLight | null>(null);
  const windowLight = useRef<THREE.RectAreaLight | null>(null);
  const underLights = useRef<THREE.RectAreaLight[]>([]);
  const fillLight = useRef<THREE.DirectionalLight | null>(null);
  const skyLight = useRef<THREE.HemisphereLight | null>(null);
  /** Six ceiling spots with a lamp you can see: the ceiling was one flat value (std 0.0) over the biggest area. */
  const ceilLights = useRef<THREE.Group | null>(null);
  const sky = useRef(new Map<string, THREE.Mesh>());
  // Where each sky card faces, and whether the corner preset already cut its wall away: a card is only ever
  // wanted when the camera is inside the room looking out through that opening. From outside, the card for the
  // door stood in front of the room as a pale slab lying across the floor.
  const contact = useRef<THREE.Mesh | null>(null);
  /** The pre-filtered environment: GPU memory the renderer does not free, disposed with the scene. */
  const envTexRef = useRef<THREE.Texture | null>(null);
  /** Meshes that take the room's own cube map: the window lies across a door, a tile and a stone top the same way. */
  const reflect = useRef<Array<{ mesh: THREE.Mesh; kind: 'front' | 'floor' | 'top' }>>([]);
  const ceilGrad = useRef<THREE.Mesh | null>(null);
  const splashLine = useRef<THREE.Mesh | null>(null);
  /** The warm wash under the wall units, on the wall it lights. */
  const glow = useRef<THREE.Mesh | null>(null);
  /** One warm lamp per glazed bay: a shelf lights the glasses under it, and an emissive mesh lights nothing. */
  const bayLights = useRef(new Map<string, THREE.PointLight>());
  const skyOut = useRef(new Map<string, { x: number; y: number }>());
  const brushed = useRef<THREE.Texture | null>(null);
  const stone = useRef<THREE.Texture | null>(null);
  const skyTex = useRef<THREE.Texture | null>(null);
  /** The room seen from the window, so the glass reflects the kitchen and not a studio. */
  const cubeRT = useRef<THREE.WebGLCubeRenderTarget | null>(null);
  const cubeCam = useRef<THREE.CubeCamera | null>(null);
  const pbr = useRef<{ metal?: THREE.Texture[]; stone?: THREE.Texture[]; wall?: THREE.Texture[]; floor?: THREE.Texture[]; tile?: THREE.Texture[]; leaf?: THREE.Texture[] }>({});
  const orbit = useRef({ theta: Math.PI / 4, phi: Math.PI / 3.2, radius: 8, target: new THREE.Vector3() });
  const tape = useRef<THREE.Line | null>(null);
  /** The name and size card over the picked unit, drawn with the outline and removed with it. */
  const label = useRef<THREE.Sprite | null>(null);
  /** The box drawn round the selected unit: an outline, so picking a unit never changes what it is made of. */
  const outline = useRef<THREE.LineSegments | null>(null);
  /** The four wall numbers, so a unit can be followed from the plan to the 3D by its wall alone. */
  const wallLabels = useRef(new Map<number, THREE.Sprite>());
  /** A number chip per unit, keyed by the unit's id, drawn only when the switch is on. */
  const unitNumberLabels = useRef(new Map<string, THREE.Sprite>());
  /** The camera position the chips were last tested from: the test runs when the camera moves, not every frame. */
  const chipCamKey = useRef('');
  /**
   * Whether the unit numbers are on the picture. Off by default: the customer approves the room, and the numbers are
   * the working key between him and the fitter - `unitNumbers` is the one place both drawings get them from.
   */
  const [showNumbers, setShowNumbers] = useState(false);
  const [, force] = useState(0);

  // The inside of a carcass is built for EVERY mode, and that is not a nicety: it is what makes a mode switch free.
  // It used to be `technical === true`, so switching the drawing on changed the scene data — and a switch that changes
  // the data is a switch that builds meshes, which is the whole cost the table removes. A drawing of a closed kitchen
  // says nothing about how it is made, so the inside is always there; a shut door hides it in the colouring.
  // Measured on his project: 583 polygons without the inside, 651 with it — 68 parts, and the price of a free switch.
  const showsInside = true;
  const data = useMemo(
    () => buildScene(project, {
      internals: showsInside,
      // The swing is the owner's and no display mode has an opinion about it: `swingModeFor` ignores its second
      // argument and returns the swing it was given (he answered «auto» twice with «أنا عايز الوحدات تتقفل وتتفتح زي
      // ما أنا عايز»). Passing the mode in here made the scene's DATA depend on the display mode, so every switch
      // rebuilt the whole kitchen: measured, `dataRev` went 1 -> 10 over six switches, and the meshes that live on a
      // wall (the splashback, its trim, the LED strip) came back as NEW objects each time - their `uuid` changed on
      // every switch. With the mode out of this list `dataRev` holds at 1 across the same six switches.
      //
      // This does NOT by itself fix the visibility drift measured on the same run (`splash-0` and `splash-trim-0-0`
      // still end visible after six switches): that has a second cause, and it is open.
      //
      // WHY the mode is out of the list, stated plainly so nobody puts it back by accident: it is out because
      // `swingModeFor` IGNORES its drawing argument today and returns the swing it was given. If that intent is ever
      // implemented - «auto opens in a drawing and shuts in a render» - the swing must be resolved AFTER the build,
      // by turning the doors on meshes that already exist, and NOT inside `buildScene`: a mode in this list is a
      // rebuild on every switch, which is what this patch removes.
      swing: { mode: swing, unitId: selected },
    }),
    [project, showsInside, swing, selected],
  );
  // Any change in where the kitchen stands re-frames the camera; nothing else does, so a rotation he set
  // himself survives an edit that does not move a unit.
  const layoutKey = useMemo(() => framingKey(data), [data]);
  // Base and upper run finishes, the one reader every view shares.
  const fin = useMemo(() => finishesOf(project), [project]);
  // The front's own colour decides how much light the room needs: a black kitchen and a cream one cannot share one
  // set of levels and both read their design colour.
  const gain = useMemo(() => lightGain(fin.base.colour), [fin.base.colour]);
  // The lights are built once, in a mount effect that runs after this one: the ref carries the first value in.
  const gainRef = useRef(gain);
  gainRef.current = gain;
  useEffect(() => {
    if (skyLight.current) skyLight.current.intensity = 0.035 * gain;
    if (shadowKey.current) shadowKey.current.intensity = 1.4 * gain;
    if (fillLight.current) fillLight.current.intensity = 0.05 * gain;
    if (windowLight.current) windowLight.current.intensity = 20 * gain;
    // No draw call here on purpose: this effect is declared before the scene effect, which re-runs whenever the
    // project does, so the levels are in place before that draw. Rendering on demand means a draw called here would
    // be thrown away by the one that follows it.
    const r = renderer.current;
    if (r) r.shadowMap.needsUpdate = true;
  }, [gain]);

  // one renderer, one scene, one camera for the life of the tab
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const el = host.current!;
    timings.current = { t0: performance.now(), renderer: 0, env: 0, scene: 0, firstDraw: 0 };
    // Depth precision on the drawing's near plane was tried here and measured: near 1.0 instead of 0.05 moved the
    // fringe from 471 to 479 pixels - nothing. The tie is not a precision fault, so the near plane stays as it was.
    let r: THREE.WebGLRenderer;
    const narrow = (window.innerWidth || 0) <= 768;
    const dpr = Math.min(window.devicePixelRatio || 1, narrow ? 1 : 2);
    try {
      // A sub-pixel edge with MSAA off breaks into a dashed line — a stone upstand's top edge was 17 dashes, and a
      // chamfer made it 33, because the fault is the sampling and not the shape. The capture path (?aa=1, used by the
      // screenshots and the sheets) turns antialiasing on; the phone keeps `dpr < 2`, so it pays nothing for it.
      // Antialiasing is always on now. It was switched off on a 2x screen to save fill, and the cost of that saving
      // was a 2 mm joint between two leaves - 0.4 of a pixel - breaking into a dashed line, which reads as a sketch
      // mark and not as a joint. The geometry stays at a real 2 mm; the sampler is what had to change.
      r = new THREE.WebGLRenderer({ antialias: true, alpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    } catch {
      // No WebGL on this device: say so plainly instead of leaving a dead screen.
      setFailed(true);
      return;
    }
    // A phone at DPR 2 means 780x1688 with antialias, a 1024 shadow map and a full-screen post pass. 1.5 is
    // the point where the edge still reads sharp on a phone and the fragment count drops by 44%.
    // A phone at DPR 3 was the single most expensive thing per frame, so the ratio was capped at 1.5 — which on his
    // 720x1600 phone drew the 3D at 540x693 and left it soft. The cap is 2: full sharpness on a 2x screen, and still
    // half the pixels of a 3x one.
    r.setPixelRatio(dpr);
    r.setSize(el.clientWidth, el.clientHeight);
    // Film-like tone mapping with a fixed exposure: without it the bright cream walls blew out and the
    // shadows crushed to black, which is what made the view read as a flat sketch.
    RectAreaLightUniformsLib.init();
    // ACES lifts the mid-greys and the IBL-lit areas toward the bright half, which is what put the darkest five per
    // cent of the frame at 103-109 against 21-78 in every reference: the picture was not over-lit, its tone curve was
    // pulling everything up. AgX keeps the shadows and the mid-tones apart, and the exposure comes down with it.
    r.toneMapping = THREE.AgXToneMapping;
    const expParam = (() => { try { return new URLSearchParams(window.location.search).get('exp'); } catch { return null; } })();
    r.toneMappingExposure = expParam != null && expParam !== '' ? Number(expParam) : 0.5;
    r.outputColorSpace = THREE.SRGBColorSpace;
    // The composer clears to the renderer's clear colour, so it has to match the scene background or the
    // post-processed view sits on a grey card instead of the room's own tone.
    r.setClearColor(0xffffff, 1);
    r.shadowMap.enabled = true;
    // The shadow does not change when the camera moves, only when the room does: it is re-rendered on a
    // geometry change (see the scene-contents effect), not on every frame.
    r.shadowMap.autoUpdate = false;
    // PCF, not PCFSoft: the soft variant ignores `shadow.radius`, so the shadow edge was one hard pixel — measured
    // at 58 levels in a single pixel on the wall under the wall units. PCF takes the radius and the edge grades.
    r.shadowMap.type = THREE.PCFShadowMap;
    el.appendChild(r.domElement);
    timings.current.renderer = performance.now() - timings.current.t0;
    const s = new THREE.Scene();
    // The composer tone-maps everything, the clear colour included, so a plain 0xf3efe8 came out grey. The
    // background is set above 1.0 in linear space so ACES lands it on the room's own cream.
    // `?bg=ff0000` paints the room's background a flat colour so a surface that lets the background through can be
    // counted instead of argued about: any pixel of that colour in the frame is a hole in the geometry.
    let bgParam: string | null = null;
    try { bgParam = new URLSearchParams(window.location.search).get('bg'); } catch { bgParam = null; }
    // The composer clears to the renderer's clear colour, so setting the scene background alone changed nothing:
    // a `?bg=` that leaves the frame exactly as it was is a check that can only pass.
    if (bgParam && /^[0-9a-f]{6}$/i.test(bgParam)) {
      s.background = new THREE.Color(`#${bgParam}`);
      r.setClearColor(new THREE.Color(`#${bgParam}`), 1);
    } else {
      s.background = new THREE.Color(0.95, 0.90, 0.80);
    }
    // A small procedural room, pre-filtered, so every finish has something to reflect: this is what makes a
    // matt lacquered front read as matt and the marble read as polished.
    const pmrem = new THREE.PMREMGenerator(r);
    const envTex = pmrem.fromScene(kitchenEnvironment(), 0.04).texture;
    s.environment = envTex;
    envTexRef.current = envTex;
    timings.current.env = performance.now() - timings.current.t0;
    // Tried at 0.75 for the dark blocks: it lifted the whole frame into a pale wash (mean 169 -> 193) and the black
    // area stayed black, so it is not a metal starved of reflections — it is a gap in the geometry. Back to 0.3.
    // The environment lit every surface by the same amount, so no face was ever brighter than another and the room
    // read flat however strong the key was. It is a bounce, not a fill: the key does the lighting.
    // The room's own light from its walls: at 0.05 the environment was on but doing nothing, so every surface met
    // the next at one flat value and the metal had nothing to reflect. A real share of the light, still under the key.
    // `?env=0.35` overrides it, so one build can be measured at several strengths instead of one build per number.
    const envParam = (() => { try { return new URLSearchParams(window.location.search).get('env'); } catch { return null; } })();
    // The strength now lives on each mesh's envMapIntensity, which is what main's table specifies; the two multiply,
    // so the scene-level number stays at 1.0 and the per-mesh numbers below are the whole answer.
    // 1.0 lit every surface from every direction, so nothing could be brighter than anything else: the splashback
    // measured 183 while the window behind it measured 174. A room's bounce is a share of the light, not the light.
    // At 0.4 the splash reads 151 beside the window and 132 under it, and the window is the brightest thing in the
    // frame at 157 - which is what a kitchen looks like on a bright day. `?env=` still overrides it for measuring.
    s.environmentIntensity = envParam != null && envParam !== '' ? Number(envParam) : 0.4;
    // `?nosh=1` renders with the shadow map off, so a band's variance can be read with and without shadows: that
    // separates "this band is shadowed" from "this band is several faces with different normals".
    const nosh = (() => { try { return new URLSearchParams(window.location.search).get('nosh') === '1'; } catch { return false; } })();
    if (nosh) r.shadowMap.enabled = false;
    noshShadow.current = nosh;
    // Count every mesh this view builds and throws away, so «a switch rebuilds nothing» is a number and not a claim.
    // The map is the one place both happen, so it is the one place that has to be counted.
    {
      const map = meshes.current;
      const set = map.set.bind(map);
      map.set = ((k: string, v: THREE.Mesh) => {
        built.current += 1;
        builtIds.current.push(k);
        if (builtIds.current.length > 24) builtIds.current.shift();
        return set(k, v);
      }) as typeof map.set;
      const del = map.delete.bind(map);
      map.delete = ((k: string) => {
        if (map.has(k)) {
          thrown.current += 1;
          thrownIds.current.push(k);
          if (thrownIds.current.length > 24) thrownIds.current.shift();
        }
        return del(k);
      }) as typeof map.delete;
      const clear = map.clear.bind(map);
      map.clear = (() => { thrown.current += map.size; return clear(); }) as typeof map.clear;
    }
    pmrem.dispose();
    const cam = new THREE.PerspectiveCamera(55, el.clientWidth / el.clientHeight, 0.05, 200);
    cam.fov = fovFor(cam.aspect);
    cam.updateProjectionMatrix();
    // Light: a soft sky fill, one shadow-casting key from the window side, and a cool bounce from the
    // opposite wall so a face turned away from the key still has shape instead of going flat.
    // A hard key drew a straight-edged diagonal across the base run and a crease across the floor. The light
    // that makes an interior read is the window, not the key: the key is now a soft top light and the fill is
    // raised so a face turned away from it keeps its shape instead of falling into a shadow with a cut edge.
    // «الإضاءة مسطحة»: the sky and the fill were almost off (0.03 and 0.05), so every surface the key light missed — a
    // cabinet's side, an appliance face, the plinth — went to pure black instead of a shaded grey.
    // «المشهد اتسطح»: a hemisphere light lifts every surface by the same amount, so the deepest pixel came up from 67
    // to 89 and the picture lost its gradient. It is a floor for the shadows now, not a source: the key does the light.
    // The ground colour is what every surface facing DOWN is lit by. It was a light beige, so a worktop's underside
    // and the recessed plinth took the same light as the faces above them: a plinth came out brighter than the door
    // above it, and a worktop's belly was as bright as its top. Dark ground, and the faces that point down stay dark.
    const sky = new THREE.HemisphereLight(0xffffff, 0x1a1a1a, dirWanted() ? 0.03 * gainRef.current : 0);
    s.add(sky);
    skyLight.current = sky;
    const dir = new THREE.DirectionalLight(0xfff0dc, dirWanted() ? 0.5 * gainRef.current : 0);
    // «مصدر ضوء واحد»: from straight above, every vertical face was in shadow and only the sky lit it, so the room
    // read as one flat value. The key now stands outside the window and rakes across the fronts, which is where the
    // light in a kitchen photograph comes from.
    dir.position.set(1.1, 3.2, -3.4);
    dir.castShadow = true;
    // 2048 cost four times the fill of 1024 and, on a phone, was the single most expensive thing per frame.
    dir.shadow.mapSize.set(1024, 1024);
    // 20 mm of normal bias pushed every shadow 20 mm off its own surface: the contact shadow under a unit was buried
    // in the bias, which is exactly what made the base runs read as floating. The bias wants to be about one texel of
    // the shadow map - 1024 over a ~4 m room is 4 mm - not 20.
    dir.shadow.bias = -0.0004;
    dir.shadow.normalBias = 0.004;
    // «ظل ناعم متدرّج»: the radius is what grades the edge, and it only works on PCF.
    dir.shadow.radius = 6;
    const sc = dir.shadow.camera;
    // The depth range follows the room too: a fixed 40 m is fine for a kitchen and clips the shadow of anything
    // bigger, and the light stands outside the room, so the far plane has to reach past it and back.
    sc.near = 0.5;
    // The camera was left at its default ±5 m, so 1024 pixels were spread over 10 m of room: 10 mm a texel, and a
    // radius over that is a blur of the wrong scale. Fitted to the room, the same map has 7 mm a texel and the
    // radius grades over the wall instead of over nothing.
    {
      // ONE placement, read here and by the scene pass that runs after every rebuild: two blocks computing the same
      // light meant the second quietly overrode the first.
      const win0 = data.boxes
        .filter((b) => b.kind === 'opening' && !(b.min.z <= 5 && b.max.z >= 1900))
        .sort((a, b) => (b.max.x - b.min.x) * (b.max.y - b.min.y) - (a.max.x - a.min.x) * (a.max.y - a.min.y))[0];
      const place = keyLightPlacement(data.bounds, win0 ? { minX: win0.min.x, maxX: win0.max.x, minY: win0.min.y, maxY: win0.max.y, head: win0.max.z } : undefined);
      dir.position.set(place.x, place.y, place.z);
      dir.target.position.set(place.cx, 0, place.cz);
      s.add(dir.target);
      const half = place.reach;
      sc.left = -half; sc.right = half; sc.top = half; sc.bottom = -half;
      // The far plane has to reach from the light, past the room and back: the light stands outside the window, so a
      // fixed 40 m spent the map's depth precision on empty air. Computed from where the light actually is.
      sc.far = Math.hypot(place.x - place.cx, place.y, place.z - place.cz) + place.diagonal;
      sc.updateProjectionMatrix();
    }
    s.add(dir);
    shadowKey.current = dir;
    // Measuring switch for the one thing a directional key cannot do: fall off. A directional light gives a flat
    // face the same N.L on every pixel, so a door came out std 2 of 255 whatever the environment or the roughness
    // said. `?key=spot` puts a spot at the window and lets the key carry less, which is the only way to find out
    // whether falloff is what the door is missing before changing the default.
    const keySpot = (() => { try { return new URLSearchParams(window.location.search).get('key') !== 'dir'; } catch { return false; } })();
    if (keySpot) {
      dir.intensity = 0.5 * gainRef.current;
      // Main's rig: the key stands half a metre outside the glass, at the opening's centre, and aims at a point on the
      // floor two metres inside. The angle is the opening's own width, so the cone is the window rather than a lamp:
      // angle = atan((halfWidth * 1.6) / 2.5). decay 2 is what makes the light fall off with distance at all.
      const winBox = data.boxes
        .filter((b) => b.kind === 'opening' && !(b.min.z <= 5 && b.max.z >= 1900))
        .sort((a, b) => (b.max.x - b.min.x) * (b.max.y - b.min.y) - (a.max.x - a.min.x) * (a.max.y - a.min.y))[0];
      const winW = winBox ? mm(Math.max(winBox.max.x - winBox.min.x, winBox.max.y - winBox.min.y)) : 1.2;
      const halfW = Math.max(0.4, winW / 2);
      // «نور نهار واقع على الأرضية»: the daylight was a spot the width of the window aimed two metres in, and the
      // floor under it was the same value as the floor beside it. Measured on the same camera, over the floor's own
      // box: mean 125.9 / std 35.9 at 1x, 137.9 / 42.2 at 3x, 148.9 / 47.8 at 4.5x with the cone at twice the
      // window's width. `?sun=` and `?sunAngle=` still override both for a measurement run.
      const qs = (k: string, d: number): number => { try { const v = new URLSearchParams(window.location.search).get(k); return v ? Number(v) : d; } catch { return d; } };
      const sunMul = qs('sun', 4.5);
      const spAngle = Math.atan((halfW * 1.6) / 2.5) * qs('sunAngle', 2.0);
      const sp = new THREE.SpotLight(0xfff0dc, 60 * gainRef.current * sunMul, 10, spAngle, 0.7, 2.0);
      sp.position.copy(dir.position);
      sp.target.position.copy(dir.target.position);
      sp.castShadow = true;
      sp.shadow.mapSize.set(1024, 1024);
      sp.shadow.bias = -0.0004;
      sp.shadow.normalBias = 0.004;
      sp.shadow.radius = 6;
      sp.shadow.camera.near = 0.4;
      sp.shadow.camera.far = 14;
      s.add(sp, sp.target);
    }
    // «النور مش بيلمس الحيطة»: the key stands outside the window's own corner, so on walls 1 and 2 its N·L is
    // negative and they were lit by the warm LED strip alone — a brown wall that read as a defect. The fill is the
    // light from the far corner that touches what the key cannot. 0.24 was a hint; it is a light now.
    // «الحيطة الداخلية رمادية غامقة»: the wall the key cannot reach is lit by this and the hemisphere alone, and at
    // 0.25 it read as a dark grey panel in a pale room. A pale wall bounces the window back into the room.
    const fill = new THREE.DirectionalLight(0xdce7ff, dirWanted() ? 0.38 * gainRef.current : 0);
    fillLight.current = fill;
    fill.position.set(-6, 5, -4);
    s.add(fill);
    // «إضاءة سقف»: the ceiling measured ONE value across its whole area — 247 on every pixel, std 0.0 — because
    // nothing lit it and nothing broke it up. Six spots in two rows, each with the lamp itself drawn, put pools of
    // light on the ceiling, the walls and the floor. No shadows from them: six shadow maps is a phone's frame rate.
    {
      const g = new THREE.Group();
      g.name = 'ceiling-lights';
      for (let i = 0; i < 16; i += 1) {
        const spot = new THREE.SpotLight(0xfff3e0, 1.0, 5.5, 0.7, 0.6, 1.5);
        spot.castShadow = false;
        const disc = new THREE.Mesh(
          new THREE.CircleGeometry(0.06, 20),
          new THREE.MeshStandardMaterial({ color: 0xfff8ec, emissive: 0xffeccb, emissiveIntensity: 1.6, roughness: 0.4 }),
        );
        disc.name = `ceiling-lamp-${i}`;
        disc.rotation.x = Math.PI / 2;
        g.add(spot, disc);
      }
      s.add(g);
      ceilLights.current = g;
    }
    // The light that makes an interior read: a rectangle area light the size of the window, just inside it,
    // pointed into the room. Uniform ambient fills shadows by definition; a big soft source does not.
    // A directional key lights every face in the room by the same amount, so a door came out one flat value: p2p 30
    // where the references run 77-112. A window is a local source, and its falloff is what puts a gradient across a
    // door and a run of light down a floor. The area light is the one light here with real falloff, so it carries the
    // gradient and the key carries the shadows.
    const win = new THREE.RectAreaLight(0xfff6e8, winWanted() ? 20 * gainRef.current : 0, 1.6, 1.2);
    win.lookAt(0, 1.2, 0);
    s.add(win);
    windowLight.current = win;
    const tapeGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    const tapeLine = new THREE.Line(tapeGeo, new THREE.LineBasicMaterial({ color: 0x0f766e }));
    tapeLine.visible = false;
    s.add(tapeLine);
    tape.current = tapeLine;
    // Ambient occlusion: corners, the recess under the plinth and where a unit meets a wall are darker than
    // the face beside them. Without it every surface reads as one flat value, which is what made the view a
    // sketch. SSAO on the working view only; the exported GLB carries the geometry, not the shading.
    // Ambient occlusion was tuned twice and never showed in a frame (build 108), while costing a second full
    // scene render plus a blur every frame. It is off; the shadow map and the window light carry the shading.
    // Poly Haven, CC0: real PBR sets rather than a procedural wash. A flat colour with a roughness number
    // never reads as a surface, whatever the exposure.
    const base = import.meta.env.BASE_URL || '/';
    const load = (set: string, repeat: [number, number]): THREE.Texture[] => {
      const map = (file: string): THREE.Texture => {
        const t = new THREE.TextureLoader().load(`${base}tex/${set}/${file}`);
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.repeat.set(repeat[0], repeat[1]);
        // Albedo is sRGB; a roughness or normal map read as sRGB renders everything dark and shiny in the
        // wrong places. Getting this wrong is what turned the first textured frame almost black.
        t.colorSpace = file === 'diffuse.jpg' ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        return t;
      };
      return [map('diffuse.jpg'), map('rough.jpg'), map('nor_gl.jpg')];
    };
    pbr.current = {
      metal: load('metal_plate_02', [2, 2]),
      stone: load('marble_01', [1, 1]),
      tile: load('long_white_tiles', [3, 1]),
      wall: load('white_plaster_02', [3, 3]),
      // Poly Haven, CC0: a walnut veneer used for its relief and its gloss variation only. The leaf keeps the colour
      // he picked; what it gains is a surface that answers the light in a way a flat colour cannot.
      leaf: load('walnut_veneer', [1, 1]),
      floor: load('long_white_tiles', [6, 4]),
    };
    brushed.current = brushedTexture();
    stone.current = stoneTexture();
    skyTex.current = skyTexture();
    renderer.current = r;
    scene.current = s;
    // Dev-only handle for the frames I measure: a render that does not show the sky has to be asked which mesh is
    // missing rather than guessed at. Stripped from a production build by the import.meta.env guard.
    if (import.meta.env.DEV) (window as unknown as { __scene?: THREE.Scene }).__scene = s;
    if (import.meta.env.DEV) {
      const dbg = window as unknown as Record<string, unknown>;
      dbg.__scene = s;
      dbg.__cam = cam;
      dbg.__THREE = THREE;
      dbg.__draw = draw;
      dbg.__info = (): { calls: number; tris: number } => ({ calls: r.info.render.calls, tris: r.info.render.triangles });
    }
    camera.current = cam;
    const ro = new ResizeObserver(() => {
      const w = el.clientWidth, h = el.clientHeight;
      if (!w || !h) return;
      r.setSize(w, h);
      cam.aspect = w / h;
      cam.fov = fovFor(cam.aspect);
      cam.updateProjectionMatrix();
      draw();
    });
    ro.observe(el);
    return () => {
      ro.disconnect();
      for (const m of meshes.current.values()) {
        scene.current?.remove(m);
        m.geometry.dispose();
        disposeMaterial(m.material as THREE.Material | THREE.Material[]);
      }
      meshes.current.clear();
      if (mergeCache.current) {
        for (const o of mergeCache.current.objects) o.traverse((x) => { const g = (x as THREE.Mesh).geometry; if (g) g.dispose(); });
        mergeCache.current = null;
      }
      for (const sp of wallLabels.current.values()) {
        scene.current?.remove(sp);
        sp.material.map?.dispose();
        sp.material.dispose();
      }
      wallLabels.current.clear();
      if (edgeLayer.current) { s.remove(edgeLayer.current.object); disposeEdgeLayer(edgeLayer.current); edgeLayer.current = null; }
      if (outline.current) { outline.current.geometry.dispose(); disposeMaterial(outline.current.material as THREE.Material | THREE.Material[]); outline.current = null; }
      // The cube target and the pre-filtered environment are GPU memory the renderer does not own: without these the
      // texture stayed on the card after every mount, and the export path mounts and unmounts the view repeatedly.
      cubeRT.current?.dispose();
      cubeRT.current = null;
      cubeCam.current = null;
      s.environment = null;
      envTexRef.current?.dispose();
      envTexRef.current = null;
      skyTex.current?.dispose();
      skyTex.current = null;
      // The six catalogue sets the renderer loads: three maps each, all GPU memory the renderer does not free.
      disposeTextureSets([pbr.current.metal, pbr.current.stone, pbr.current.wall, pbr.current.floor, pbr.current.tile, pbr.current.leaf]);
      pbr.current = {};
      for (const [, l] of bayLights.current) { l.dispose(); }
      ceilLights.current = null;
      bayLights.current.clear();
      for (const ref of [contact, ceilGrad, splashLine, glow]) {
        const m = (ref as { current: THREE.Mesh | null }).current;
        if (m) { m.geometry.dispose(); disposeMaterial(m.material as THREE.Material | THREE.Material[]); (ref as { current: THREE.Mesh | null }).current = null; }
      }
      stone.current?.dispose();
      stone.current = null;
      brushed.current?.dispose();
      brushed.current = null;
      // `dispose()` frees what the renderer owns; it does NOT give the WebGL CONTEXT back. The export mounts this
      // view a second time while the working one is still alive, and two live contexts on the same page is what
      // killed the tab on a 4100 x 3600 kitchen: the export died 16 s in with no page written, while the same
      // export with this view skipped finished in 26 s. forceContextLoss is the call that returns the context, and
      // it goes first: the context is what owns the resources, so it is given back before the renderer lets go of
      // its own bookkeeping.
      try { r.forceContextLoss(); } catch { /* already lost */ }
      r.dispose();
      if (r.domElement.parentElement === el) el.removeChild(r.domElement);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /**
   * How far the eye may stand from the target before it is inside a wall or a cabinet.
   *
   * «الكاميرا بتدخل في الحيطة وهو بيلف»: the orbit turns the eye around a target at a fixed distance, and at the corner
   * and eye presets that distance is 2.3 m and 2.2 m inside a room 4.1 x 3.6 m. Measured over a full turn in 24 steps
   * of 15 degrees: the nearest visible solid was 0.000 m at 10 of 24 steps at the corner preset and 9 of 24 at the eye
   * preset, against a near plane of 0.05 m - the frame was drawing the inside of the wall it had walked into.
   *
   * The distance that is allowed is the distance to the first solid along the eye's own direction, less a margin wider
   * than the near plane. Nothing is clamped when the way is clear, and the wanted distance is never overwritten: the
   * eye glides back out to it as soon as the direction is clear again.
   */
  const solidBoxes = useRef<{ built: number; boxes: THREE.Box3[] }>({ built: -1, boxes: [] });

  /** The nearest solid to a point, in metres. The room's own boxes, not its triangles: a box is never smaller than the
   * cabinet it holds, so a distance measured against it is never optimistic. The boxes are cached against `built` -
   * they only change when the geometry is rebuilt - because the first version measured them from scratch and cost
   * 2.2 ms of every frame's bookkeeping against 0.4 ms before it. */
  const nearestSolidAt = (p: THREE.Vector3): number => {
    const cache = solidBoxes.current;
    if (cache.built !== built.current) {
      cache.built = built.current;
      cache.boxes = [...meshes.current.values()].map((m) => new THREE.Box3().setFromObject(m));
    }
    let best = Number.POSITIVE_INFINITY;
    for (const box of cache.boxes) {
      const d = box.distanceToPoint(p);
      if (d < best) best = d;
    }
    return best;
  };

  /**
   * How far the eye may stand from the target before it is inside a wall or a cabinet.
   *
   * «الكاميرا بتدخل في الحيطة وهو بيلف»: the orbit turns the eye around a target at a fixed distance, and at the corner
   * and eye presets that distance is 2.3 m and 2.2 m inside a room 4.1 x 3.6 m. Measured over a full turn in 24 steps
   * of 15 degrees, against a near plane of 0.05 m: the nearest visible solid was 0.000 m at 10 of 24 steps at the
   * corner preset and 9 of 24 at the eye preset - the frame was drawing the inside of what the eye had walked into.
   *
   * A ray down the eye's own line was the first attempt and it was not enough: it asked what is in FRONT of the eye,
   * and the thing that clips the near plane is usually beside it - a worktop edge, a shelf. Measured with the ray rule:
   * 1 of 24 steps still cut at the corner preset and 5 of 24 at the eye preset, the nearest solid 0.05 m and 0.03 m.
   * So the question asked here is the one that matters: stand the eye at a distance and measure how far the nearest
   * solid is from the eye itself. The first distance, walking in from the one he asked for, that leaves 0.25 m of air
   * wins - five near planes. `o.radius` is never overwritten, so the eye glides back out as soon as the way is clear.
   */
  const allowedRadius = (o: { target: THREE.Vector3; theta: number; phi: number; radius: number }): number => {
    const sinPhi = Math.sin(o.phi);
    EYE_DIR.set(sinPhi * Math.cos(o.theta), Math.cos(o.phi), sinPhi * Math.sin(o.theta));
    let best = 0.4;
    let bestAir = -1;
    for (let r = o.radius; r >= 0.4; r -= 0.15) {
      EYE_HIT.copy(o.target).addScaledVector(EYE_DIR, r);
      const air = nearestSolidAt(EYE_HIT);
      if (air >= 0.25) return r;
      if (air > bestAir) { bestAir = air; best = r; }
    }
    return best;
  };

  /**
   * A finger is on the glass. While it is, the frame is drawn at 70% of the device ratio; the first frame after the
   * release is drawn at the full one again. This is a change made for a real GPU: the fill is what a phone pays for a
   * frame, and 49% of the pixels is 49% of that. It does not show in the SwiftShader harness (measured: the frame's
   * wall clock there is spent presenting the canvas, not filling it), so it is not claimed as a measured speed-up -
   * what IS measured is that the picture after the release is the picture from before the gesture, pixel for pixel.
   */
  const interacting = useRef(false);

  /** One step of zoom, by the same rule the pinch uses: the bounds are `zoomBounds`, and the wall clamp in `draw`
   * keeps the eye out of what it would otherwise walk into. */
  const zoomBy = (factor: number): void => {
    const cam = camera.current;
    const o = orbit.current;
    const zb = cam
      ? zoomBounds(
        { w: mm(data.bounds.maxX - data.bounds.minX), d: mm(data.bounds.maxY - data.bounds.minY), h: mm(project.ceilingHeight ?? 2400) },
        cam.fov,
        cam.aspect,
      )
      : { min: 0.4, max: 60 };
    o.radius = Math.min(zb.max, Math.max(zb.min, o.radius * factor));
    draw();
  };

  const draw = (): void => {
    if (!timings.current.firstDraw) timings.current.firstDraw = performance.now() - timings.current.t0;
    const r = renderer.current, s = scene.current, c = camera.current;
    if (!r || !s || !c) return;
    const tStart = performance.now();
    // The interactive frame is drawn smaller, and the still frame is drawn at the real ratio. `setSize` is called with
    // the CSS size so the canvas keeps filling the view; only the buffer behind it changes.
    {
      const full = Math.min(window.devicePixelRatio || 1, (window.innerWidth || 0) <= 768 ? 1 : 2);
      const want = interacting.current ? full * 0.7 : full;
      if (Math.abs(r.getPixelRatio() - want) > 1e-3) {
        r.setPixelRatio(want);
        r.setSize(host.current?.clientWidth || 1, host.current?.clientHeight || 1);
      }
    }
    const o = orbit.current;
    const sinPhi = Math.sin(o.phi);
    // The eye stops short of the first solid in its way; `o.radius` keeps the distance he asked for.
    const rad = Math.min(o.radius, allowedRadius(o));
    c.position.set(
      o.target.x + rad * sinPhi * Math.cos(o.theta),
      o.target.y + rad * Math.cos(o.phi),
      o.target.z + rad * sinPhi * Math.sin(o.theta),
    );
    c.lookAt(o.target);
    // Drop the walls the camera is standing outside of: from outside, a near wall hides the whole kitchen.
    // «علب بتختفي وعلب بتظهر»: the rule that drops what the camera stands outside of belongs to the coloured room,
    // where a wall between the eye and the kitchen hides it. The drawing has no wall to hide behind - the walls are
    // already off - so the rule only took boxes out of the picture and put them back as the camera moved. With no cut
    // plane named, the block below restores everything it hid last frame, and the drawing hides nothing.
    const cutPlanes: Array<{ centre: THREE.Vector3; outward: THREE.Vector3 }> = [];
    for (const [id, w] of wallCull.current) {
      const m = meshes.current.get(id);
      const outside = w.outward.dot(CULL_VEC.subVectors(c.position, w.centre)) > 0.15;
      if (outside) cutPlanes.push(w);
      if (!m) continue;
      m.visible = !outside;
    }
    // Everything standing against a wall goes with it. The splashback and the run behind the cut wall were still
    // drawn from behind and filled half the default frame: they carry their own ids, so the wall's own test never
    // reached them. A mesh within a run's depth of a cut wall's plane, on the room side of it, is part of that wall.
    // Two-way, for the same reason as the unit cull below: this hid the run behind a cut wall and never put it back, so
    // a camera that came round to the other side found the kitchen missing its fittings. `cutWallMeshes` is exactly
    // what this rule hid last frame; anything it no longer names is restored, and nothing else is touched.
    {
      // Two scratch objects for the whole pass, not two per mesh: this loop runs over every mesh in the room on
      // every frame the camera moves, and it was building a fresh Box3 and a fresh Vector3 for each one - a few
      // thousand short-lived objects a frame, which the phone's collector then has to find and throw away.
      const centreOf = CULL_CENTRE;
      const near = new Set<THREE.Object3D>();
      if (cutPlanes.length) {
        for (const [id, m] of meshes.current) {
          if (wallCull.current.has(id)) continue;
          if (m.userData.kind === 'wall' || m.userData.kind === 'floor' || m.userData.kind === 'ceiling') continue;
          // «العلب بتختفي»: a unit is never hidden by this rule, in any view. Measured: 27 of 48 units were drawn at the
          // starting camera and 23 went at half a turn, because a unit standing within 750 mm of a cut wall went with
          // the wall. The wall hides what is behind it by itself; a unit that is in the room stays in the picture.
          if (m.userData.unitId !== undefined) continue;
          CULL_BOX.setFromObject(m).getCenter(centreOf);
          for (const w of cutPlanes) {
            const d = w.outward.dot(CULL_VEC.subVectors(centreOf, w.centre));
            if (d > -0.75 && d < 0.15) { near.add(m); break; }
          }
        }
      }
      // Only a mesh this rule actually hid is remembered. A mesh another rule has already hidden - the drawing's own
      // decorations, a splashback the mode takes away - was being taken over here and then restored to VISIBLE, which
      // is how three meshes came back in the drawing after six mode switches that were hidden when it was first
      // entered: `splash-0`, `splash-trim-0-0`, `led-strips`, measured. A rule restores what it took, nothing else.
      for (const m of near) {
        if (!m.visible) continue;
        m.visible = false;
        cutWallMeshes.current.add(m);
      }
      for (const m of [...cutWallMeshes.current]) {
        if (near.has(m)) continue;
        cutWallMeshes.current.delete(m);
        m.visible = true;
      }
    }
    // And no second rule hides a unit either: this one hid any unit whose CENTRE sat more than 150 mm outside a cut
    // wall's plane, and a centre is not a measure of a unit. Removed in every view - the depth buffer draws a wall in
    // front of what stands behind it, and a wall that is cut is not there at all.
    // A unit goes as one piece. Every mesh that belongs to a unit is hidden with it: the body was culled and the
    // leaf stayed, which is the box floating over the cut edge he saw on the sheet's page.
    // Only from OUTSIDE the room. The test asks whether the eye stands beyond a unit's own plane, which is the right
    // question for a camera looking into a cut-away room and the wrong one for a camera standing in the kitchen: from
    // inside, every unit across the room is beyond its own plane and was hidden. That is the screenshot he sent -
    // «الرخامة باينه والوحدات مختفية»: the worktop of the run in front of him drawn, the carcasses of the run opposite
    // gone, because the worktop carries no unit id and the carcasses do.
    const roomMinX = mm(data.bounds.minX), roomMaxX = mm(data.bounds.maxX);
    const roomMinZ = planZ(data.bounds.minY), roomMaxZ = planZ(data.bounds.maxY);
    const insideRoom = c.position.x > roomMinX && c.position.x < roomMaxX
      && c.position.z > roomMinZ && c.position.z < roomMaxZ;
    // Two-way, and that is the whole point. This hid a unit and nothing ever brought it back: the camera moved, the
    // dot changed side, and the mesh stayed invisible for the rest of the session — «في وحدات ممسوحة». He is right,
    // and it was one-way culling that did it. A mesh hidden here is remembered, and put back the moment the rule stops
    // naming it; inside the room nothing is culled at all, which is what `insideRoom` was added for.
    // «العلب بتختفي»: no rule hides a unit any more, in any view. This one hid a unit whose outward plane faced away
    // from the camera - the classic "the far run is not drawn" - and the measured count was 36 of 48 drawn with it in
    // place. Nothing here needs it: a unit behind a wall is hidden by the wall itself, and a wall that is cut is not
    // there at all. Everything this rule ever hid comes back, once.
    if (culledMeshes.current.size) {
      for (const m of culledMeshes.current) m.visible = true;
      culledMeshes.current.clear();
    }
    // The export is a picture for a client; the interactive view is a work surface. On the paper's perspective page a
    // unit the eye stands behind shows its BACK - a bare board with no fronts - and two of them filled the frame:
    // «لوح بنّي على الشمال ولوح رمادي على اليمين سادّين». So the export alone drops a unit whose own outward direction
    // faces the camera, and its fillers with it (a filler is a unit too, so it goes by the same test). The interactive
    // view keeps all 48: he asked to see every box, and a rule that hid one there is the fault that was removed twice.
    // `capturePaper` is set by the export path and by nothing else, so this cannot be switched on by mistake.
    if (capturePaper) {
      const seenNow = new Set<THREE.Object3D>();
      for (const [id, u] of unitCull.current) {
        if (u.outward.dot(CULL_VEC.subVectors(c.position, u.centre)) <= 0) continue;
        for (const [, m] of meshes.current) {
          if ((m.userData.unitId as string | undefined) !== id) continue;
          m.visible = false;
          seenNow.add(m);
        }
      }
      for (const m of seenNow) exportCulled.current.add(m);
      for (const m of [...exportCulled.current]) {
        if (seenNow.has(m)) continue;
        exportCulled.current.delete(m);
        m.visible = true;
      }
    } else if (exportCulled.current.size) {
      for (const m of exportCulled.current) m.visible = true;
      exportCulled.current.clear();
    }
    // A sky card is only seen from inside the room, through its own opening. The live camera's signed distance from
    // the opening's outward normal answers that on every draw: no cached paper-cutaway result, which could have been
    // decided before the preset put the camera on its final side of the wall.
    for (const [id, m] of sky.current) {
      const out = skyOut.current.get(id);
      if (!out) continue;
      const dot = (c.position.x - m.position.x) * out.x + (c.position.z - m.position.z) * out.y;
      m.visible = dot < 0;
    }
    // A pane of glass belongs to the inside of the room. The sheet's page stands outside it, to see the whole kitchen,
    // and from there the window's glass sat between the camera and the drawing and washed the frame grey - measured in
    // the captured frame's own mesh list: two opening panes at 0.22 opacity, a 1x1x1 door pane and a 1.2x1.0 window
    // pane, over everything. Only the glass goes: the head, the sill, the jambs and the sash bars are opaque and they
    // are what says «this is a window» rather than a hole.
    // The near wall of the room, as a cutting plane. The page's camera stands outside the room to see the whole
    // kitchen, and everything nearer to it than the near wall - the walls themselves, their glass, the room's own
    // envelope - is between the eye and the drawing. Hiding it by name did not work: a wall is ONE merged mesh whose
    // box is centred on the room, so a filter that asks «is this in front?» answers no for the very wall in front. A
    // plane asks the question of the geometry instead of the name, and it cuts merged meshes correctly.
    const bminX = mm(data.bounds.minX), bmaxX = mm(data.bounds.maxX);
    const bminZ = planZ(data.bounds.minY), bmaxZ = planZ(data.bounds.maxY);
    const cut: THREE.Plane[] = [];
    // The page keeps the room's walls and loses its ceiling. That is the arrangement he settled on, after every other
    // one was measured on this page today: a kept wall hides the run standing against it, a cut wall leaves a jagged
    // edge across the frame, a see-through wall washes the drawing grey, and no walls at all leaves the upper units
    // hanging in the air. The ceiling is different - it is one flat pale plane that covered the top of the page, and
    // with it gone the room reads as an open box with the kitchen in it. So: walls as the view already draws them,
    // floor, units, no ceiling glow.
    const hiddenForPaper: THREE.Object3D[] = [];
    // What each one's visibility was BEFORE the page took it away. The restore used to set them back to `true`, which
    // is not the same thing: measured over six mode switches, three meshes came back visible in the drawing that were
    // hidden when it was first entered. A restore puts back what it took, not what it hopes for.
    const paperVisWas = new Map<THREE.Object3D, boolean>();
    if (paperCaptureWanted || capturePaper) {
      if (ceilGrad.current) {
        hiddenForPaper.push(ceilGrad.current);
        paperVisWas.set(ceilGrad.current, ceilGrad.current.visible);
        ceilGrad.current.visible = false;
      }
    }
    // The drawing's merged groups. The culling above decides per part exactly as it did before the merge; a group is
    // drawn when any of its parts would have been, and the parts themselves are taken back out of the frame so that
    // nothing is drawn twice. A group is one wall, or one unit, or one thing culled by its own name.
    // The merge stands for a group only while the culling agrees about the whole group. The moment it does not - a
    // splashback the cut-wall rule hides on its own, one mesh of a unit - the parts go back into the frame and are
    // drawn exactly as they were drawn before the merge. A group is never allowed to overrule a per-mesh decision,
    // which is what makes this a draw-call change and not a change to the picture.
    if (mergeGroups.current.length) {
      for (const grp of mergeGroups.current) {
        let all = true;
        for (const m of grp.members) if (!m.visible) { all = false; break; }
        grp.obj.visible = all;
        if (all !== grp.merged) {
          grp.merged = all;
          for (const m of grp.members) { if (all) s.remove(m); else s.add(m); }
        }
      }
    }
    // A number chip is drawn only when the cabinet it names is what the eye sees at that point: a ray from the camera
    // to the chip, and the first mesh it meets has to belong to the same unit. A wall, a neighbouring cabinet or an
    // appliance in front of it hides the number, because a number on something the customer cannot see is worse than no
    // number. Measured before this rule: 44 chips drawn from the corner view, and 4 of them sat on bare wall
    // (units 30, 31, 26, 27) where the cabinet was hidden behind the near wall.
    // This replaces a depth-buffer test, which failed: `depthTest: true` with the chip 60 mm off its face toward the
    // room centre hid every one of the 44 (0 green pixels on the canvas against 44 chips drawn), because the room
    // centre is not the direction a cabinet's face looks.
    const chipKey = `${c.position.x.toFixed(3)},${c.position.y.toFixed(3)},${c.position.z.toFixed(3)}`;
    if (unitNumberLabels.current.size && chipKey !== chipCamKey.current) {
      chipCamKey.current = chipKey;
      // A wall is drawn for the inside only, so a ray that reaches it from outside the room passes straight through
      // it: the wall is single-sided and the raycaster honours that. Measured with the walls as they are: 18 chips
      // drawn at the corner view and 7 of them sat on the bare near wall (units 32, 31, 30, 26, 28, 29, 27), because
      // their cabinets stood behind a wall the ray never met. The walls are made two-sided for the length of the test
      // and put back before anything is drawn, so the picture is unchanged and only the test can see them.
      // A ray that reaches a wall from outside the room passes through it: the wall is drawn for the inside only, and
      // the raycaster honours the material's side. Measured with the walls as they are: 18 chips drawn at the corner
      // view and 7 of them sat on the bare near wall (units 32, 31, 30, 26, 28, 29, 27). So the walls are tested as
      // volumes instead - a segment from the eye to the chip against each wall's box - which has no side to be on.
      const wallBoxes: THREE.Box3[] = [];
      for (const [, wm] of meshes.current) {
        if (!/^wall/.test((wm as THREE.Object3D).name ?? '')) continue;
        if (!(wm as THREE.Object3D).visible) continue;
        wallBoxes.push(new THREE.Box3().setFromObject(wm as THREE.Object3D));
      }
      // Which cabinets are actually drawn this frame: the wall cull takes a whole run with the wall it stands on, and a
      // number for a cabinet that is not in the picture is the defect this whole test exists for. Measured with the
      // raycast alone: 6 chips at the high-n view sat on the wall with their cabinets culled.
      const drawnUnits = new Set<string>();
      for (const [, m] of meshes.current) {
        const uid = m.userData?.unitId as string | null | undefined;
        if (uid && m.visible) drawnUnits.add(uid);
      }
      for (const [id, sp] of unitNumberLabels.current) {
        CHIP_DIR.subVectors(sp.position, c.position);
        const dist = CHIP_DIR.length();
        CHIP_DIR.divideScalar(dist || 1);
        // The chip is held at one size on the glass, not one size in the room: a world-sized chip measured 8 CSS px of
        // chip and 5 px of digit on a 360 px wide phone, and a chip large enough to read in the hand (0.45 m) measured
        // 27 px here and then collided at four of the five views (closest pair 21 px against a 27 px chip). A constant
        // screen size is the only one that is readable near and far and that can be checked against a phone.
        const dev = r.domElement.height;
        const css = r.domElement.clientHeight || dev;
        const wantDevice = 26 * (dev / Math.max(1, css));
        sp.scale.setScalar((wantDevice * dist * Math.tan((45 * Math.PI) / 360)) / (dev / 2));
        // A sprite's own raycast reads `raycaster.camera.matrixWorld`, and the chip sprites are children of the scene
        // the ray walks, so the camera has to be on the raycaster or the walk throws before it reaches a mesh.
        CHIP_RAY.camera = c;
        CHIP_RAY.set(c.position, CHIP_DIR);
        CHIP_RAY.near = 0.01;
        CHIP_RAY.far = Math.max(0.02, dist - 0.01);
        CHIP_HITS.length = 0;
        CHIP_RAY.intersectObjects(s.children, true, CHIP_HITS);
        // The ray is cast FROM the chip TOWARDS the eye, not the other way round. A wall is built for the inside only,
        // and a ray that reaches it from outside the room passes through it; a ray leaving the room meets that same
        // face frontally and registers. Measured with the ray the other way: 6 chips at the high-n view sat on a wall
        // with their cabinets hidden behind it.
        let seen = drawnUnits.has(id);
        CHIP_RAY.set(sp.position, CHIP_DIR.negate());
        CHIP_RAY.near = 0.01;
        CHIP_RAY.far = dist;
        CHIP_HITS.length = 0;
        CHIP_RAY.intersectObjects(s.children, true, CHIP_HITS);
        for (const h of CHIP_HITS) {
          if (h.distance >= dist - 0.02) break;
          const ob = h.object as THREE.Object3D;
          if (ob.visible === false) continue;
          if ((ob as unknown as { isSprite?: boolean }).isSprite) continue;
          const name = ob.name ?? '';
          const uid = ob.userData?.unitId as string | null | undefined;
          // Its own cabinet in the way means the number is on the cabinet it names. A unit's edge trim and door parts
          // are named `u_xxx-...` with no `unitId`, and the face decorations are `underline` / `front-shadow` with no
          // attribution at all, so both are skipped: they are the cabinet, not something in front of it.
          if (uid === id || name.startsWith(id)) continue;
          if (uid != null) { seen = false; break; }
          if (/^(wall|floor|ceiling)/.test(name)) { seen = false; break; }
          if (uid == null && (name === '' || /-(edge|shadow|underline)$/.test(name))) continue;
          seen = false;
          break;
        }
        sp.visible = seen;
      }
      // Two numbers on top of each other are one number. The chip is a fixed size on the glass now, so two cabinets
      // that project near the same point collide at any distance; the nearer cabinet keeps its number and the farther
      // one goes, because the one the customer is looking at is the one he is pointing at. Measured before this pass,
      // at 22 CSS px: the closest pair at the corner view was 21 px, i.e. one chip over another.
      {
        const dev = r.domElement.height;
        const halfTan = Math.tan((45 * Math.PI) / 360);
        const kept: Array<{ x: number; y: number; px: number }> = [];
        const order = [...unitNumberLabels.current.values()]
          .filter((sp) => sp.visible)
          .map((sp) => ({ sp, d: sp.position.distanceTo(c.position) }))
          .sort((a, b) => a.d - b.d);
        for (const { sp, d } of order) {
          const v = sp.position.clone().project(c);
          const px = ((sp.scale.x / d) * (dev / 2) / halfTan) * ((sp.userData.glyph as number | undefined) ?? 1);
          const x = ((v.x + 1) / 2) * r.domElement.width;
          const y = ((1 - v.y) / 2) * dev;
          // A gap of CHIP_GAP px has to stay between two numbers: touching edges read as one cluster (measured: a 0 px
          // gap at the corner view, chip 26 and closest pair 26), and a number read wrong is worse than no number.
          const hits = kept.some((k) => Math.hypot(k.x - x, k.y - y) < (k.px + px) / 2 + CHIP_GAP);
          if (hits) sp.visible = false;
          else kept.push({ x, y, px });
        }
      }
    }
    // One render per update. This used to render here AND schedule a second identical render on the next
    // animation frame, which doubled every frame's cost for a picture that was already on screen.
    // `?perf=1` records the draw's own duration into `window.__renderMs` so a change can be costed in milliseconds
    // instead of argued about. Instrumentation only: it changes nothing that is drawn.
    const tRender = performance.now();
    r.render(s, c);
    const renderMs = performance.now() - tRender;
    if (perfWanted()) {
      const w = window as unknown as { __renderMs?: number[] };
      (w.__renderMs ??= []).push(renderMs);
    }
    if (FRAME_COST.length >= 400) FRAME_COST.shift();
    FRAME_COST.push({ total: performance.now() - tStart, render: renderMs, calls: r.info.render.calls, tris: r.info.render.triangles });
    // The sheet's engineering frame is read back HERE, after the frame is drawn and before this tick ends.
    //
    // It used to be read inside the effect that builds the scene, which runs once when the geometry changes — at
    // that moment the camera had not been placed by the preset yet, so the page came out white and stayed white:
    // the effect never ran again to correct it. The drawing buffer is only readable in the same tick as the render
    // (`preserveDrawingBuffer` keeps it, but the camera has to be right first), so this is the one place it works.
    // The sheet's still is taken when the sheet asks for it, not on every frame of the drawing.
    //
    // It used to fire whenever the drawing was on screen, once every 1.5 s of drawing: a 1600x1200 render, a pixel
    // readback and a JPEG encode, on a phone, while he is turning the kitchen. The export already asks properly -
    // `paperShotNow` raises `paperCaptureWanted` and waits for two fresh frames - so the drawing being on screen was
    // never the question. Measured on this file: with the drawing idle nothing drew at all, so the cost fell on every
    // pan and zoom instead of on the export.
    if (capturePaper || paperCaptureWanted) {
      const rr = renderer.current;
      const now = Date.now();
      if (rr && now - lastPaperAt > 1500) {
        lastPaperAt = now;
        const w = rr.domElement.clientWidth, h = rr.domElement.clientHeight;
        // The screen's own size and lens are put back in a `finally`, and that is a correctness fix: the capture below
        // throws on a blank frame (and on a lost context), and the old code restored the size after the capture, so a
        // failed capture left the canvas at PAPER_PX 1600x1200 with `updateStyle=false` while the box on the page was
        // 800x459. The picture was then a 4:3 buffer squeezed into a 1.74:1 box, and the lens kept the page's aspect:
        // measured, `backing [1600,1200] · client [800,459] · dpr 1` with `camera.aspect 1.333`.
        try {
          rr.setSize(PAPER_PX.w, PAPER_PX.h, false);
          const pageW = PAPER_PX.w, pageH = PAPER_PX.h;
          c.aspect = pageW / pageH;
          c.updateProjectionMatrix();
          c.updateMatrixWorld(true);
          rr.render(s, c);
          // A lost context still hands back a canvas, and it does so before the browser announces the loss:
          // `isContextLost()` answered no while the frame was solid black. So the question is asked of the PICTURE.
          //
          // And the picture is asked for twice. A readback can land before the frame is finished - on software WebGL
          // the same environment gave one pass and three blanks at the same size, and `preserveDrawingBuffer` made no
          // difference, because the frame was unfinished and not lost. `finish()` waits for the draw to land; if the
          // canvas is still blank, the frame is drawn once more and read again. Only after that is it a failure.
          const gl = rr.getContext();
          gl.finish();
          if (isBlankCanvas(rr.domElement)) {
            rr.render(s, c);
            gl.finish();
          }
          if (isBlankCanvas(rr.domElement)) {
            paperShot = null;
            throw new Error('the paper frame came back blank twice');
          }
          lastListing = listingOf(meshes.current as unknown as Map<string, THREE.Object3D>);
          paperShot = { dataUrl: rr.domElement.toDataURL('image/jpeg', 0.94), width: rr.domElement.width, height: rr.domElement.height };
          // Which kitchen this frame is a picture of. The sheet falls back to a stored frame on a device with no
          // usable WebGL, and without this the fallback prints a kitchen the client has already changed.
          paperShotSig = sceneSig(project);
          paperFrames += 1;
        } catch {
          /* a canvas that cannot be read back is not worth failing the frame for */
        } finally {
          // The ceiling goes back on for the screen: he is designing a room, and the page is the only view without it.
          for (const m of hiddenForPaper) m.visible = paperVisWas.get(m) ?? true;
          rr.setSize(w, h, false);
          c.aspect = w / h;
          c.fov = fovFor(c.aspect);
          c.updateProjectionMatrix();
          c.updateMatrixWorld(true);
          rr.render(s, c);
        }
      }
    }
  };

  // scene contents: added, updated and disposed by id, never rebuilt wholesale
  useEffect(() => {
    const s = scene.current;
    if (!s) return;
    if (lastData.current !== data) { lastData.current = data; dataRev.current += 1; }
    // The shadow camera is fitted to the room itself: a fixed box either clipped the far wall or spent the
    // whole map on empty floor.
    const k = shadowKey.current;
    if (k) {
      const place = keyLightPlacement(data.bounds);
      const cx = place.cx, cz = place.cz, reach = place.reach;
      k.position.set(place.x, place.y, place.z);
      k.target.position.set(cx, 0, cz);
      k.target.updateMatrixWorld();
      const sc = k.shadow.camera;
      sc.left = -reach; sc.right = reach; sc.top = reach; sc.bottom = -reach;
      sc.updateProjectionMatrix();
      // The shadow map is only re-rendered on demand (autoUpdate is off to save the frame), so a rebuilt room
      // kept the map from the scene before it. On the phone that showed as a dark floor that no light reached,
      // while the still - which forces its own update - came out light. Ask for one here, after the camera fits.
      // Shadow acne: a 1024 map over a whole room, sampled by a floor that lies almost along the light, shadows
      // itself. On the phone the floor came out near black while the still (2048, its own update) came out light -
      // that difference is acne, not exposure. A normal bias lifts the sample off the surface.
      k.shadow.normalBias = 0.08;
      const r = renderer.current;
      if (r) r.shadowMap.needsUpdate = true;
    }
    // Put the window light on the largest opening, facing into the room.
    {
      const w = windowLight.current;
      const opening = data.boxes.filter((b) => b.kind === 'opening')
        .sort((a, b) => (b.max.x - b.min.x) * (b.max.y - b.min.y) - (a.max.x - a.min.x) * (a.max.y - a.min.y))[0];
      if (w && opening) {
        const cx = mm((opening.min.x + opening.max.x) / 2);
        const cz = planZ((opening.min.y + opening.max.y) / 2);
        const width = Math.max(mm(opening.max.x - opening.min.x), mm(opening.max.y - opening.min.y), 0.6);
        const height = Math.max(mm(opening.max.z - opening.min.z), 0.6);
        w.width = width; w.height = height;
        w.position.set(cx, mm((opening.min.z + opening.max.z) / 2), cz);
        const roomC = new THREE.Vector3(mm((data.bounds.minX + data.bounds.maxX) / 2), w.position.y, planZ((data.bounds.minY + data.bounds.maxY) / 2));
        // The light stands 350 mm inside the room, not in the opening. Sitting in the opening it blasted the two
        // cabinet end panels that flank the window into pure white — a bright stripe down the wall on either side
        // of the frame, the loudest thing in the wall view. Behind the light's own plane, those faces take nothing
        // from it, and the window still lights the room.
        const inward = new THREE.Vector3(roomC.x - w.position.x, 0, roomC.z - w.position.z);
        if (inward.lengthSq() > 1e-6) w.position.addScaledVector(inward.normalize(), 0.35);
        w.lookAt(roomC);
        // A window is a lamp, not a flash: at 3.2 the wall beside it went to pure white and lost every joint.
        // Measured on the phone's own frame, the share of pixels above 245 has to stay under 5%.
        w.intensity = 1.25 * Math.min(1.6, Math.max(1, (1.4 / Math.max(width, height)) ** 0.5));
        w.visible = true;
      } else if (w) {
        w.visible = false;
      }
    }
    // Walls the camera is behind are cut away in the corner preset: see isNearWall.
    /**
     * The cut is decided the same way in every mode, and that is a correctness fix and not a taste: with the mode in
     * the argument, a wall (or a wall-bound polygon) was BUILT in one mode and left out in the other, so a switch
     * created and destroyed parts — 3 walls went and 21 parts came back, measured — and a wall built for the other
     * cut was then never hidden by the per-frame rule, so it stood in front of the run. The frame decides what is
     * hidden (`wallCull` in `draw`), and the frame is not a mode.
     */
    const cutaway = makeCutaway(data, preset, camera.current?.position, false);
    /** Units standing on a wall the camera is behind: nothing of them is drawn. */
    // Nothing is skipped at build time any more: a unit the camera is behind is BUILT and hidden, so it is still there
    // the moment the camera comes back. Skipping it here is what lost eleven of twenty-nine units for good.
    const cutUnits = new Set<string>();
    // A doorway is an opening to the next room, not a window. Every opening used to get glass, a dark frame and
    // a sky card, so the door stood in the room as a pale blue slab lying across the floor and, from outside, as a
    // sheet of sky where the wall had been cut away. A doorway draws as a hole: nothing in it.
    const isDoorway = (b: { min: { z: number }; max: { z: number } }): boolean => b.min.z <= 5 && b.max.z >= 1900;
    const roomMid = {
      x: (data.bounds.minX + data.bounds.maxX) / 2,
      y: (data.bounds.minY + data.bounds.maxY) / 2,
    };
    // Sky behind every window: an opening that shows the clear colour reads as a grey panel, and that single
    // detail kills the illusion faster than any material. One flat sky card per opening, just outside the wall.
    {
      const openings = data.boxes.filter((b) => b.kind === 'opening');
      const live = new Set(openings.map((o) => o.id));
      for (const [id, m] of sky.current) {
        if (!live.has(id)) { s.remove(m); m.geometry.dispose(); disposeMaterial(m.material as THREE.Material | THREE.Material[]); sky.current.delete(id); }
      }
      for (const o of openings) {
        if (isDoorway(o)) { const dead = sky.current.get(o.id); if (dead) { s.remove(dead); dead.geometry.dispose(); disposeMaterial(dead.material as THREE.Material | THREE.Material[]); sky.current.delete(o.id); } continue; }
        const w = mm(o.max.x - o.min.x), d = mm(o.max.y - o.min.y), h = mm(o.max.z - o.min.z);
        const thinX = w < d;
        const px = mm((o.min.x + o.max.x) / 2), pz = planZ((o.min.y + o.max.y) / 2), py = mm((o.min.z + o.max.z) / 2);
        const m = sky.current.get(o.id);
        const geo = new THREE.PlaneGeometry(1, 1);
        // Double-sided: the card is turned to face the room by a rotation about Y, and on a wall whose outward
        // direction is the other way that rotation left its front pointing at the brickwork — an invisible sky, and
        // a window with a flat pale panel in it instead.
        // Single-sided and turned to face the room. Double-sided, the card was also visible from BEHIND the wall -
        // the camera behind a cut-away wall saw a sheet of sky where the wall had been - and hiding it there left the
        // window as a blown-white rectangle with no view in it, which is what he saw. Facing the room, the same card
        // shows the sky from inside and is culled from outside, with no visibility switch to get wrong.
        // A window is the brightest thing in the room, not a surface at the wall's own value: measured through the glass
        // it was 145.9 where the splashback beside it was 130, a 16-level difference where a photograph shows 70-120.
        // toneMapped off so the exposure cannot pull the sky back down to the wall, and a multiplier because the
        // gradient is authored as paint, not as light.
        // ?skytest=1 paints the card magenta and makes it double-sided: if the window turns magenta the card draws and
        // the fault is in the texture; if it stays cream the card is not drawn at all - culled, misplaced or clipped.
        // One render decides which of the two it is.
        const skyTest = (() => { try { return new URLSearchParams(window.location.search).get('skytest') === '1'; } catch { return false; } })();
        const mesh = m ?? new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
          map: skyTest ? null : skyTex.current, toneMapped: false,
          color: skyTest ? new THREE.Color(0xff00ff) : new THREE.Color(3.4, 3.3, 3.1),
          side: skyTest ? THREE.DoubleSide : THREE.FrontSide,
        }));
        // The map is taken from a ref that the setup fills later, so a card built before that line was born with
        // `map: null` and drew a white material for the rest of the session - cream at 187, which is exactly what the
        // window measured. The texture is painted; the card simply never received it.
        {
          const bm = mesh.material as THREE.MeshBasicMaterial;
          if (!skyTest && !bm.map && skyTex.current) { bm.map = skyTex.current; bm.needsUpdate = true; }
          // Set here as well as at construction: a card that already exists keeps the material it was born with, so
          // the multiplier lived only in the branch that builds it and an existing card never saw it.
          if (!skyTest) bm.color.setRGB(2.45, 2.45, 2.45);
        }
        if (!m) { s.add(mesh); sky.current.set(o.id, mesh); } else geo.dispose();
        // …and never on the drawing: the sheet is grey on white, and a photographic sky behind the glass would be the
        // only colour on the page.
        mesh.visible = !technical;
        {
          const cx0 = (o.min.x + o.max.x) / 2, cy0 = (o.min.y + o.max.y) / 2;
          const vx = cx0 - roomMid.x, vy = cy0 - roomMid.y;
          const len = Math.hypot(vx, vy) || 1;
          skyOut.current.set(o.id, { x: vx / len, y: vy / len });
        }
        // The card is the opening's own size, not 600 mm bigger: the extra was hidden behind the wall, so the pane
        // showed the middle of the gradient and never the blue at the top of it.
        mesh.scale.set(Math.max(w, d) + 0.02, h + 0.02, 1);
        // The pane belongs in the middle of the wall's thickness, not 450 mm outside it: proud of the wall it
        // floated in front of the room as a pale rectangle (his "window proud of the wall" and, from the corner
        // view, a slab lying outside the building).
        // …and OUTSIDE the wall, not in the middle of it: the wall is a solid slab around the opening, so a card
        // sitting at the wall's centre line is buried inside the slab and the window shows the wall's own inner
        // face — a flat pale rectangle with no sky in it, which is what he kept seeing.
        const out = skyOut.current.get(o.id) ?? { x: 0, y: 0 };
        const bx = px + mm(out.x * 420), bz = pz + planZ(out.y * 420);
        mesh.position.set(bx, py, bz);
        // Face the room, whatever the wall's own direction: a plane's front is its +Z, so looking at the room centre
        // is what puts the sky in the window on all four walls and not on two of them.
        mesh.lookAt(new THREE.Vector3(mm(roomMid.x), py, planZ(roomMid.y)));
      }
    }
    // The light that makes an interior read was built at the origin of the scene — the middle of the floor — and
    // pointed at the room's own centre, so nothing in the frame was lit from the window it was named for. It now
    // stands in the biggest opening, just inside the room, facing in: the wall beside a cabinet goes bright and the
    // cabinet's own face falls away, which is what a photograph of a kitchen looks like.
    if (windowLight.current) {
      const win = data.boxes
        .filter((b) => b.kind === 'opening' && !isDoorway(b) && !cutaway((b.min.x + b.max.x) / 2, (b.min.y + b.max.y) / 2))
        .sort((a, b) => (b.max.x - b.min.x) * (b.max.z - b.min.z) - (a.max.x - a.min.x) * (a.max.z - a.min.z))[0];
      if (win) {
        const cx = (win.min.x + win.max.x) / 2, cy = (win.min.y + win.max.y) / 2;
        const cz = (win.min.z + win.max.z) / 2;
        const vx = roomMid.x - cx, vy = roomMid.y - cy;
        const len = Math.hypot(vx, vy) || 1;
        const light = windowLight.current;
        light.position.set(mm(cx) + mm(vx / len) * 0.12, mm(cz), planZ(cy) + planZ(vy / len) * 0.12);
        light.width = Math.max(0.8, mm(Math.max(win.max.x - win.min.x, win.max.y - win.min.y)));
        light.height = Math.max(0.6, mm(win.max.z - win.min.z));
        light.lookAt(mm(roomMid.x), mm(cz) * 0.9, planZ(roomMid.y));
        light.visible = true;
      } else {
        const light = windowLight.current;
        light.position.set(0, 2.2, 0);
        light.lookAt(0, 0, 0);
      }
    }
    if ((project.settings?.quality ?? 'normal') === 'high') {
      // High quality only. Measured at p50 7.6 ms -> 26.9 ms on a CPU rasteriser, which is not a phone's number but is
      // a second full scene pass either way: the device decides, so `normal` is the default and this is the switch.
      const old = s.getObjectByName('floor-reflector');
      if (old) s.remove(old);
      const xs = project.room.map((q) => q.x), ys = project.room.map((q) => q.y);
      const rw = mm(Math.max(...xs) - Math.min(...xs)), rd = mm(Math.max(...ys) - Math.min(...ys));
      const cxr = mm((Math.max(...xs) + Math.min(...xs)) / 2), czr = planZ((Math.max(...ys) + Math.min(...ys)) / 2);
      const refl = new Reflector(new THREE.PlaneGeometry(rw, rd), { textureWidth: 256, textureHeight: 256, color: 0x8a8a8a });
      refl.rotation.x = -Math.PI / 2;
      refl.position.set(cxr, 0.002, czr);
      refl.name = 'floor-reflector';
      s.add(refl);
    }
    {
      // Main's AO: one 64x64 gradient copied into every junction. The first attempt measured a patch that was floor,
      // not a junction, and read "no effect" on strips that were there all along. The diagnostic proved the quads
      // reach the scene; this is the same placement with the gradient on it.
      const old = s.getObjectByName('ao-skirt') as THREE.Group | undefined;
      if (old) s.remove(old);
      const grp = new THREE.Group();
      grp.name = 'ao-skirt';
      const cvs = document.createElement('canvas');
      cvs.width = 8; cvs.height = 64;
      const c2 = cvs.getContext('2d')!;
      const gr = c2.createLinearGradient(0, 0, 0, 64);
      gr.addColorStop(0, 'rgba(0,0,0,0.55)');
      gr.addColorStop(0.45, 'rgba(0,0,0,0.16)');
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      c2.fillStyle = gr;
      c2.fillRect(0, 0, 8, 64);
      const gtex = new THREE.CanvasTexture(cvs);
      gtex.colorSpace = THREE.SRGBColorSpace;
      const gmat = new THREE.MeshBasicMaterial({
        map: gtex, transparent: true, depthWrite: false, color: 0x000000,
        polygonOffset: true, polygonOffsetFactor: -2, side: THREE.DoubleSide,
      });
      const pts = project.room ?? [];
      let cx = 0, cy = 0;
      for (const q of pts) { cx += q.x; cy += q.y; }
      if (pts.length) { cx /= pts.length; cy /= pts.length; }
      // v0,v1 are the dark edge; v3,v2 the faded one.
      const strip = (v0: number[], v1: number[], v2: number[], v3: number[]): void => {
        const g2 = new THREE.BufferGeometry();
        g2.setAttribute('position', new THREE.BufferAttribute(new Float32Array([
          ...v0, ...v1, ...v2, ...v0, ...v2, ...v3,
        ]), 3));
        g2.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 1, 1, 1, 1, 0, 0, 1, 1, 0, 0, 0]), 2));
        g2.computeVertexNormals();
        grp.add(new THREE.Mesh(g2, gmat));
      };
      const frames = wallFrames(pts);
      // Inward normal per wall: the room's own centroid decides which side is inside.
      const inward = frames.map((f) => {
        const mid = { x: (f.a.x + f.b.x) / 2, y: (f.a.y + f.b.y) / 2 };
        const sgn = (cx - mid.x) * f.n.x + (cy - mid.y) * f.n.y >= 0 ? 1 : -1;
        return { x: f.n.x * sgn, y: f.n.y * sgn };
      });
      // 1) wall/floor, all round the room, 120 mm
      for (let i = 0; i < frames.length; i += 1) {
        const f = frames[i]!, n2 = inward[i]!;
        const ax = mm(f.a.x), az = planZ(f.a.y), bx = mm(f.b.x), bz = planZ(f.b.y);
        const nx = n2.x, nz = -n2.y;
        const d = 0.12;
        strip([ax, 0.0025, az], [bx, 0.0025, bz], [bx + nx * d, 0.0025, bz + nz * d], [ax + nx * d, 0.0025, az + nz * d]);
      }
      // 2) plinth -> floor, in front of every base run: 100 mm on the floor, dark at the plinth
      // 3) worktop -> leaves, 25 mm down the front
      // 4) under the wall units -> splash, 60 mm, and the vertical corners, 80 mm
      // One strip per run, not one per unit: a strip per unit left a 4 mm light gap at every joint, which reads as a
      // row of separate shadows instead of one floor meeting one run.
      const runs: Array<{ wall: number; wallLayer: boolean; a0: number; a1: number; depth: number; top: number; elev: number }> = [];
      for (const u of project.units) {
        if (u.shape !== 'straight' || u.panel) continue;
        const wallLayer = u.elevation >= 1000;
        // One run per wall and layer, not one per contiguous group: the run is one line on the floor whatever the
        // unit widths are, and a per-unit strip left a light wedge at every joint.
        const r = runs.find((q) => q.wall === u.wall && q.wallLayer === wallLayer);
        if (r) {
          r.a0 = Math.min(r.a0, u.along);
          r.a1 = Math.max(r.a1, u.along + u.width);
          r.depth = Math.max(r.depth, u.depth);
          r.top = Math.max(r.top, u.elevation + u.height);
          r.elev = Math.min(r.elev, u.elevation);
        } else {
          runs.push({ wall: u.wall, wallLayer, a0: u.along, a1: u.along + u.width, depth: u.depth, top: u.elevation + u.height, elev: u.elevation });
        }
      }
      for (const run of runs) {
        const u = { wall: run.wall, along: run.a0, width: run.a1 - run.a0, depth: run.depth, elevation: run.elev, height: run.top - run.elev };
        const f = frames[u.wall];
        const n2 = inward[u.wall];
        if (!f || !n2) continue;
        const at = (along: number, d: number) => ({
          x: mm(f.a.x + f.u.x * along + n2.x * d),
          z: planZ(f.a.y + f.u.y * along + n2.y * d),
        });
        const wallLayer = run.wallLayer;
        const a0 = u.along + 2, a1 = u.along + u.width - 2;
        if (a1 - a0 < 60) continue;
        if (!wallLayer) {
          const p0 = at(a0, u.depth - 50), p1 = at(a1, u.depth - 50);
          const p2 = at(a1, u.depth + 50), p3 = at(a0, u.depth + 50);
          strip([p0.x, 0.0035, p0.z], [p1.x, 0.0035, p1.z], [p2.x, 0.0035, p2.z], [p3.x, 0.0035, p3.z]);
          const top = mm(u.elevation + u.height);
          const q0 = at(a0, u.depth + 0.002), q1 = at(a1, u.depth + 0.002);
          strip([q0.x, top, q0.z], [q1.x, top, q1.z], [q1.x, top - 0.04, q1.z], [q0.x, top - 0.04, q0.z]);
        } else {
          const bot = mm(u.elevation);
          const q0 = at(a0, 0.002), q1 = at(a1, 0.002);
          strip([q0.x, bot, q0.z], [q1.x, bot, q1.z], [q1.x, bot - 0.06, q1.z], [q0.x, bot - 0.06, q0.z]);
        }
      }
      // vertical corners, 80 mm up both walls
      const ceil = mm(project.ceilingHeight ?? 2400);
      for (let i = 0; i < frames.length; i += 1) {
        const f = frames[i]!, n2 = inward[i]!;
        const c = { x: mm(f.a.x), z: planZ(f.a.y) };
        const ex = mm(f.a.x + f.u.x * 80), ez = planZ(f.a.y + f.u.y * 80);
        strip([c.x + n2.x * 0.002, 0, c.z - n2.y * 0.002], [ex + n2.x * 0.002, 0, ez - n2.y * 0.002],
          [ex + n2.x * 0.002, ceil, ez - n2.y * 0.002], [c.x + n2.x * 0.002, ceil, c.z - n2.y * 0.002]);
      }
      s.add(grp);
    }
    // Contact shading: the floor darkens where it meets a wall or a run. A photograph has this everywhere and a
    // render without it reads as a diagram — it is the cheapest thing in the frame that says «this is a room».
    // One plane with a soft edge, not a shadow per unit: a light per run is the frame rate on his phone.
    {
      const key = 'contact-ao';
      let m = meshes.current.get(key);
      if (!m) {
        const size = 256;
        const cv = document.createElement('canvas');
        cv.width = size; cv.height = size;
        const ctx = cv.getContext('2d')!;
        const g = ctx.createRadialGradient(size / 2, size / 2, size * 0.18, size / 2, size / 2, size * 0.52);
        g.addColorStop(0, 'rgba(0,0,0,0)');
        g.addColorStop(0.55, 'rgba(0,0,0,0.02)');
        g.addColorStop(0.85, 'rgba(0,0,0,0.14)');
        g.addColorStop(1, 'rgba(0,0,0,0.4)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, size, size);
        const tex = new THREE.CanvasTexture(cv);
        tex.colorSpace = THREE.SRGBColorSpace;
        m = new THREE.Mesh(
          new THREE.PlaneGeometry(1, 1),
          new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 1 }),
        );
        m.name = key;
        m.renderOrder = 2;
        m.rotation.x = -Math.PI / 2;
        s.add(m);
        meshes.current.set(key, m);
      }
      const b = data.bounds;
      // The plane is the room itself: the dark edge of the gradient has to land on the walls, where the floor meets
      // them, not 300 mm outside the building where nothing can be seen.
      const w = mm(b.maxX - b.minX), d = mm(b.maxY - b.minY);
      m.scale.set(w, d, 1);
      m.position.set(mm((b.minX + b.maxX) / 2), 0.004, planZ((b.minY + b.maxY) / 2));
      m.visible = true;
    }
    const wanted = new Map<string, SceneBox>();
    // A window that is only a pale rectangle reads as a model, not as a window. Every opening gets a frame
    // round it and a sill under it, sized off the opening itself: 60 mm bars, 20 mm proud of the wall each
    // The window frame is built in `scene.ts` as polygons on the opening, with the frame's own colour from the
    // model. This block built a SECOND frame as boxes on the same opening with a different size (60 mm against
    // 55) and a colour of its own — and it skipped itself whenever the camera stood behind that wall, so the
    // frame changed between two views of the same window. One opening, one frame, one builder.
    // One centre per unit, taken from every box the unit is built from: the cutaway needs a single place to test.
    {
      const acc = new Map<string, { x: number; y: number; n: number }>();
      for (const b of data.boxes) {
        if (!b.unitId) continue;
        const a = acc.get(b.unitId) ?? { x: 0, y: 0, n: 0 };
        a.x += (b.min.x + b.max.x) / 2; a.y += (b.min.y + b.max.y) / 2; a.n += 1;
        acc.set(b.unitId, a);
      }
      const roomC = new THREE.Vector3(mm(roomMid.x), 0, planZ(roomMid.y));
      unitCull.current.clear();
      for (const [id, a] of acc) {
        if (!a.n) continue;
        const centre = new THREE.Vector3(mm(a.x / a.n), 0, planZ(a.y / a.n));
        const outward = centre.clone().sub(roomC).setY(0);
        if (outward.lengthSq() < 1e-6) continue;
        unitCull.current.set(id, { centre, outward: outward.normalize() });
      }
    }
    // A unit on a wall that is cut away is not drawn at all — not its body, not its leaf, not its drawers. Culling
    // the body alone left the leaf standing in the air over the cut edge, which is the box he saw floating on the
    // sheet's page. One decision per unit, taken before anything of it is built.
    {
      const acc = new Map<string, { x: number; y: number; n: number }>();
      for (const b of data.boxes) {
        if (!b.unitId) continue;
        const a = acc.get(b.unitId) ?? { x: 0, y: 0, n: 0 };
        a.x += (b.min.x + b.max.x) / 2; a.y += (b.min.y + b.max.y) / 2; a.n += 1;
        acc.set(b.unitId, a);
      }
      for (const [id, a] of acc) {
        if (!a.n) continue;
        if (cutaway(a.x / a.n, a.y / a.n)) cutUnits.add(id);
      }
    }
    for (const b of data.boxes) {
      // The from-above preset is the one he will use to read a whole layout, and a roof slab over an open box
      // read as broken geometry. Looking down, the ceiling comes off whatever the toggle says.
      if (!drawsBox(b, { preset, showCeiling, showWalls })) continue;
      // A wall is BUILT in every mode and hidden by the frame: `draw` already asks, wall by wall, whether the camera
      // stands outside it, and that test is the one that matches the picture. Leaving the wall out here made the
      // geometry a function of where the camera happened to be at build time — and the build runs before the preset
      // places the camera, so the first build cut a different wall from every later one. Measured: a mode switch
      // removed 3 walls and created 21 parts, and a wall built for the other cut was never hidden again, so it stood
      // in front of the run.
      // (a unit is never skipped here — see the note where `cutUnits` is declared)
      wanted.set(b.id, b);
    }
    // Contact shading, baked into the geometry: a band of floor just outside each base unit's footprint,
    // black with an alpha ramp from the unit outwards. Every surface used to meet every other at one flat
    // value, which is what made the view read as a sketch. A screen-space AO pass would be the other route,
    // but SSAOPass and GTAOPass both render a blank canvas on the software GL this is checked on, and a
    // shading pass that cannot be seen in a frame is not a fix.
    // A ceiling was one flat white value: a lid with no light in it, and it flattened the whole picture. A soft
    // vignette drawn on the ceiling itself, darkest where it meets the walls, is the shadow a room's own ceiling
    // always carries, and it is a card, not a light, so it cannot change the lighting he already approved.
    {
      const rb = project.room.length
        ? {
          minX: Math.min(...project.room.map((q) => q.x)), maxX: Math.max(...project.room.map((q) => q.x)),
          minY: Math.min(...project.room.map((q) => q.y)), maxY: Math.max(...project.room.map((q) => q.y)),
        }
        : null;
      if (showCeiling && rb && ceilWanted()) {
        if (!ceilGrad.current) {
          const cv = document.createElement('canvas');
          cv.width = 64; cv.height = 64;
          const g2 = cv.getContext('2d');
          if (g2) {
            const grd = g2.createRadialGradient(32, 32, 4, 32, 32, 46);
            grd.addColorStop(0, 'rgba(0,0,0,0)');
            grd.addColorStop(0.45, 'rgba(0,0,0,0.22)');
            grd.addColorStop(0.8, 'rgba(0,0,0,0.56)');
            grd.addColorStop(1, 'rgba(0,0,0,0.72)');
            g2.fillStyle = grd;
            g2.fillRect(0, 0, 64, 64);
          }
          const tex = new THREE.CanvasTexture(cv);
          tex.colorSpace = THREE.SRGBColorSpace;
          const cmesh = new THREE.Mesh(
            new THREE.PlaneGeometry(1, 1),
            new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.9, side: THREE.DoubleSide }),
          );
          cmesh.renderOrder = 2;
          s.add(cmesh);
          ceilGrad.current = cmesh;
        }
        const cm = ceilGrad.current;
        cm.scale.set(mm(rb.maxX - rb.minX), mm(rb.maxY - rb.minY), 1);
        cm.rotation.x = Math.PI / 2;
        cm.position.set(
          mm((rb.minX + rb.maxX) / 2),
          mm(project.ceilingHeight) - 0.004,
          planZ((rb.minY + rb.maxY) / 2),
        );
        cm.visible = true;
      } else if (ceilGrad.current) {
        ceilGrad.current.visible = false;
      }
    }
    {
      // The sky behind every opening, built here because this pass already walks the boxes and knows the room's
      // centre: the card goes on the far side of the wall from that centre, which is the outside.
      for (const b of wanted.values()) {
        if (b.kind !== 'opening') continue;
        const key = `sky-${b.id ?? `${b.min.x}-${b.min.y}`}`;
        let card = meshes.current.get(key);
        const cx = mm((b.min.x + b.max.x) / 2), cz = planZ((b.min.y + b.max.y) / 2);
        const cy = mm((b.min.z + b.max.z) / 2);
        const wMm = Math.max(b.max.x - b.min.x, b.max.y - b.min.y);
        const hMm = Math.max(b.max.z - b.min.z, 40);
        const thinX = (b.max.x - b.min.x) <= (b.max.y - b.min.y);
        const ox = thinX ? Math.sign(cx - mm(roomMid.x)) || 1 : 0;
        const oz = thinX ? 0 : Math.sign(cz - planZ(roomMid.y)) || 1;
        if (!card) {
          card = new THREE.Mesh(
            new THREE.PlaneGeometry(1, 1),
            new THREE.MeshBasicMaterial({ map: skyCard(), toneMapped: false, side: THREE.DoubleSide, depthWrite: true }),
          );
          card.name = key;
          card.renderOrder = -1;
          s.add(card);
          meshes.current.set(key, card);
        }
        card.scale.set(mm(wMm) * 2.2, mm(hMm) * 2.2, 1);
        card.position.set(cx + ox * 0.42, cy, cz + oz * 0.42);
        card.rotation.set(0, thinX ? (ox > 0 ? -Math.PI / 2 : Math.PI / 2) : (oz > 0 ? Math.PI : 0), 0);
        card.visible = true;
      }
      const on = contactWanted();
      if (!on) {
        if (contact.current) { s.remove(contact.current); contact.current.geometry.dispose(); contact.current = null; }
      } else {
        const pos: number[] = [];
        const uv: number[] = [];
        const band = 0.22;
        const wallBand = 0.12;
        const y = 0.002;
        const push = (ax: number, az: number, bx: number, bz: number, ox: number, oz: number, d: number = band, yy: number = y): void => {
          const p1 = [ax, yy, az], p2 = [bx, yy, bz];
          const p3 = [bx + ox * d, yy, bz + oz * d], p4 = [ax + ox * d, yy, az + oz * d];
          pos.push(...p1, ...p2, ...p3, ...p1, ...p3, ...p4);
          uv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
        };
        const walls = [...wanted.values()].filter((w) => w.kind === 'wall');
        // The top of the tallest wall is the ceiling line: a piece that stops short of it (the strip above a window)
        // is not a piece that meets the ceiling.
        const maxWallTop = walls.reduce((m, w) => Math.max(m, w.max.z), 0);
        const againstWall = (x: number, y: number): boolean =>
          walls.some((w) => x >= w.min.x - 2 && x <= w.max.x + 2 && y >= w.min.y - 2 && y <= w.max.y + 2);
        for (const b of wanted.values()) {
          if (b.kind !== 'unit') continue;
          const x0 = mm(b.min.x), x1 = mm(b.max.x), z0 = mm(b.min.y), z1 = mm(b.max.y);
          if (b.layer !== 'wall') {
            push(x0, z0, x1, z0, 0, -1);
            push(x0, z1, x1, z1, 0, 1);
            push(x0, z0, x0, z1, -1, 0);
            push(x1, z0, x1, z1, 1, 0);
          }
          // Wall contact: the sides of the footprint that a wall stands against, in plan mm.
          const sides: Array<{ mx: number; my: number; ox: number; oz: number }> = [
            { mx: (b.min.x + b.max.x) / 2, my: b.min.y, ox: 0, oz: -1 },
            { mx: (b.min.x + b.max.x) / 2, my: b.max.y, ox: 0, oz: 1 },
            { mx: b.min.x, my: (b.min.y + b.max.y) / 2, ox: -1, oz: 0 },
            { mx: b.max.x, my: (b.min.y + b.max.y) / 2, ox: 1, oz: 0 },
          ];
          const y0 = mm(b.min.z), y1 = mm(b.max.z);
          for (const sd of sides) {
            if (!againstWall(sd.mx + sd.ox * 45, sd.my + sd.oz * 45)) continue;
            // the wall face sits on the unit's own side plane, 2 mm into the room
            const off = 0.002;
            if (sd.oz !== 0) {
              const zf = mm(sd.my) - sd.oz * off;
              const a = mm(b.min.x), c = mm(b.max.x);
              // left and right of the unit, full height
              const strip = (xa: number, xb: number, xc: number, xd: number): void => {
                pos.push(xa, y0, zf, xb, y0, zf, xc, y1, zf, xa, y0, zf, xc, y1, zf, xd, y1, zf);
                uv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
              };
              // Outer edge then inner edge: two coincident corners made the first triangle zero-area and the UV
              // gradient flat, so the corner band had no gradient in it at all.
              strip(a - wallBand, a, a, a - wallBand);
              strip(c, c + wallBand, c + wallBand, c);
              // above the unit
              const topZ = y1;
              pos.push(a, topZ, zf, c, topZ, zf, c, topZ + wallBand, zf, a, topZ, zf, c, topZ + wallBand, zf, a, topZ + wallBand, zf);
              uv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
            } else {
              const xf = mm(sd.mx) - sd.ox * off;
              const a = mm(b.min.y), c = mm(b.max.y);
              const strip = (za: number, zb: number, zc: number, zd: number): void => {
                pos.push(xf, y0, za, xf, y0, zb, xf, y1, zc, xf, y0, za, xf, y1, zc, xf, y1, zd);
                uv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
              };
              // Outer edge then inner edge: two coincident corners made the first triangle zero-area and the UV
              // gradient flat, so the corner band had no gradient in it at all.
              strip(a - wallBand, a, a, a - wallBand);
              strip(c, c + wallBand, c + wallBand, c);
              pos.push(xf, y1, a, xf, y1, c, xf, y1 + wallBand, c, xf, y1, a, xf, y1 + wallBand, c, xf, y1 + wallBand, a);
              uv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
            }
          }
        }
        // Wall corners and the ceiling line. A wall met its neighbour, and the ceiling, at one flat value: the room
        // read as a set of planes with nothing in the corners, which is the last thing a photograph of a room has.
        // The same fade as the floor's contact band, drawn on the wall's own inner face.
        for (const w of walls) {
          const dx = w.max.x - w.min.x, dy = w.max.y - w.min.y;
          if (dx < 1 || dy < 1) continue;
          const band = 0.14;
          const top = mm(w.max.z);
          const alongY = dy > dx;
          // The face of the wall that looks into the room, and 3 mm in front of it so the band is never inside the wall.
          if (alongY) {
            const xf = (Math.abs(w.min.x - roomMid.x) <= Math.abs(w.max.x - roomMid.x) ? mm(w.min.x) : mm(w.max.x))
              + Math.sign(mm(roomMid.x) - (Math.abs(w.min.x - roomMid.x) <= Math.abs(w.max.x - roomMid.x) ? mm(w.min.x) : mm(w.max.x))) * 0.003;
            const z0 = mm(w.min.y), z1 = mm(w.max.y);
            const quad = (za: number, zb: number, vA: number, vB: number, ya: number, yb: number): void => {
              pos.push(xf, ya, za, xf, yb, za, xf, yb, zb, xf, ya, za, xf, yb, zb, xf, ya, zb);
              uv.push(0, vA, 1, vA, 1, vB, 0, vA, 1, vB, 0, vB);
            };
            // Only a piece that really ends at a room corner gets the corner band; a piece that ends at a window
            // jamb would otherwise draw a dark stripe down the side of the opening. The ceiling band is only for a
            // piece that reaches the ceiling, for the same reason: above a window there is no ceiling to meet.
            const atMinY = Math.abs(w.min.y - data.bounds.minY) < 20, atMaxY = Math.abs(w.max.y - data.bounds.maxY) < 20;
            if (atMinY) quad(z0, z0 + band, 1, 0, 0, top);
            if (atMaxY) quad(z1 - band, z1, 0, 1, 0, top);
            if (w.max.z >= maxWallTop - 5) {
              pos.push(xf, top, z0, xf, top, z1, xf, top - band, z1, xf, top, z0, xf, top - band, z1, xf, top - band, z0);
              uv.push(0, 1, 1, 1, 1, 0, 0, 1, 1, 0, 0, 0);
            }
          } else {
            const x0 = mm(w.min.x), x1 = mm(w.max.x);
            const yf = (Math.abs(w.min.y - roomMid.y) <= Math.abs(w.max.y - roomMid.y) ? mm(w.min.y) : mm(w.max.y))
              + Math.sign(planZ(roomMid.y) - (Math.abs(w.min.y - roomMid.y) <= Math.abs(w.max.y - roomMid.y) ? mm(w.min.y) : mm(w.max.y))) * 0.003;
            const quad = (xa: number, xb: number, vA: number, vB: number, ya: number, yb: number): void => {
              pos.push(xa, ya, yf, xb, ya, yf, xb, yb, yf, xa, ya, yf, xb, yb, yf, xa, yb, yf);
              uv.push(0, vA, 1, vA, 1, vB, 0, vA, 1, vB, 0, vB);
            };
            const atMinX = Math.abs(w.min.x - data.bounds.minX) < 20, atMaxX = Math.abs(w.max.x - data.bounds.maxX) < 20;
            if (atMinX) quad(x0, x0 + band, 1, 0, 0, top);
            if (atMaxX) quad(x1 - band, x1, 0, 1, 0, top);
            if (w.max.z >= maxWallTop - 5) {
              pos.push(x0, top, yf, x1, top, yf, x1, top - band, yf, x0, top, yf, x1, top - band, yf, x0, top - band, yf);
              uv.push(0, 1, 1, 1, 1, 0, 0, 1, 1, 0, 0, 0);
            }
          }
        }
        // The plinth stands 50 mm inside the unit's own front, so the band round the footprint never reached the line
        // where the plinth meets the floor: a base run met the floor at one flat value and read as floating. A short
        // band at the plinth's own outline, on the floor, fading out from its face.
        for (const poly of data.polygons) {
          if ((poly.cue ?? '') !== 'plinth') continue;
          const xs = poly.points.map((q) => q.x), ys = poly.points.map((q) => q.y);
          const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
          const ox = cx - roomMid.x, oy = cy - roomMid.y;
          const len = Math.hypot(ox, oy) || 1;
          const nx = ox / len, ny = oy / len;
          const halfX = (Math.max(...xs) - Math.min(...xs)) / 2, halfY = (Math.max(...ys) - Math.min(...ys)) / 2;
          // And the band runs up the plinth's own face. The face is a light panel turned to the room, so it took the
          // key light and came back at 226 against a 137 shadow beside it: a bright strip inside the shadow reads as
          // a gap under the unit, not as a shadowed plinth. A shadow at a floor junction climbs the vertical surface.
          const hgt = 0.07;
          const pushFace = (ax: number, az: number, bx: number, bz: number, ox2: number, oz2: number): void => {
            const lx = ax + ox2 * 0.001, lz = az + oz2 * 0.001, mx2 = bx + ox2 * 0.001, mz2 = bz + oz2 * 0.001;
            pos.push(lx, 0, lz, mx2, 0, mz2, mx2, hgt, mz2, lx, 0, lz, mx2, hgt, mz2, lx, hgt, lz);
            uv.push(0, 1, 1, 1, 1, 0, 0, 1, 1, 0, 0, 0);
          };
          if (Math.abs(nx) >= Math.abs(ny)) {
            const fx = mm(cx + Math.sign(nx) * halfX);
            push(fx, mm(Math.min(...ys)), fx, mm(Math.max(...ys)), Math.sign(nx), 0, 0.06);
            pushFace(fx, mm(Math.min(...ys)), fx, mm(Math.max(...ys)), Math.sign(nx), 0);
          } else {
            const fz = mm(cy + Math.sign(ny) * halfY);
            push(mm(Math.min(...xs)), fz, mm(Math.max(...xs)), fz, 0, Math.sign(ny), 0.06);
            pushFace(mm(Math.min(...xs)), fz, mm(Math.max(...xs)), fz, 0, Math.sign(ny));
          }
        }
        // A sink drops into the worktop and the joint round it is a shadow: the basin meets the stone at one flat
        // value and the hole reads as a cut-out pasted on. A 40 mm band on the worktop round the rim's own outline.
        for (const poly of data.polygons) {
          if (!(poly.cue ?? '').startsWith('sink-rim')) continue;
          const xs = poly.points.map((q) => q.x), ys = poly.points.map((q) => q.y);
          const x0 = mm(Math.min(...xs)), x1 = mm(Math.max(...xs));
          const z0 = planZ(Math.min(...ys)), z1 = planZ(Math.max(...ys));
          const yy = mm(poly.z1) + 0.001;
          push(x0, z0, x1, z0, 0, -1, 0.04, yy);
          push(x0, z1, x1, z1, 0, 1, 0.04, yy);
          push(x0, z0, x0, z1, -1, 0, 0.04, yy);
          push(x1, z0, x1, z1, 1, 0, 0.04, yy);
          break;
        }
        if (!contact.current) {
          const cv = document.createElement('canvas');
          cv.width = 4; cv.height = 64;
          const g2 = cv.getContext('2d');
          if (g2) {
            const grd = g2.createLinearGradient(0, 0, 0, 64);
            grd.addColorStop(0, 'rgba(0,0,0,0)');
            // The band ended at solid black, so every junction it touched drew a hard black line: under a wall unit,
            // along the ceiling, down a corner. A shadow darkens a surface; it does not paint it black.
            grd.addColorStop(1, 'rgba(0,0,0,0.55)');
            g2.fillStyle = grd;
            g2.fillRect(0, 0, 4, 64);
          }
          const tex = new THREE.CanvasTexture(cv);
          const mat = new THREE.MeshBasicMaterial({
            map: tex, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide,
          });
          const mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat);
          mesh.renderOrder = 3;
          s.add(mesh);
          contact.current = mesh;
        }
        // The splashback line: the worktop butts into the tiles and that junction was one flat value. A 25 mm
        // band on the tile face, faint and fading upward. Deliberately thin: a band here that reads as a separate
        // grey line is worse than none, so it is kept low and checked in the steep views.
        {
          const spPos: number[] = [];
          const spUv: number[] = [];
          const worktopTop = 900 + worktopOf(project).thickness;
          for (const f of wallFrames(project.room)) {
            if (!meshes.current.get(`splash-${f.index}`)) continue;
            const a0 = frameToWorld(f, 0, 15);
            const a1 = frameToWorld(f, f.length, 15);
            const y0 = mm(worktopTop);
            const y1 = mm(worktopTop + 25);
            spPos.push(
              mm(a0.x), y0, planZ(a0.y), mm(a1.x), y0, planZ(a1.y), mm(a1.x), y1, planZ(a1.y),
              mm(a0.x), y0, planZ(a0.y), mm(a1.x), y1, planZ(a1.y), mm(a0.x), y1, planZ(a0.y),
            );
            spUv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
          }
          if (!splashLine.current) {
            const mat = new THREE.MeshBasicMaterial({
              map: (contact.current.material as THREE.MeshBasicMaterial).map,
              transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide,
            });
            const m = new THREE.Mesh(new THREE.BufferGeometry(), mat);
            m.renderOrder = 4;
            s.add(m);
            splashLine.current = m;
          }
          const g3 = new THREE.BufferGeometry();
          g3.setAttribute('position', new THREE.Float32BufferAttribute(spPos, 3));
          g3.setAttribute('uv', new THREE.Float32BufferAttribute(spUv, 2));
          splashLine.current.geometry.dispose();
          splashLine.current.geometry = g3;
          splashLine.current.visible = spPos.length > 0;
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        contact.current.geometry.dispose();
        contact.current.geometry = geo;
        // The light under a wall unit, on the wall it lights. The strips were drawn as an emissive line and lit
        // nothing: a kitchen photograph is mostly that warm wash running down the tiles. A soft additive band, 340 mm
        // tall under each wall unit, bright at the strip and gone by the bottom of it.
        {
          const gPos: number[] = [];
          const gUv: number[] = [];
          // One band per run, not one per unit: two units side by side would add their bands together and the join
          // between them came out twice as bright as the rest of the run.
          const spans = new Map<number, Array<{ a: number; b: number }>>();
          for (const u of project.units) {
            if (u.category !== 'wall' || u.shape !== 'straight' || u.panel) continue;
            const wall = (u as { wall: number }).wall;
            const list = spans.get(wall) ?? [];
            list.push({ a: u.along + 10, b: u.along + u.width - 10 });
            spans.set(wall, list);
          }
          const runs: Array<{ wall: number; a: number; b: number }> = [];
          for (const [wall, list] of spans) {
            list.sort((x, y) => x.a - y.a);
            let cur = { ...list[0]! };
            for (const it of list.slice(1)) {
              if (it.a - cur.b < 60) cur.b = Math.max(cur.b, it.b);
              else { runs.push({ wall, ...cur }); cur = { ...it }; }
            }
            runs.push({ wall, ...cur });
          }
          for (const run of runs) {
            const wf = wallFrames(project.room)[run.wall];
            if (!wf) continue;
            const a0 = frameToWorld(wf, run.a, 18);
            const a1 = frameToWorld(wf, run.b, 18);
            const zTop = mm((project.units.find((u) => (u as { wall?: number }).wall === run.wall && u.category === 'wall')?.elevation ?? 1450) - 8);
            const zBot = zTop - 0.45;
            gPos.push(
              mm(a0.x), zTop, planZ(a0.y), mm(a1.x), zTop, planZ(a1.y), mm(a1.x), zBot, planZ(a1.y),
              mm(a0.x), zTop, planZ(a0.y), mm(a1.x), zBot, planZ(a1.y), mm(a0.x), zBot, planZ(a0.y),
            );
            gUv.push(0, 1, 1, 1, 1, 0, 0, 1, 1, 0, 0, 0);
          }
          if (!glow.current) {
            const cv = document.createElement('canvas');
            cv.width = 4; cv.height = 64;
            const g4 = cv.getContext('2d');
            if (g4) {
              const gr = g4.createLinearGradient(0, 0, 0, 64);
              gr.addColorStop(0, 'rgba(255,214,150,0.95)');
              gr.addColorStop(0.30, 'rgba(255,206,140,0.40)');
              gr.addColorStop(1, 'rgba(255,200,132,0)');
              g4.fillStyle = gr;
              g4.fillRect(0, 0, 4, 64);
            }
            const tex = new THREE.CanvasTexture(cv);
            tex.colorSpace = THREE.SRGBColorSpace;
            const m = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({
              map: tex, transparent: true, opacity: 0.62, depthWrite: false,
              blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
            }));
            m.renderOrder = 5;
            s.add(m);
            glow.current = m;
          }
          const gg = new THREE.BufferGeometry();
          gg.setAttribute('position', new THREE.Float32BufferAttribute(gPos, 3));
          gg.setAttribute('uv', new THREE.Float32BufferAttribute(gUv, 2));
          glow.current.geometry.dispose();
          glow.current.geometry = gg;
          glow.current.visible = gPos.length > 0;
        }
      }
    }
    // Corner extrusions and the marble slabs live in the same map but are not boxes: without their ids here
    // they were disposed and rebuilt on every update, including a plain selection change.
    const keep = sceneKeepIds(data, project);
    // The splashback band and its trim are built here, not in `data.polygons`, so `sceneKeepIds` does not know them:
    // they were in neither `wanted` nor `keep`, so the sweep below disposed them on EVERY run of this effect - a
    // display switch included - and the next run built them again. Measured with a creation counter on `splash-0` and
    // `splash-trim-0-0`: 1 -> 5 over four switches before this line, 1 -> 1 after it. A part this effect builds is a
    // part this effect keeps. (This does NOT by itself fix the visibility drift measured on the same switches: that
    // is a separate cause and it is open.)
    // EVERY MESH GOES BACK TO ITS OWN LIT MATERIAL BEFORE THE BUILD WRITES TO IT. The build sets colours, textures
    // and PBR fields on `mesh.material`; a shared white `MeshBasicMaterial` from a paint pass would be repainted for
    // the whole scene at once, and a `MeshBasicMaterial` has no `normalMap` uniform, so three used to throw inside
    // `refreshUniformsCommon` and take the canvas with it. `unpaint` also takes the drawing's outlines off, so a part
    // that is rebuilt does not collect a second set.
    unpaint(meshes.current);
    // remove what is gone
    for (const id of meshes.current.keys()) if (id.startsWith('splash-')) keep.add(id);
    for (const [id, mesh] of meshes.current) {
      if (!wanted.has(id) && !keep.has(id)) {
        s.remove(mesh);
        mesh.geometry.dispose();
        disposeMaterial(mesh.material as THREE.Material | THREE.Material[]);
        meshes.current.delete(id);
      }
    }
    // NOTHING IS REBUILT FOR A MODE HERE. This block used to clear `meshes.current` whenever the drawing was switched
    // on or off, so every switch built the whole kitchen again — 4,363 new GL buffers measured on his own project, and
    // 7,665 draw calls to put the same geometry back. The mode is now a paint pass over the meshes that are already
    // here (`paintPresentation`), and the count below is what a switch costs: it is 0.
    // The switch is counted in the paint pass, not here: a switch no longer runs this effect at all.
    reflect.current = [];
    // add or update
    for (const [id, b] of wanted) {
      const isWallUnit = b.layer === 'wall';
      // A «فاصل» spacer and the hood duct are stored under the appliance category, so every filler in his
      // design was drawn in brushed grey metal: the olive-brown / grey-blue / brown run he saw. A filler is
      // carcass, not an appliance, so it takes the unit's own finish.
      const owner = b.unitId !== undefined ? project.units.find((u) => u.id === b.unitId) : undefined;
      // The same test the elevation uses: an appliance is recognised by its kind OR by its name, so his «تلاجة»
      // stored as a tall unit is steel in the render as well as on the sheet.
      const ownKind = owner ? applianceKindOf(owner) : null;
      const isAppliance = owner?.panel !== true && ownKind !== null && ownKind !== 'duct' && ownKind !== 'sink';
      // Each appliance reads as itself, not as the run it stands in: a fridge is steel, a hob is black glass, a
      // washer is white enamel. One steel colour for all of them made a brown tall unit look like a cabinet.
      const APPLIANCE_LOOK: Record<string, { colour: number; roughness: number; metalness: number }> = {
        // «الصندوق الأسود»: at metalness 0.85 a steel face has nothing to reflect, so it drew as a black slab with
        // one white blob on it. Steel is a light grey surface that takes a little sheen, not a mirror.
        fridge: { colour: 0xc8ced4, roughness: 0.32, metalness: 0.75 },
        hood: { colour: 0xc8ced4, roughness: 0.34, metalness: 0.72 },
        // A washer front is stainless, not white enamel: he asked for the steel face with the porthole in it.
        washer: { colour: 0xc3c8cc, roughness: 0.33, metalness: 0.74 },
        // A cooker is a steel body with a black glass hob on top. Painted all over in charcoal it was the «صندوق أسود»
        // filling the end of the run: a slab with no edge, no door line and no sheen.
        cooker: { colour: 0xb9bec4, roughness: 0.3, metalness: 0.76 },
        oven: { colour: 0xb9bec4, roughness: 0.3, metalness: 0.76 },
        microwave: { colour: 0xb9bec4, roughness: 0.32, metalness: 0.74 },
        dishwasher: { colour: 0xc8ced4, roughness: 0.32, metalness: 0.75 },
      };
      const look = ownKind ? APPLIANCE_LOOK[ownKind] : undefined;
      // The box behind the leaf is the carcass, and its two ends are the side panels: three colours he sets himself.
      const isBody = b.kind === 'unit' && !isAppliance;
      const colour = b.kind === 'unit'
        ? (isAppliance ? (look?.colour ?? APPLIANCE) : colourHex(fin.carcass.colour))
        : (COLOURS[b.kind] ?? 0xcccccc);
      const sideColour = colourHex(fin.sides.colour);
      // A box is a box: its two end faces are the sides of the run. Which axis they are on follows the run's own
      // footprint, so a run along the window and a run along the door are both drawn right.
      const endsOnX = (b.max.x - b.min.x) >= (b.max.y - b.min.y);
      let mesh = meshes.current.get(id);
      if (!mesh) {
        // A 3 mm bevel on every box: a highlight runs along a door edge instead of ending at nothing. 1.2 mm now: at
        // 3 mm the bevel itself caught the key and drew a bright line down every gap between two doors, which is the
        // one thing a gap must not do — it reads as a strip of aluminium between two panels.
        // Walls, the floor and the ceiling take a plain box: a bevel is cut INTO the unit cube, so two wall
        // pieces that meet at an opening each came up a few millimetres short and left a vertical sliver of the
        // clear colour between them. That sliver was the bright white stripe down the wall beside the window.
        // A 1.2 mm bevel on every box: a real cabinet edge is softened, and at 3 mm the bevel's own face turned
        // toward the key and drew a bright line down every gap. The bright line was not the bevel (square edges
        // measured the same), it was the joint between two units showing the pale carcass; the shadow plate now
        // covers that. The bevel stays, at a size that does not become a highlight of its own.
        const geo = (b.kind === 'wall' || b.kind === 'ceiling' || b.kind === 'floor')
          ? new THREE.BoxGeometry(1, 1, 1)
          : (new RoundedBoxGeometry(1, 1, 1, 2, FRONT_BEVEL) as unknown as THREE.BoxGeometry);
        // A cabinet front is a material, not a colour: brushed aluminium is metal with a direction in it.
        // Brushed aluminium is a metal, so only an appliance gets the brushed map. On a lacquered panel it
        // read as a sheet of glass: he said not one base unit in his design is glass, and the brown run was
        // answering the light like one. A panel is matt lacquer with no map at all.
        const mat = isAppliance
          ? new THREE.MeshPhysicalMaterial({
              color: colour, roughness: look?.roughness ?? 0.42, metalness: look?.metalness ?? 0.25,
              map: brushed.current,
              anisotropy: 0.65,
            })
          : b.kind === 'unit'
            ? new THREE.MeshPhysicalMaterial({ color: colour, roughness: 0.55, metalness: 0.02 })
            // Walls, floor and ceiling are slabs that sit OUTSIDE the room boundary, so from inside the room their
            // faces point away from the camera and were culled: the wall behind the units was invisible and the
            // clear colour showed through it as a white band above the wall units. They are drawn double-sided.
            : b.kind === 'opening'
              // A window is glass. Drawn with the wall material it was an opaque pale slab - the "solid blue
              // rectangle" - and the sky card behind it, the frame bars and the sill had nothing to be seen
              // through. Transparent, near-smooth, and not tinted by the finish colour.
              ? new THREE.MeshPhysicalMaterial({
                  color: 0xffffff, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.22,
                  side: THREE.DoubleSide, depthWrite: false,
                  // A pane is a mirror with a view through it: the room's own reflection on the glass is what tells
                  // the eye it is looking through something. Without it the window is a hole with a sky in it.
                  envMapIntensity: 1.2, clearcoat: 1, clearcoatRoughness: 0.03,
                })
              : new THREE.MeshStandardMaterial({
                  // Light plaster tone, flat. The relief maps darkened the live view on the phone (see the note
                  // where the shell textures are assigned) so they are off until that is understood.
                  color: 0xEFEBE3, roughness: 0.88, metalness: 0.02, side: THREE.DoubleSide,
                });
        if (isBody) {
          // A side panel is only a panel where a run ENDS. An end that touches the next unit is hidden behind it, and
          // painting it too put a pale stripe between every two doors in the run — a colour the client never chose.
          const exposed = (side: 'min' | 'max', axis: 'x' | 'y'): boolean => {
            const edge = b[side][axis];
            const other = axis === 'x' ? 'y' : 'x';
            for (const [, o] of wanted) {
              // Any box that belongs to a unit is a neighbour, whatever kind it was stored as: a corner body counted
              // as empty space and its neighbour's end was painted as an exposed side panel.
              if (o === b || o.unitId === undefined || o.unitId === b.unitId) continue;
              const gap = side === 'max' ? o.min[axis] - edge : edge - o.max[axis];
              const overlap = Math.min(b.max[other], o.max[other]) - Math.max(b.min[other], o.min[other]);
              if (Math.abs(gap) < 8 && overlap > 40) return false;
            }
            return true;
          };
          // BoxGeometry's material order is +X, -X, +Y, -Y, +Z, -Z, and local X is the plan's x while local Z is the
          // plan's y, so the run's ends are ±X for a run along one wall and ±Z for a run along the other.
          const sideMat = new THREE.MeshPhysicalMaterial({ color: sideColour, roughness: 0.5, metalness: 0.02 });
          const bodyMat = mat as THREE.MeshPhysicalMaterial;
          const mats: THREE.Material[] = [bodyMat, bodyMat, bodyMat, bodyMat, bodyMat, bodyMat];
          if (endsOnX) {
            if (exposed('max', 'x')) mats[0] = sideMat;
            if (exposed('min', 'x')) mats[1] = sideMat;
          } else {
            if (exposed('max', 'y')) mats[4] = sideMat;
            if (exposed('min', 'y')) mats[5] = sideMat;
          }
          const anySide = mats.some((m) => m === sideMat);
          mesh = anySide ? new THREE.Mesh(geo, mats) : new THREE.Mesh(geo, bodyMat);
          if (anySide) mesh.userData.sideMaterial = sideMat;
        } else {
          mesh = new THREE.Mesh(geo, mat);
        }
        mesh.name = id;
        // «الوحدات ما تختفيش»: the ceiling is not drawn in the drawing - the reference is open-topped - but a part of
        // a UNIT is not the room's ceiling, and hiding it took four units out of the picture (44 of 48 drawn in the
        // drawing view against 48 of 48 in the flat one). A unit's own part is always drawn.
        mesh.userData.tech = b.unitId && b.kind === 'ceiling' ? 'solid' : technicalSurface(b.kind, isAppliance);
        // A wall casts. Without it the key light passes straight through the masonry and lights the whole floor: the
        // opening is the only hole in the room, and the patch of sun on a kitchen floor is the shape of that hole.
        mesh.castShadow = b.kind === 'unit' || b.kind === 'wall';
        mesh.receiveShadow = true;
        s.add(mesh);
        meshes.current.set(id, mesh);
      }
      const { position, size } = unitBoxMetres(b);
      // The glass sits inside the reveal, not filling the wall: an opening drawn as a slab as thick as the
      // wall read as a flat rectangle pasted on the outside, with nothing behind it.
      if (b.kind === 'opening') {
        if (isDoorway(b)) { mesh.visible = false; continue; }
        mesh.visible = true;
        const throughX = (b.max.x - b.min.x) <= (b.max.y - b.min.y);
        if (throughX) size[0] = 0.03; else size[1] = 0.03;
      }
      // unitBoxMetres already returns metres, and planZ() is mm -> metres: running its result through planZ a
      // second time divided the plan coordinate by 1000 again, so every box — every wall, the ceiling — collapsed
      // onto z ~ 0 and the wall faces the camera was looking at were simply not there. That is the white band
      // above the wall units and the white strip beside the cooker: the clear colour through missing geometry.
      mesh.position.set(position[0], position[2], position[1]);
      mesh.scale.set(size[0], size[2], size[1]);
      // From above is the view he checks a layout in, and a wall at full height took half the picture: the near
      // wall read as a slab lying on the floor and hid the run behind it. Cut every wall to 1100 mm in that view
      // (a dollhouse), which is above the counter and below the wall units, so the whole plan stays readable.
      if (b.kind === 'wall' && preset === 'top') {
        const z0 = mm(b.min.z);
        const h = Math.min(1100, b.max.z - b.min.z);
        mesh.scale.y = mm(h);
        mesh.position.y = z0 + mm(h) / 2;
      }
      const mat = mesh.material as THREE.MeshStandardMaterial;
      // The build always writes on the mesh's OWN lit material: `unpaint` puts it back before the first line of this
      // pass, so the shared white of a drawing can never be repainted by a finish here.
      if (b.kind !== 'opening' && !Array.isArray(mesh.material)) mat.color.setHex(colour);
      // A body carries two materials: the ends answer to the sides channel, the rest to the carcass.
      if (Array.isArray(mesh.material)) {
        const sideMat = mesh.userData.sideMaterial as THREE.MeshStandardMaterial | undefined;
        for (const m of mesh.material as THREE.MeshStandardMaterial[]) {
          if (!m) continue;
          m.color.setHex(m === sideMat ? sideColour : colour);
        }
      }
      // A finish is a surface, not a colour: fronts are matt lacquer, a worktop is polished, an appliance is
      // brushed metal. Without this every face answered the light the same way.
      if (b.kind === 'opening') { /* glass keeps its own numbers */ }
      else if (isAppliance) { mat.roughness = look?.roughness ?? 0.28; mat.metalness = look?.metalness ?? 0.65; }
      else if (b.kind === 'unit') { mat.roughness = 0.44; mat.metalness = 0.03; }
      else if (b.kind === 'wall' || b.kind === 'ceiling') {
        mat.roughness = 0.94; mat.metalness = 0;
        // Plain walls: the CC0 plaster sets I tried read mottled and dark at this size, and a wrong texture is
        // worse than a clean flat wall. The tile splashback keeps its set because it reads correctly.
      }
      else {
        // A near-mirror floor gave one long smear of highlight instead of a surface: the roughness is up so the
        // highlight breaks up and follows the lights.
        mat.roughness = 0.9; mat.metalness = 0.02;
      }
      mesh.userData.unitId = b.unitId ?? null;
      // Selection is an outline, never a colour: a unit that turned blue when picked read as a broken material.
      // A basic material has no emissive: the paper view would throw here on every mesh.
      if ('emissive' in mat) (mat as THREE.MeshStandardMaterial).emissive.setHex(0x000000);
      // A ceiling takes back the light the whole room throws at it, and there is no global illumination here: the
      // environment is at 0.12 and every spot points down, so its underside received almost nothing and measured
      // 60,56,50 against a 183,182,180 wall — three times darker than the walls it caps. A little of its own colour
      // stands in for the bounce.
      if (b.kind === 'ceiling' && 'emissive' in mat) {
        const cm = mat as THREE.MeshStandardMaterial;
        cm.emissive.copy(cm.color);
        cm.emissiveIntensity = 0.2;
      }
      const roomCentre = new THREE.Vector3(
        mm((data.bounds.minX + data.bounds.maxX) / 2),
        0,
        planZ((data.bounds.minY + data.bounds.maxY) / 2),
      );
      if (b.kind === 'wall') {
        const centre = new THREE.Vector3(position[0], 0, position[1]);
        const outward = centre.clone().sub(roomCentre).setY(0);
        if (outward.lengthSq() < 1e-6) outward.set(1, 0, 0);
        outward.normalize();
        wallCull.current.set(id, { centre, outward });
        boxCull.current.delete(id);
      } else if (b.kind !== 'opening' && b.kind !== 'floor' && b.kind !== 'ceiling') {
        wallCull.current.delete(id);
        const centre = new THREE.Vector3(position[0], 0, position[1]);
        const outward = centre.clone().sub(roomCentre).setY(0);
        if (outward.lengthSq() < 1e-6) outward.set(1, 0, 0);
        outward.normalize();
        boxCull.current.set(id, { centre, outward });
      } else {
        wallCull.current.delete(id);
        boxCull.current.delete(id);
      }
    }
    // The wall numbers stay in the plan. In the 3D they sat inside the room at eye height and covered the very
    // thing he opens the view to look at: a badge is a plan annotation, not part of the room.
    for (const [index, sp] of wallLabels.current) {
      s.remove(sp);
      wallLabels.current.delete(index);
    }

    // The unit numbers: the same `unitNumbers` map the plan and the elevation print, so a number on the picture and a
    // number on the sheet are the same cabinet and cannot drift apart. Each chip stands at its cabinet's own box, which
    // is where a tap would select it, so the number cannot point at a neighbour.
    for (const [id, sp] of unitNumberLabels.current) {
      s.remove(sp);
      const m = sp.material as THREE.SpriteMaterial;
      m.map?.dispose();
      m.dispose();
      unitNumberLabels.current.delete(id);
    }
    if (showNumbers) {
      const numbers = unitNumbers(project);
      // A unit is more than one box: a tall cabinet is a carcass plus doors, and a corner is two runs. Every primitive
      // that carries the unit's id contributes its own extent, so a unit with no box at all still gets a chip - 19 of
      // the 44 units on his project had no box, and those numbers were simply absent.
      const ext = new Map<string, { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number }>();
      const grow = (id: string, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => {
        const e = ext.get(id);
        if (!e) { ext.set(id, { x0, y0, z0, x1, y1, z1 }); return; }
        if (x0 < e.x0) e.x0 = x0; if (y0 < e.y0) e.y0 = y0; if (z0 < e.z0) e.z0 = z0;
        if (x1 > e.x1) e.x1 = x1; if (y1 > e.y1) e.y1 = y1; if (z1 > e.z1) e.z1 = z1;
      };
      for (const b of data.boxes) {
        if (b.unitId) grow(b.unitId, b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z);
      }
      for (const g of data.polygons) {
        if (!g.unitId) continue;
        let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
        for (const pt of g.points) { if (pt.x < x0) x0 = pt.x; if (pt.x > x1) x1 = pt.x; if (pt.y < y0) y0 = pt.y; if (pt.y > y1) y1 = pt.y; }
        if (x0 === Infinity) continue;
        grow(g.unitId, x0, y0, g.z0, x1, y1, g.z1);
      }
      for (const t of data.tubes) {
        if (!t.unitId) continue;
        for (const pt of t.path) grow(t.unitId, pt.x - t.radiusMm, pt.y - t.radiusMm, pt.z - t.radiusMm, pt.x + t.radiusMm, pt.y + t.radiusMm, pt.z + t.radiusMm);
      }
      // The chip sits just off its cabinet's own face, on the room side, so the depth test hides it with the cabinet
      // when a wall stands between the camera and the unit - a number floating on a bare wall tells the customer there
      // is a cabinet where he can see none. Moving toward the room's centre is the same direction every front faces.
      let cx = 0; let cy = 0;
      for (const pt of project.room) { cx += pt.x; cy += pt.y; }
      cx /= Math.max(1, project.room.length); cy /= Math.max(1, project.room.length);
      // Where the chip stands comes from the unit's own place in the model, not from the extent of its meshes: a
      // neighbouring unit's worktop and splashback polygons carry a unit id and stretch across the run, so the extent's
      // centre put two cabinets' numbers 7 px apart (units 2 and 1, at every view). A straight unit's centre is
      // `along + width / 2` at `depth / 2` through the wall frame, which is the same arithmetic the elevation uses.
      const frames = wallFrames(project.room);
      const unitById = new Map(project.units.map((u) => [u.id, u]));
      for (const [id, e] of ext) {
        const n = numbers.get(id);
        if (n == null) continue;
        const u = unitById.get(id);
        const sp = unitNumberSprite(n);
        let ax: number; let az: number;
        const f = u && u.shape === 'straight' ? frames[u.wall] : undefined;
        if (u && u.shape === 'straight' && f) {
          // The wall frame's normal is not guaranteed to point into the room: on the walls where it points outward the
          // chip was placed behind the wall, where a single-sided wall cannot stop the ray, and the number landed on
          // bare plaster (measured: unit 26 sat on the wall's own colour, 173,172,170, at the corner view). The side is
          // settled by which of the two points is nearer the room centre.
          const onWall = frameToWorld(f, u.along + u.width / 2, 0);
          const into = frameToWorld(f, u.along + u.width / 2, u.depth + 10);
          const dc = (q: { x: number; y: number }) => Math.hypot(q.x - cx, q.y - cy);
          const pick = dc(into) <= dc(onWall) ? into : frameToWorld(f, u.along + u.width / 2, -(u.depth + 10));
          ax = pick.x / 1000; az = pick.y / 1000;
        } else {
          // A corner or a free unit has no along/depth pair: its own extent's centre, pushed toward the room centre so
          // the chip stands off the face rather than inside the carcass.
          ax = (e.x0 + e.x1) / 2000; az = (e.y0 + e.y1) / 2000;
          const dx = cx / 1000 - ax; const dz = cy / 1000 - az;
          const len = Math.hypot(dx, dz) || 1;
          ax += (dx / len) * 0.14; az += (dz / len) * 0.14;
        }
        sp.position.set(ax, (e.z0 + (e.z1 - e.z0) * 0.55) / 1000, az);
        s.add(sp);
        unitNumberLabels.current.set(id, sp);
      }
    }

    // The splashback: the band between the worktop and the wall units, and behind the hob up to the hood.
    // Every kitchen in his references has that surface, and without it the run reads as boxes against plaster.
    {
      const frames2 = wallFrames(project.room);
      const worktopTop = 900 + worktopOf(project).thickness;
      // How tall the band is on a given wall, 0 when it has none. The end cap needs to know whether the wall beside
      // this one carries tiles: a band that stops against bare plaster shows a raw tile edge at the corner.
      const bandOn = (idx: number): number => {
        const ff = frames2.find((x) => x.index === idx);
        if (!ff) return 0;
        const on = project.units.filter((u): u is Extract<typeof u, { shape: 'straight' }> => u.shape === 'straight' && u.wall === idx);
        if (!on.some((u) => u.category === 'base' || (u.category === 'appliance' && u.elevation < 1000))) return 0;
        const up = on.filter((u) => u.category === 'wall' && u.elevation > worktopTop);
        const top2 = up.length ? Math.min(...up.map((u) => u.elevation)) : worktopTop + 500;
        const h2 = Math.max(0, top2 - worktopTop);
        return h2 >= 20 ? h2 : 0;
      };
      for (const f of frames2) {
        // Corner units carry no `wall`/`along`; the band is built from the straight units on the wall.
        const onWall = project.units.filter((u): u is Extract<typeof u, { shape: 'straight' }> => u.shape === 'straight' && u.wall === f.index);
        const base = onWall.filter((u) => u.category === 'base' || (u.category === 'appliance' && u.elevation < 1000));
        const uppers = onWall.filter((u) => u.category === 'wall' && u.elevation > worktopTop);
        const key = `splash-${f.index}`;
        const trimKey = `splash-trim-${f.index}`;
        if (!base.length) {
          for (const k of [key, trimKey]) {
            const gone = meshes.current.get(k);
            if (gone) { s.remove(gone); gone.geometry.dispose(); disposeMaterial(gone.material as THREE.Material | THREE.Material[]); meshes.current.delete(k); }
          }
          continue;
        }
        // The band runs the whole wall, not just the stretch that carries base units: it stopped mid-wall and left
        // bare plaster above and beside it, which he read as a strip cut in half.
        const along0 = 0;
        const along1 = f.length;
        const top = uppers.length ? Math.min(...uppers.map((u) => u.elevation)) : worktopTop + 500;
        const height = Math.max(0, top - worktopTop);
        if (height < 20) continue;
        const bs = fin.backsplash;
        const ts = tileSize(bs.tile);
        const sig = `${bs.kind}|${bs.tile ?? ''}|${bs.colour}|${bs.jointMm ?? 3}|${bs.catalogueId ?? ''}`;
        // «السيراميك بيعدّي قدام فتحة الشباك»: the band ran the full length of the wall and crossed the opening, so
        // 400 mm of tile hung in the air in front of the glass. It is the wall's own band, so it is cut like the wall:
        // one shape with a hole for every opening that reaches above the worktop.
        const holes = splashHoles(project.openings, f.index, along0, along1, top);
        // worktopTop belongs in this signature: it feeds yOf(), which places the hole for the window, so changing the
        // worktop's thickness moved the hole in the arithmetic while the stored geometry stayed, because nothing in
        // the signature had changed. The same fault as the floor's gloss and the ceiling grid's intensity - a value
        // written and never reached the thing it was supposed to change.
        const splashGeoSig = `${along0}:${along1}:${height}:${worktopTop}:${holes.map((h) => `${h.a}-${h.b}@${h.from}-${h.to}`).join(',')}`;
        let mesh = meshes.current.get(key);
        if (!mesh) {
          mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0xffffff }));
          mesh.name = key;
          mesh.castShadow = false;
          mesh.receiveShadow = true;
          s.add(mesh);
          meshes.current.set(key, mesh);
        }
        // The band wears the finish he picked. It was built once with one photo of long white tiles, so the tile row
        // in the materials tab changed nothing on screen — the same fault the worktop slab had. The technical view
        // puts every mesh on one shared grey, so nothing here may touch a material while that mode is on.
        if (mesh.userData.sig !== sig) {
          const old = mesh.material as THREE.MeshStandardMaterial;
          const gloss = fin.gloss.wall === 'gloss' ? 0.14 : fin.gloss.wall === 'satin' ? 0.34 : 0.62;
          let mat: THREE.MeshStandardMaterial;
          if (bs.kind === 'tile') {
            const e = entryById(bs.catalogueId);
            // A glazed splashback is the one surface in the band that catches the ceiling strips and the window. At the
            // wall's own matt gloss the band read 132.8 where the references sit at 152-172.
            mat = new THREE.MeshStandardMaterial({
              map: e ? boardTexture(ts.w, ts.h, e.look, jointOf(bs.jointMm), e.id) : tileTexture(ts.w, ts.h, bs.colour, jointOf(bs.jointMm)),
              // 1.8 here was the flat filler: with every light off the band still read 165, because the environment
              // lit it by itself and the spot added nothing visible. It is the same bounce as the wall (0.65), not
              // a second key. At 0.4 the band goes to 57 with the lights off, so what lights it is the room.
              roughness: Math.min(gloss, 0.24), metalness: 0.02, envMapIntensity: 0.28,
            });
          } else if (bs.kind === 'wall') {
            const map = pbr.current.wall?.[0]?.clone() ?? null;
            if (map) map.needsUpdate = true;
            mat = new THREE.MeshStandardMaterial({ color: colourHex(bs.colour), map, roughness: 0.88, metalness: 0.01 });
          } else {
            mat = new THREE.MeshStandardMaterial({ color: colourHex(bs.colour), roughness: gloss, metalness: 0.02 });
          }
          mesh.material = mat;
          mesh.userData.sig = sig;
          if (old?.userData?.shared !== true) {
            old.map?.dispose();
            old.dispose();
          }
        }
        // Set outside the signature guard: the material is only rebuilt when the finish changes, so a number written
        // inside that branch reaches the screen once and then never again. That is how 1.8 survived the edit to 0.4
        // and the band stayed at 165. Same fault as the floor's gloss and the ceiling grid's intensity.
        if (bs.kind === 'tile') {
          (mesh.material as THREE.MeshStandardMaterial).envMapIntensity = 0.28;
        }
        // The joint sits on the tile module, so the band is counted in tiles rather than one stretched photo.
        {
          const m = mesh.material as THREE.MeshStandardMaterial;
          const rep = splashTileRepeat(along1 - along0, height, bs);
          if (m.map) m.map.repeat.set(rep.x, rep.y);
        }
        if (mesh.userData.geoSig !== splashGeoSig || !mesh.userData.geoBuilt) {
          const shape = splashBandShape(along0, along1, worktopTop, height, holes);
          const geo = new THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false });
          // The shape runs 0..1 from the worktop, and the mesh is placed by its centre: without the y shift the band
          // stood 285 mm above the worktop and poked through its own trim.
          geo.translate(SPLASH_GEO_X_SHIFT, SPLASH_GEO_Y_SHIFT, -0.5);
          mesh.geometry.dispose();
          mesh.geometry = geo;
          mesh.userData.geoSig = splashGeoSig;
          mesh.userData.geoBuilt = true;
        }
        const mid = (along0 + along1) / 2;
        const at = frameToWorld(f, mid, 3);
        // The band is a polygon on the wall it backs: when the camera is behind that wall the wall is cut away, and
        // the tiles were left hanging on their own.
        const bandOut = outwardPoint(at.x, at.y, roomMid.x, roomMid.y);
        const bandCut = cutaway(bandOut.x, bandOut.y);
        // This used to be `mesh.visible = !bandCut` on every run of the build, which is a WRITE, not a decision: the
        // band is hidden in the drawing by the paint pass, and the next run of this effect - a display switch re-runs
        // it - turned it back on. `cutaway` answers false for every preset but the paper one, so the line was
        // `visible = true` in disguise. Measured with a setter on `visible` for `splash-0`: the write came from this
        // line, on the switch to the colouring, and the mesh ended visible in a run that started with it hidden.
        // A rule that hides says so; it does not hand the mesh back.
        if (bandCut) mesh.visible = false;
        mesh.scale.set(mm(along1 - along0), mm(height), 0.02);
        mesh.position.set(mm(at.x), mm(worktopTop + height / 2), planZ(at.y));
        mesh.rotation.set(0, Math.atan2(-f.u.y, f.u.x), 0);

        // The top edge of a tiled band is a cut tile, and every install he has seen covers it with an aluminium trim.
        // Without it the band ends in a raw line at the underside of the wall units. Only tiles get one: a painted
        // band and the bare wall have no edge to cap.
        const wantsTrim = bs.kind === 'tile' && height >= 40;
        const trimPieces = wantsTrim ? trimSegments(along0, along1, holes) : [];
        // Anything beyond this wall's own pieces is stale: a wall with a window keeps two runs of trim, not one.
        for (let k = trimPieces.length; k < 8; k += 1) {
          const gone = meshes.current.get(`${trimKey}-${k}`);
          if (gone) { s.remove(gone); gone.geometry.dispose(); disposeMaterial(gone.material as THREE.Material | THREE.Material[]); meshes.current.delete(`${trimKey}-${k}`); }
        }
        for (const [k, piece] of trimPieces.entries()) {
          const key = `${trimKey}-${k}`;
          let trim = meshes.current.get(key);
          if (!trim) {
            trim = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.34, metalness: 0.72 }));
            trim.name = key;
            trim.castShadow = false;
            trim.receiveShadow = false;
            s.add(trim);
            meshes.current.set(key, trim);
          }
          const tm = trim.material as THREE.MeshStandardMaterial;
          tm.color.setHex(bs.trimColour === 'white' ? 0xF2F1EC : colourHex(fin.glassFrame.colour));
          const capH = trimOf(bs.trimMm);
          // 14 mm off the wall, not 3: at the band's own depth the trim sat inside the tile and was never seen.
          const atTrim = frameToWorld(f, (piece.from + piece.to) / 2, 14);
          trim.scale.set(mm(piece.to - piece.from), mm(capH), 0.012);
          trim.position.set(mm(atTrim.x), mm(worktopTop + height - capH / 2), planZ(atTrim.y));
          trim.rotation.set(0, Math.atan2(-f.u.y, f.u.x), 0);
          if (bandCut) trim.visible = false;
        }
        // The ends: a cap only where the wall beside this one carries no tiles, because there the cut edge is exposed.
        // Wall to wall the band ends inside a corner and a cap there would be a line drawn on nothing.
        {
          const n = frames2.length;
          const wanted: Array<{ end: 0 | 1; along: number }> = [];
          if (bs.kind === 'tile' && height >= 40) {
            if (!bandOn((f.index - 1 + n) % n)) wanted.push({ end: 0, along: along0 });
            if (!bandOn((f.index + 1) % n)) wanted.push({ end: 1, along: along1 });
          }
          for (const end of [0, 1] as const) {
            const capKey = `splash-cap-${f.index}-${end}`;
            const want = wanted.find((w) => w.end === end);
            let cap = meshes.current.get(capKey);
            if (!want) {
              if (cap) { s.remove(cap); cap.geometry.dispose(); disposeMaterial(cap.material as THREE.Material | THREE.Material[]); meshes.current.delete(capKey); }
              continue;
            }
            if (!cap) {
              cap = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.34, metalness: 0.72 }));
              cap.name = capKey;
              cap.castShadow = false;
              cap.receiveShadow = false;
              s.add(cap);
              meshes.current.set(capKey, cap);
            }
            const cm = cap.material as THREE.MeshStandardMaterial;
            cm.color.setHex(bs.trimColour === 'white' ? 0xF2F1EC : colourHex(fin.glassFrame.colour));
            const atCap = frameToWorld(f, want.along, 8);
            cap.scale.set(0.012, mm(height), 0.026);
            cap.position.set(mm(atCap.x), mm(worktopTop + height / 2), planZ(atCap.y));
            cap.rotation.set(0, Math.atan2(-f.u.y, f.u.x), 0);
            cap.visible = !bandCut;
          }
        }
      }
    }
    // The six lamps stand over the room itself, in two rows, from its own bounds.
    if (ceilLights.current) {
      const grid = ceilingLightGrid(data.bounds);
      const ly = mm(project.ceilingHeight) - 0.05;
      const wanted = grid.cols * grid.rows;
      ceilLights.current.children.forEach((child, i) => {
        const spot = (child as THREE.SpotLight).isSpotLight ? (child as THREE.SpotLight) : null;
        const point = grid.points[Math.floor(i / 2)];
        const on = i < wanted * 2 && !!point;
        if (spot) {
          spot.visible = on;
          spot.intensity = grid.intensity;
          spot.angle = grid.angle;
          if (on && point) {
            spot.position.set(point.x, ly, point.z);
            spot.target.position.set(point.x, 0, point.z);
            s.add(spot.target);
          }
        } else {
          child.visible = on;
          if (on && point) child.position.set(point.x, ly - 0.012, point.z);
        }
      });
    }
    // «الرف اللي فوق بيضيء اللي تحته»: a glazed bay had no light in it — the strips are emissive meshes, and an
    // emissive mesh lights nothing around it. One warm lamp per bay, a short distance so it dies before the next
    // shelf, which is what makes the glasses read instead of a flat orange panel.
    {
      const bays = new Map<string, { x: number; y: number; y0: number; y1: number }>();
      for (const poly of data.polygons) {
        if (!(poly.cue ?? '').includes('glass-pane') || !poly.unitId) continue;
        const xs = poly.points.map((q) => q.x);
        const ys = poly.points.map((q) => q.y);
        bays.set(poly.unitId, {
          x: (Math.min(...xs) + Math.max(...xs)) / 2,
          y: (Math.min(...ys) + Math.max(...ys)) / 2,
          y0: poly.z0,
          y1: poly.z1,
        });
      }
      for (const [id, l] of bayLights.current) {
        if (bays.has(id)) continue;
        s.remove(l);
        l.dispose();
        bayLights.current.delete(id);
      }
      for (const [id, b] of bays) {
        let lamp = bayLights.current.get(id);
        if (!lamp) {
          lamp = new THREE.PointLight(0xffb066, 1.1, 0.85, 2);
          s.add(lamp);
          bayLights.current.set(id, lamp);
        }
        lamp.position.set(mm(b.x), mm((b.y0 + b.y1) / 2), planZ(b.y));
      }
    }
    // corner units as extruded footprints
    const ledGeos: THREE.BufferGeometry[] = [];
    // Where each strip is, so a light can be put under it: the strip alone glows and lights nothing.
    const ledSpots: Array<{ minX: number; maxX: number; minY: number; maxY: number; z0: number }> = [];
    // Measuring switch: the polygon loop is the whole of the scene build, so it is timed in its three parts -
    // the outline, the extrusion, and the material - and the rest of the loop is what is left over. Nothing on the
    // sheet reads these; `timings()` hands them to the harness.
    const _pt = { start: performance.now(), shape: 0, geo: 0, mat: 0 };
    for (const poly of data.polygons) {
      // Every LED strip — under a wall unit, inside a glazed bay, at the top of a glass door — is drawn, but not
      // as its own mesh: they are collected here and merged into one emissive mesh after the loop. A strip is a
      // light source, so it carries its own colour and no light: a PointLight per strip would be real lighting in
      // every unit of the room, which is the frame rate on his phone spent on an 8 mm line.
      if ((poly.cue ?? '').includes('led')) {
        ledGeos.push(ledGeometry(poly));
        ledSpots.push({
          minX: Math.min(...poly.points.map((q) => q.x)), maxX: Math.max(...poly.points.map((q) => q.x)),
          minY: Math.min(...poly.points.map((q) => q.y)), maxY: Math.max(...poly.points.map((q) => q.y)),
          z0: poly.z0,
        });
        continue;
      }
      // The footprint is a flat shape in plan; rotating it -90° about X stands it up so the
      // extrusion runs upward (plan y becomes -z, exactly as the boxes do).
      const sig = JSON.stringify([poly.points,poly.holes,poly.z0,poly.z1]);
      let mesh = meshes.current.get(poly.id);
      if (mesh && mesh.userData.sig !== sig) {
        s.remove(mesh);
        mesh.geometry.dispose();
        disposeMaterial(mesh.material as THREE.Material | THREE.Material[]);
        meshes.current.delete(poly.id);
        mesh = undefined;
      }
      // The same cut, for the fittings that are polygons on a wall rather than part of a unit. It is decided twice:
      // once here, on the camera as it stands, and once in `wallCull` — the build runs before the camera moves to the
      // preset, so a splashback cut for the previous view was rebuilt into the next one and filled half the corner
      // frame from behind. The wall test at draw time is the one that matches the picture.
      if (wallBoundPoly(poly)) {
        const px = poly.points.reduce((a, q) => a + q.x, 0) / Math.max(1, poly.points.length);
        const py = poly.points.reduce((a, q) => a + q.y, 0) / Math.max(1, poly.points.length);
        const out = outwardPoint(px, py, roomMid.x, roomMid.y);
        const ox = mm(out.x) - mm(px), oz = planZ(out.y) - planZ(py);
        if (Math.hypot(ox, oz) > 1e-6) {
          wallCull.current.set(poly.id, {
            centre: new THREE.Vector3(mm(px), 0, planZ(py)),
            outward: new THREE.Vector3(ox, 0, oz).normalize(),
          });
        }
        // Same rule as a wall: built here, hidden by the frame. `wallCull` was just filled for this polygon, so the
        // draw pass hides it when the camera is outside the wall it belongs to.
      }
      // A mesh that was hidden once stayed hidden for good: the technical pass hides what it does not draw and
      // nothing ever brought it back, which is how the hood's canopy, lip and chimney vanished and the hood came
      // back as a plain box.
      if (mesh) mesh.visible = true;
      if (!mesh) {
        // The shape is drawn in a y-down plane, so it is mirrored in y to land on z = +plan y; reversing the
        // point order restores the winding the mirror would otherwise turn inside out.
        const isLeafPlate = (poly.cue ?? '').includes('front') || (poly.id ?? '').includes('-front');
        const _a = performance.now();
        const outline = poly.points.map((p) => new THREE.Vector2(mm(p.x), -mm(p.y))).reverse();
        // A chamfer on every door edge, 2 mm, and the outline pulled in by exactly that much so the leaf still
        // covers the gap the model cut for it. Without it a front is a flat plate of colour: no highlight runs down
        // the edge and the run reads as one painted surface instead of a row of doors.
        const CHAMFER = 0.002;
        const shape = new THREE.Shape(isLeafPlate ? insetPolygon(outline, CHAMFER) : outline);
        for (const h of poly.holes ?? []) shape.holes.push(new THREE.Path(h.map(p => new THREE.Vector2(mm(p.x), -mm(p.y))).reverse()));
        // A window's aluminium is not a flat plate either: 2 mm off every edge, so a highlight runs along the bar
        // instead of ending at a knife edge — the difference between "real aluminium" and "a board".
        const chamferBar = poly.kind === 'frame';
        const geo = new THREE.ExtrudeGeometry(shape, isLeafPlate || chamferBar
          ? { depth: mm(poly.z1 - poly.z0), bevelEnabled: true, bevelThickness: CHAMFER, bevelSize: CHAMFER, bevelSegments: 1 }
          : { depth: mm(poly.z1 - poly.z0), bevelEnabled: false });
        const _b = performance.now(); _pt.geo += _b - _a;
        // Physical, not Standard: a lacquered door answers the room with a coat of its own, and that sheen along
        // the edge is most of what makes a door read as a door in a photograph.
        const isGlass = (poly.cue ?? '').includes('glass');
        // A glazed leaf is glass, not a white plate: a pale pane in front of a pale wall reads as a hole. It carries
        // its own tint, a low roughness and a strong reflection, and its colour is never overwritten by a finish.
        // A display row is smoked glass in a black frame, not a clear pane: the pale glass the doors use came back
        // as a light grey panel and the black frame round it read as an aluminium trim.
        const smoke = (poly.cue ?? '').includes('display-glass');
        // A window pane looks at nothing: frosted, so the wall keeps its wall and the room keeps its light. A clear
        // pane showed the sky card and turned the window into a picture.
        const frosted = (poly.cue ?? '').includes('frosted');
        const mat = isGlass
          ? new THREE.MeshPhysicalMaterial({
              // Smoked glass, not a mirror: a smooth low-roughness pane reflects the white room and comes back pale
              // whatever its colour is, which is exactly what the black frame and the dark pane kept doing.
              // A window pane is there to be looked through. At 0.62 the glass tinted the sky card to one flat pale
              // value - the window measured std 1.8 of 255, which is a pane with a view behind it and no view visible.
              color: smoke ? 0x151b1f : frosted ? 0xffffff : 0xe4eef2,
              roughness: smoke ? 0.42 : frosted ? 0.58 : 0.03, metalness: smoke ? 0.0 : frosted ? 0.0 : 0.1,
              transparent: !frosted, opacity: smoke ? 0.9 : frosted ? 1 : 0.14,
              envMapIntensity: smoke ? 0.2 : frosted ? 0.5 : 2.4, side: THREE.DoubleSide,
            })
          : new THREE.MeshPhysicalMaterial({ roughness: poly.metal ? .34 : .85, metalness: poly.metal ?? .05 });
        _pt.mat += performance.now() - _b;
        mesh = new THREE.Mesh(geo, mat);
        mesh.name = poly.id;
        // Measuring switch: with the pane out of the way, the window rect says whether the glass is what caps the sky.
        if (isGlass) {
          try { if (new URLSearchParams(window.location.search).get('nopane') === '1') mesh.visible = false; } catch { /* no URL */ }
        }
        // A 2 mm arris is a third of a pixel on his phone, so the chamfer alone can never be seen: what the eye
        // reads as a bevel is the thin line the arris draws against the light, the contour a drawn kitchen puts on
        // every door. One line per leaf, on the leaf only, so the run stops reading as one painted surface.
        // Two ways to make an arris read at phone scale, so they can be judged side by side on one build:
        // ?edge=outline draws the whole leaf contour (a joint line, like a drawn kitchen), ?edge=arris puts a
        // pale line on the top arris and a dark one on the bottom, which is what the key light actually does.
        if (isLeafPlate) {
          // «outline» is the default: one closed loop on the leaf's front face at 0.22 reads as the joint between two
          // doors. «none» and «arris» stay reachable from the URL for comparison; nothing on the sheet reads this.
          let mode = 'outline';
          try { mode = new URLSearchParams(window.location.search).get('edge') ?? 'outline'; } catch { mode = 'outline'; }
          const lineMat = (colour: number, opacity: number) => new THREE.LineBasicMaterial({
            color: colour, transparent: true, opacity,
            polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
          });
          if (mode === 'outline') {
            // The leaf's own contour at its front face, one closed loop. EdgesGeometry was tried first and the
            // chamfer band's edges are sub-pixel, so they broke into dashes on the corner unit - and a dashed line
            // is exactly the CAD look this is getting away from. One loop at 0.22 reads as the joint between two
            // doors, not as an outline drawn round them.
            const ring = shape.getPoints();
            // Half a millimetre proud of the face: the arris is coplanar with the front face, and a line lying
            // exactly on a face z-fights and comes back as dashes.
            const zf = mm(poly.z1 - poly.z0) + 0.0005;
            const g = new THREE.BufferGeometry().setFromPoints([
              ...ring.map((q) => new THREE.Vector3(q.x, q.y, zf)),
              new THREE.Vector3(ring[0]!.x, ring[0]!.y, zf),
            ]);
            const edge = new THREE.Line(g, lineMat(0x111111, 0.55));
            edge.name = `${poly.id}-edge`;
            mesh.add(edge);
          } else if (mode === 'arris') {
            const loopPts = shape.getPoints();
            const at = (z: number) => loopPts.map((q) => new THREE.Vector3(q.x, q.y, z));
            const loop = (z: number, colour: number, opacity: number) => {
              const ring = at(z);
              const g = new THREE.BufferGeometry().setFromPoints([...ring, ring[0]!]);
              return new THREE.Line(g, lineMat(colour, opacity));
            };
            const d = mm(poly.z1 - poly.z0);
            const top = loop(d, 0xffffff, 0.2);
            const bottom = loop(0, 0x000000, 0.26);
            top.name = `${poly.id}-arris-top`;
            bottom.name = `${poly.id}-arris-bottom`;
            mesh.add(top, bottom);
          }
        }
        mesh.castShadow = poly.unitId !== undefined;
        // A pane of glass takes no shadow: buried in the reveal it was cut in half by the hard edge of a shadow from
        // the cabinet beside it, which no photograph of a window has.
        // Neither the pane nor the aluminium takes a shadow. Buried in the reveal, the frame's own head cast a hard
        // dark band across the top of it and down one jamb: correct physics, and the reference window has none of it.
        mesh.receiveShadow = !(poly.cue ?? '').includes('frosted') && poly.kind !== 'frame';
        mesh.rotation.x = -Math.PI / 2;
        mesh.position.set(0, mm(poly.z0), 0);
        mesh.userData.sig = sig;
        s.add(mesh);
        meshes.current.set(poly.id, mesh);
      }
      mesh.userData.unitId = poly.unitId ?? null;
      const material = mesh.material as THREE.MeshStandardMaterial;
      // `unpaint` has already put this mesh's own material back, so the colour written here reaches this surface and
      // no other: the drawing's shared white is not on the mesh while the build runs.
      const glassPoly = (poly.cue ?? '').includes('glass');
      if (!glassPoly) material.color.setHex(polygonColour(poly, fin));
      if (!glassPoly) {
        material.roughness = poly.metal ? (poly.rough ?? 0.22) : (poly.layer === 'floor' ? 0.88 : 0.9);
        // «الصندوق الأسود»: a metalness of 0.8 on a big face has nothing to reflect here, so it draws as black with
        // one white streak. Capped, a steel appliance reads as steel and a bar still catches the light.
        material.metalness = Math.min(poly.metal ?? 0.02, 0.42);
      }
      // A leaf is lacquer: matt, satin or gloss, with a clear coat that catches the window. The flat 0.9 above is
      // chalk, and chalk is what made every door in the view read as painted cardboard.
      // Black glass: a hob is a mirror with burners on it. Drawn as brushed metal it was a dark grey plate with four
      // circles on it, and the one thing that says "glass" — the room lying across it — was missing.
      if ((poly.id ?? '').includes('hob-plate')) {
        const pm = mesh.material as THREE.MeshPhysicalMaterial;
        // Black glass keeps the studio environment, not the room's cube map: reflecting the blue sky turned the hob
        // into a blue plate. A narrow white highlight on black is what a hob actually looks like.
        pm.roughness = 0.05;
        pm.metalness = 0.0;
        pm.clearcoat = 1;
        pm.clearcoatRoughness = 0.03;
        pm.envMapIntensity = 0.65;
        pm.needsUpdate = true;
      }
      // The stone that runs up the wall — the upstand and «رخام طالع على الحيطة» — is the SAME stone as the slab it
      // stands on. It had the slab's colour and nothing else: flat chalk at roughness 0.9, no veins, no polish, so it
      // read as a grey board next to a marble top in the same frame. It wears the slab's own map, coat and sheen now,
      // off the same numbers, so the two cannot drift apart again.
      const stonePoly = (poly.cue ?? '').includes('upstand') || (poly.cue ?? '').includes('stone-splash');
      if (stonePoly && !glassPoly) {
        const pm = material as THREE.MeshPhysicalMaterial;
        pm.map = worktopStone(fin.worktop);
        pm.roughness = fin.gloss.worktop === 'gloss' ? 0.1 : fin.gloss.worktop === 'satin' ? 0.26 : 0.62;
        pm.metalness = fin.gloss.worktop === 'gloss' ? 0.08 : 0.03;
        pm.clearcoat = 1;
        pm.clearcoatRoughness = fin.gloss.worktop === 'gloss' ? 0.04 : 0.2;
        pm.envMapIntensity = 0.7;
        const stoneSet2 = pbr.current?.stone;
        if (stoneSet2) {
          pm.normalMap = stoneSet2[2] ?? null;
          pm.normalScale = new THREE.Vector2(0.45, 0.45);
          pm.roughnessMap = stoneSet2[1] ?? null;
        }
        pm.needsUpdate = true;
      }
      // A glazed leaf is glass, not lacquer: this branch wrote the leaf's roughness and its reflection over the
      // pane's own material, so a glass door answered the light like a painted panel.
      if (!glassPoly && ((poly.cue ?? '').includes('front') || (poly.id ?? '').includes('-front'))) {
        const pm = material as THREE.MeshPhysicalMaterial;
        pm.roughness = fin.gloss.fronts === 'gloss' ? 0.14 : fin.gloss.fronts === 'satin' ? 0.28 : 0.42;
        pm.metalness = 0;
        if ('clearcoat' in pm) {
          pm.clearcoat = fin.gloss.fronts === 'matt' ? 0.3 : 0.75;
          pm.clearcoatRoughness = fin.gloss.fronts === 'gloss' ? 0.04 : fin.gloss.fronts === 'satin' ? 0.1 : 0.14;
          pm.envMapIntensity = 0.65;
        }
        // The relief and the gloss variation of a real veneer, without its photograph: the colour stays his, the
        // surface stops being a flat fill. This is the difference between a painted board and a door.
        const leafSet = pbr.current?.leaf;
        // A wood-look leaf carries the veneer's own grain as its colour map: relief alone reads as lacquer, and a
        // wood front that is only a colour is the thing he keeps saying is not a material.
        // The leaf's product decides its surface: a wood-look leaf wears the veneer's grain, an aluminium sheet wears
        // the brushed metal, and fibre/UV/cladding are films with no grain at all. That difference is the whole
        // reason the catalogue lists them separately.
        const df = doorFinishById(fin.door.finishId);
        // The grain comes from a catalogue product, and only from one: `family === 'wood'`.
        //
        // This used to read `df ? df.family === 'wood' : face !== 'glass'`, so a project with NO product — «رمادي مطفي»
        // at #9AA0A6, which is what he designs with — was drawn as a wood leaf, and a matt grey front came out with
        // wood grain on it. Absence is not evidence of wood: no product means a lacquered panel in the colour he
        // picked, no grain, and the gloss his own setting asks for.
        const woodLeaf0 = leafCarriesGrain(fin.door.finishId) || (() => {
          // «عايز الشغل ده يتطبق على أي مطبخ أعمله»: his own project carries no catalogue product, so every leaf was
          // lacquer and the kitchen he designs had no material at all. A door colour that is a wood tone gets grain;
          // a grey, a white or a blue does not - the earlier fault was a matt grey front drawn as wood.
          const hex = (fin.door.colour ?? '').replace('#', '');
          if (hex.length !== 6) return false;
          const r = parseInt(hex.slice(0, 2), 16), g2 = parseInt(hex.slice(2, 4), 16), b = parseInt(hex.slice(4, 6), 16);
          return r > 70 && r > g2 && g2 > b && r - b > 22;
        })();
        // The leaf's OWN colour decides, not the project's door colour. A two-tone kitchen has one door colour and two
        // finishes: the trace measured on the owner's kitchen shows all 71 leaves with `fin.door.colour` #8C7A55, and
        // the 23 that are near-white (fffdf6) took the walnut grain with them - the white uppers read as fluted panels.
        // A wood tone is a warm hue with real saturation; a white, a grey and a lacquer have neither.
        // In RGB, not HSL: a near-white with a warm tint has an HSL saturation of 1.0 (the formula divides by a tiny
        // 2 - max - min), so the first version called fffdf6 a wood tone. Chroma is the honest measure - fffdf6 has
        // 9 of it, 8c7a55 has 55, 3a352f has 11 - and a wood is warm: red is the largest channel and blue the
        // smallest.
        const leafHex = polygonColour(poly, fin);
        const lr = (leafHex >> 16) & 255, lg = (leafHex >> 8) & 255, lb = leafHex & 255;
        const woodTone = Math.max(lr, lg, lb) - Math.min(lr, lg, lb) >= 10 && lr >= lg && lg >= lb;
        const woodLeaf = woodLeaf0 && woodTone;
        // The veneer's photograph is not used as the leaf's colour: an extruded panel's UVs are in metres, so the map
        // samples one corner of the sheet and the door comes out near black. The grain he sees comes from the veneer's
        // relief and its gloss; the colour is the product he picked. A UV-mapped wood face is its own job.
        if (df?.family === 'alu') {
          // An aluminium sheet is a metal: the sheen comes from metalness and a low roughness, not from a photograph
          // stretched over a panel whose UVs are in metres — the same reason the veneer's photograph is not used.
          pm.metalness = 0.6;
          pm.roughness = df.gloss === 'gloss' ? 0.14 : 0.22;
          pm.envMapIntensity = 0.7;
        }
        if (leafSet) {
          // A wood leaf carries its grain; a lacquered film or an aluminium sheet does not. The map is the veneer's
          // grain compressed toward white, so his colour survives it and only the surface changes.

          // The bow goes on top of the leaf's own relief: the grain is the veneer's, the bow is the door's, and a
          // door with grain but no bow still reads as a flat fill under the window.
          pm.normalMap = doorBow();
          pm.normalScale = new THREE.Vector2(1, 1);
          // (the relief scale is set with the bow above; a second write here would undo it)
          // No roughness map on the leaf: the veneer's map is dark, and multiplied into the base it turned a matt
          // front into a mirror that reflected the white room and read as grey. The relief is the veneer's; the
          // gloss is the setting he picked.
          // The map MULTIPLIES the roughness above, so a dark veneer map turned every leaf into a mirror and the
          // window's reflection washed the colour out to grey. The base roughness carries the setting; the map only
          // varies it.
          // The setting is written once, above: this line used to overwrite it with 0.95 whatever the user picked,
          // so a gloss door and a matt door came out the same chalk. Nothing to write here.
          // A matt lacquer that mirrors the room reads as brushed metal, and a warm brown went grey under it. The
          // coat is what the gloss setting buys; on a matt front it is almost nothing.
          pm.envMapIntensity = fin.gloss.fronts === 'gloss' ? 0.72 : fin.gloss.fronts === 'satin' ? 0.65 : 0.55;
          pm.clearcoat = fin.gloss.fronts === 'matt' ? 0.42 : 0.75;
          pm.needsUpdate = true;
        }
        // The grain is drawn, not photographed, so it must not wait for a PBR set either. Measured on the owner's own
        // kitchen: every grain line sat inside `if (leafSet)`, a project without a catalogue product loads no veneer
        // set, and the doors came out as flat brown blocks with a bow and no grain at all.
        if (woodLeaf) {
          // One grain for the whole kitchen is wallpaper: every leaf would show the same lines in the same place.
          // The texture is cloned per leaf (the clone shares the image, so it costs nothing) and shifted by an
          // offset derived from the leaf's own id. Never Math.random(): the same project has to draw the same
          // kitchen every time it is opened, or no two frames can be compared.
          const g = leafGrain().clone();
          g.wrapS = THREE.RepeatWrapping;
          g.wrapT = THREE.RepeatWrapping;
          let h = 2166136261;
          for (let i = 0; i < (poly.id ?? '').length; i += 1) h = Math.imul(h ^ (poly.id ?? '').charCodeAt(i), 16777619);
          const k = Math.abs(h);
          g.offset.set((k % 97) / 97, ((k >> 7) % 89) / 89);
          g.needsUpdate = true;
          pm.map = g;
          // The leaf's UVs are in metres, so repeat 1 is one grain tile per metre: on a 500 mm door that is half a
          // tile across the whole panel, and the low-frequency lines read as stripes on a board. A veneer's pitch is
          // finer than that; 2.6 puts the lines at a leaf's own scale.
          pm.map.repeat.set(1.4, 1.4);
        } else if (pm.map) {
          pm.map = null;
        }
        // The bow is the door's, not the veneer's, so it does not wait for a PBR set to load: with the leaf block
        // guarded on `leafSet` this line never ran in a scene with no product loaded, and the door stayed flat.
        pm.normalMap = doorBow();
        pm.normalScale = new THREE.Vector2(1, 1);
        pm.needsUpdate = true;
      }
      // A glazed leaf is glass, not lacquer: this branch wrote the leaf's roughness and its reflection over the
      // pane's own material, so a glass door answered the light like a painted panel.
      if (!glassPoly && ((poly.cue ?? '').includes('front') || (poly.id ?? '').includes('-front'))) {
        reflect.current.push({ mesh, kind: 'front' });
      }
      // The floor is a polygon, not a box, so the tile he picked is dressed here. It was one flat colour, and the
      // tile size in the materials tab changed a number and nothing on the floor. The extrusion's UVs are the plan
      // in metres, so the repeat is 1 / (2 x the tile in metres) rather than a count per slab.
      if (poly.kind === 'floor') {
        // The gloss level belongs in the signature: without it a change of the floor's finish matched the old
        // signature, the material was never rebuilt, and the roughness edit reached nothing on screen. That is the
        // bug that made `roughness 0.9 -> 0.3` produce byte-identical pixels.
        // Measuring switch: the floor's finish has to be comparable frame to frame without editing the project.
        const fgloss = (() => {
          try {
            const v = new URLSearchParams(window.location.search).get('fgloss');
            return v === 'gloss' || v === 'satin' || v === 'matt' ? v : null;
          } catch { return null; }
        })();
        const fgl = fgloss ?? fin.gloss.floor;
        const fsig = `${fin.floor.kind}|${fin.floor.colour}|${fin.floor.tileMm}|${fin.floor.jointMm}|${fin.floor.catalogueId ?? ''}|${fgl}`;
        if (mesh.userData.fsig !== fsig) {
          const old = mesh.material as THREE.MeshStandardMaterial;
          const tile = Math.max(0.05, (fin.floor.tileMm || 600) / 1000);
          // A floor tile is glazed too. The coat is what carries the window across the floor as a soft bright patch
          // rather than the whole floor reading as matte paper — and it is a coat over the joint map, not a colour.
          mesh.material = new THREE.MeshPhysicalMaterial({
            clearcoat: 1,
            // Main: porcelain has no clear coat. At 0.24 the floor threw one sharp oval of the room's reflection and
            // it read as a spill, not a floor. A matt tile's coat is broad and soft: 0.45.
            clearcoatRoughness: fgl === 'gloss' ? 0.12 : fgl === 'satin' ? 0.28 : 0.45,
            envMapIntensity: fgl === 'gloss' ? 0.4 : 0.3,
            map: fin.floor.kind === 'tile'
              ? (() => {
                const e = entryById(fin.floor.catalogueId);
                return e
                  ? boardTexture(fin.floor.tileMm, fin.floor.tileMm, e.look, jointOf(fin.floor.jointMm), e.id)
                  // A floor's joint is a dark line a few millimetres wide, and at 1.5 px on the texture it was gone by
                  // the time it reached the screen: the floor read as one flat value (span 41 of 255 across the whole
                  // frame) where every reference shows 120-200. Wider on the canvas and darker, so the grid survives.
                  // The joint is 3 mm, as it is on site: 2 px on a canvas drawn at 384 px per tile puts it at
                  // 3.1 mm on a 600 mm tile. A design tool that shows a 15 mm joint is telling him about a floor he
                  // is not building, so the width stays honest and the visibility comes from the dark colour and
                  // the anisotropy above.
                  : tileTexture(fin.floor.tileMm, fin.floor.tileMm, fin.floor.colour, jointOf(fin.floor.jointMm), '#585349', 2.0, 384);
              })()
              : null,
            color: colourHex(fin.floor.colour),
            roughness: fgl === 'gloss' ? 0.12 : fgl === 'satin' ? 0.3 : 0.6,
            metalness: 0.02,
            side: THREE.DoubleSide,
          });
          const fm = mesh.material as THREE.MeshPhysicalMaterial;
          if (fm.map) fm.map.repeat.set(1 / (TILE_CELLS * tile), 1 / (TILE_CELLS * tile));
          mesh.userData.fsig = fsig;
          if (old?.userData?.shared !== true) { old.map?.dispose(); old.dispose(); }
          reflect.current.push({ mesh, kind: 'floor' });
        }
      }

      // On the mesh's own material (see `unpaint`): on a shared grey these would darken every surface in the room.
      if (poly.cue?.startsWith('sink-body')) material.color.multiplyScalar(.72);
      if ('emissive' in material) material.emissive.setHex(0x000000);
      // The floor and the shell were drawn as flat colour with a roughness number, which is what made the view
      // read as a sketch whatever the lights did: a surface needs something in it. The PBR sets were loaded all
      // along and only ever reached the tile band. The texture is the surface, so the tint goes white on these
      // two; a finish colour multiplied over a plaster map reads as dirty paint, not as a wall.
      // Textures on the shell are OFF until the darkening is understood: with the floor and wall maps assigned, the
      // live view on a phone went near black while the still of the same scene stayed light - with the shadow map
      // both off and on, and with the floor receiving shadows or not. A surface that darkens only in the live path
      // is not a surface the client can be shown. Flat colour is honest until that is solved.
      const shell = null as null | [THREE.Texture, THREE.Texture, THREE.Texture];
      // The floor takes the shadow. Turning it off hid the key light's crease across the room, and with it every
      // contact shadow: units floated on a flat plane with nothing under them. The bias is what keeps the crease
      // from coming back as acne.
      // Reverted from receiveShadow = true: on the phone the live view went nearly black while the still (which
      // renders its shadow map at 2048 with its own update) stayed light, so the floor was shadowing itself at the
      // live map's 1024. A contact shadow needs a shadow camera fitted to the room and a bias that survives 1024,
      // which is its own job - see PENDING_TASKS.
      // The floor takes the shadow again: the shadow camera is now fitted to the room and the normal bias keeps the
      // acne off it, which is what made the live view go black. Without it every unit floats on a flat plane and the
      // picture has no depth at all — which is the thing he actually complained about.
      mesh.receiveShadow = poly.kind === 'floor' ? true : mesh.receiveShadow;
      if (poly.layer === 'floor' && poly.kind !== 'floor') mesh.receiveShadow = true;
    }
    (timings.current as any).polyLoop = performance.now() - _pt.start;
    (timings.current as any).polyGeo = _pt.geo;
    (timings.current as any).polyMat = _pt.mat;
    // The strips, as one mesh. The technical view has no lighting in it by design, so the glow is left out there.
    const ledOld = meshes.current.get('led-strips');
    if (ledOld) {
      s.remove(ledOld);
      ledOld.geometry.dispose();
      disposeMaterial(ledOld.material as THREE.Material | THREE.Material[]);
      meshes.current.delete('led-strips');
    }
    const ledGeo = mergeGeometries(ledGeos);
    if (ledGeo) {
      {
                // A strip is a line of light, not a lamp: at 0.85 it clipped to white and stopped dead against the tile, a
        // cut edge where a real strip fades down the wall. The fade is the under-cabinet area light below; the strip
        // itself only has to be bright enough to read as the source.
        const ledMat = new THREE.MeshStandardMaterial({ color: 0xcbb079, emissive: 0xffe6b0, emissiveIntensity: 0.55, roughness: 0.9, metalness: 0 });
        const ledMesh = new THREE.Mesh(ledGeo, ledMat);
        ledMesh.name = 'led-strips';
        // A strip of light is not a surface of the drawing: the paint pass hides it there, and hiding it must not mean
        // building it again when the colouring comes back.
        ledMesh.userData.decorative = true;
        ledMesh.castShadow = false;
        ledMesh.receiveShadow = false;
        s.add(ledMesh);
        meshes.current.set('led-strips', ledMesh);
      }
    }
    // The light a strip actually throws. The strip was an emissive line only: it glowed and lit nothing, so the
    // stone under the wall units stayed the same value as the stone in the open - «الرخام تحت الدولاب لسه مش بينوّر».
    // One downward area light per run, under the strip itself, capped at four: a light per strip is the phone's
    // frame rate spent on a line, and four carry the whole kitchen.
    for (const l of underLights.current) s.remove(l);
    underLights.current = [];
    if (spec.lights) {
      // «الليد تحت الخزائن»: the model carries an LED polygon only for a display row and a niche - a plain wall unit
      // has none - so the one light the owner asked for was never in the scene and the splashback under the units sat
      // at 130 where the references sit at 152-172. The strip's own geometry is his to draw; this is only the light
      // it would cast, placed under every wall unit's footprint, and it changes no polygon and no cut list.
      // A light under a wall unit points down: it lit the worktop and the floor by the same amount, so the band
      // gained 7.2 and the floor 10.5 - a worse ratio than without it. The strip's own glow is what he sees; the
      // light it casts belongs aimed at the splashback, not at the floor, and that is not this change.
      const spots = [...ledSpots.map((q) => ({ ...q, own: 3.4 }))]
        .sort((a, b) => (b.maxX - b.minX) * (b.maxY - b.minY) - (a.maxX - a.minX) * (a.maxY - a.minY))
        .slice(0, 6);
      for (const sp of spots) {
        const w = Math.max(0.2, mm(sp.maxX - sp.minX));
        const d = Math.max(0.12, mm(sp.maxY - sp.minY) * 3.6);
        const l = new THREE.RectAreaLight(0xfff0d2, sp.own, w, d);
        l.position.set(mm((sp.minX + sp.maxX) / 2), mm(sp.z0) - 0.004, mm((sp.minY + sp.maxY) / 2));
        l.lookAt(l.position.x, l.position.y - 1, l.position.z);
        s.add(l);
        underLights.current.push(l);
      }
    }
    // the marble slab, extruded from the same polygons the export uses
    for (const slab of worktopSlabs(project)) {
      const key = `worktop-${slab.unitId}`;
      const sig = JSON.stringify([slab.points,slab.holes,slab.z0,slab.z1]);
      let mesh = meshes.current.get(key);
      if (mesh && mesh.userData.sig !== sig) {
        s.remove(mesh);
        mesh.geometry.dispose();
        disposeMaterial(mesh.material as THREE.Material | THREE.Material[]);
        meshes.current.delete(key);
        mesh = undefined;
      }
      if (!mesh) {
        const shape = new THREE.Shape(slab.points.map((p) => new THREE.Vector2(mm(p.x), -mm(p.y))).reverse());
        for (const h of slab.holes ?? []) shape.holes.push(new THREE.Path(h.map(p => new THREE.Vector2(mm(p.x), -mm(p.y))).reverse()));
        // A stone top's edge is eased, never a razor: a 1.5 mm chamfer on the worktop's own edge is what the eye
        // reads as a real slab instead of an extruded polygon.
        // The edge he asked for: «round» eases the nose over 8 mm in four steps, which is what makes the light run
        // along a stone top instead of stopping on a razor line; «square» keeps the 1.5 mm arris a flat-polished
        // top has. Both come off the same number the sheet reads, so the drawing and the render cannot disagree.
        // No bevel: a bevel tapers the top and bottom faces inwards, so two surfaces that should meet leave a wedge
        // between them — and at the free-standing top's corner the wedge went right through and the background showed.
        // A closed prism from z0 to z1 has no such slot, and its height is exactly the stone's thickness: the bevel
        // was also adding twice its own thickness to the slab.
        const geo = new THREE.ExtrudeGeometry(shape, {
          depth: mm(slab.z1 - slab.z0), bevelEnabled: false,
        });
        // Physical, not Standard: the polish below is written as a clear coat, and a Standard material has no
        // clearcoat property at all — so the block that gives a stone top its sheen never ran, and marble came out
        // as a flat board. A coat of its own is what a polished top actually is: a thin glossy layer over the stone.
        // The slab's underside is the unit's top, exactly — the model says the top sits ON the carcass, not above it —
        // so the two faces are coplanar and the depth buffer picks a winner per pixel: a shimmering hairline along the
        // edge. polygonOffset pushes the slab a hair towards the camera in the depth test only. No number in the model
        // moves: the stone is still exactly the thickness he typed, and the carcass is still exactly as tall.
        mesh = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({
          color: colourHex(fin.worktop.colour), roughness: 0.3, metalness: 0.04, map: worktopStone(fin.worktop), clearcoat: 1, clearcoatRoughness: 0.1,
          polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
        }));
        mesh.rotation.x = -Math.PI / 2;
        mesh.position.set(0, mm(slab.z0), 0);
        // The slab was neither casting nor receiving: a stone top with no shadow under its nose and no shadow of the
        // wall unit falling across it reads as a printed board lying on the run.
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.userData.sig = sig;
        s.add(mesh);
        meshes.current.set(key, mesh);
      }
      // The slab wears the stone he picked. It was built with one fixed cream and a stone map, so the worktop
      // colour in the materials tab never reached the 3D: a client could choose black granite and see cream.
      {
        const m = mesh.material as THREE.MeshPhysicalMaterial;
        m.color.setHex(colourHex(fin.worktop.colour));
        m.roughness = fin.gloss.worktop === 'gloss' ? 0.1 : fin.gloss.worktop === 'satin' ? 0.26 : 0.62;
        m.metalness = fin.gloss.worktop === 'gloss' ? 0.08 : 0.03;
        // A stone top is polished: the reflection of the window in it is what separates marble from a white board.
        m.clearcoat = 1;
        m.clearcoatRoughness = fin.gloss.worktop === 'gloss' ? 0.04 : 0.2;
        m.envMapIntensity = 0.7;
        // The stone's own relief and polish, from the CC0 marble set the view already loaded: veins you can see
        // because the light breaks on them, not because a colour was painted in.
        const stoneSet = pbr.current?.stone;
        if (stoneSet) {
          m.normalMap = stoneSet[2] ?? null;
          m.normalScale = new THREE.Vector2(0.45, 0.45);
          m.roughnessMap = stoneSet[1] ?? null;
          m.needsUpdate = true;
        }
        reflect.current.push({ mesh, kind: 'top' });
      }
    }
    // ─── THE PAINT PASS ────────────────────────────────────────────────────────────────────────────────────────
    // Everything below this line is what a display mode decides, and none of it builds, disposes or measures a mesh.
    // It is a function here so that the mode effect at the foot of this component can run it on its own: a switch is
    // this pass and nothing else, which is the whole claim of the mode table, and `__three.presentation().built`
    // either stays where it is across a switch or the claim is false.
    const paintTail = () => {
    // The mode is read here, at the moment the pass runs, never captured: this closure outlives the build it came
    // from, and a switch must paint the mode that is on now.
    const mode = modeRef.current;
    const spec = PRESENTATIONS[mode];
    const drawing = isDrawingMode(mode);
    if (paintedMode.current !== mode) {
      switches.current += 1;
      paintedMode.current = mode;
    }
    // The meshes go back to the finish they were built with before anything is painted over them: the pass that
    // takes the drawing's white away is the pass that has to do it, now that the build no longer runs on a switch.
    unpaint(meshes.current);
    // The tone curve and the room's own background belong to the mode: a sheet is drawn on white paper and nothing
    // in it is filmic, and the lit render is a photograph and is.
    {
      const rr = renderer.current;
      if (rr) {
        rr.toneMapping = spec.tone === 'none' ? THREE.NoToneMapping : THREE.AgXToneMapping;
        // Exposure was tried at three values on the same camera, and it is NOT the lever: measured over the room's own
        // box, 0.5 gave mean 140 / std 45.6, 0.9 gave 157 / 37.7, 1.3 gave 168 / 33.3 - every step up brightens the
        // picture and flattens it. The flatness the owner sees is in the lights and the finishes, not in the curve, so
        // the curve stays where it had the most contrast.
        // `?exp=` overrides it for a measurement run: the exposure is the one number in the lit frame that is worth
        // trying at four values on the same camera, and rebuilding for each is a minute apiece.
        const expTry = (() => { try { return new URLSearchParams(window.location.search).get('exp'); } catch { return null; } })();
        rr.toneMappingExposure = spec.tone === 'none' ? 1 : (expTry ? Number(expTry) : 0.5);
      }
      const ss = scene.current;
      // The room's cream, held below 1: at 1.55 every opening looked out on pure white and the frame read as a
      // burnt hole. A background is a colour, not a light.
      // And it has to be DARKER than the room, or the pale walls and the page are one value and the kitchen has no
      // edge: a warm grey behind the room, the cream kept for the sheet.
      if (ss) ss.background = spec.tone === 'none' ? new THREE.Color(1, 1, 1) : new THREE.Color(0.58, 0.55, 0.5);
    }
    // THE PAINT PASS. One walk over the meshes that are already in the scene, handing each the material and the layer
    // this mode asks for — the drawing's white faces and two line weights, or the colouring's own flat materials. No
    // mesh is created, disposed or measured here, and the outlines are kept in a cache across switches: this is what
    // makes changing the mode free, where it used to clear the map and build the whole kitchen again.
    // The washes of light a drawing does not draw come off FIRST, on the materials the build gave them: the contact
    // shadow, the band at the foot of a wall, the glow under a wall unit, the sky behind a window. They are pictures of
    // light, and on white paper they read as smudges beside lines that are meant to be measured. Hidden by the pass,
    // put back by it — and hidden before the paint pass, because after it every surface wears the drawing's white and
    // a wash can no longer be told from a wall.
    hideDecorations(s, drawing);
    paintStats.current = paintPresentation(meshes.current, mode, { transparent });
    // THE WIREFRAME LAYER. One merged `LineSegments` for the whole room, built when the room changes and never when the
    // mode does: entering `wireframe` after `technical` swaps a material and a flag. The parts' own outlines are taken
    // out of the picture while the merged layer is in it, or every edge would be drawn twice.
    {
      const wantsMerged = mode === 'wireframe' || mode === 'hidden';
      const mats = drawingMaterials();
      if (wantsMerged) {
        const key = `${dataRev.current}|${layoutKey}|${meshes.current.size}`;
        if (!edgeLayer.current || edgeLayer.current.key !== key) {
          if (edgeLayer.current) { s.remove(edgeLayer.current.object); disposeEdgeLayer(edgeLayer.current); }
          edgeLayer.current = wireframeEdges(data, key);
          s.add(edgeLayer.current.object);
        }
        const layer = edgeLayer.current;
        layer.object.material = spec.edges === 'hidden-line' ? mats.mergedHidden : mats.mergedAll;
        layer.object.visible = true;
        for (const [, m] of meshes.current) {
          const own = m.getObjectByName(`${m.name}-edges`);
          if (own) own.visible = false;
        }
      } else if (edgeLayer.current) {
        edgeLayer.current.object.visible = false;
        for (const [, m] of meshes.current) {
          const own = m.getObjectByName(`${m.name}-edges`);
          if (own) own.visible = true;
        }
      }
    }
    // The slab is built with the rest of the room but drawn only when the ceiling's own pass says so, and that pass runs
    // when the camera moves, not when the mode does. A ceiling box created by this pass would come in visible and lay a
    // lid over the colouring — 17.7% of the frame, measured — so it comes in off. «السقف مقفول افتراضي في العرض
    // الهندسي» is the same statement: the drawing decides, and the drawing has no lid.
    for (const b of data.boxes) {
      if (b.kind !== 'ceiling') continue;
      const cm = meshes.current.get(b.id);
      if (cm) cm.visible = false;
    }
    // The vignette drawn on the ceiling is the same statement in another object: it is a plane at ceiling height with a
    // dark gradient, so leaving it on over a room with no slab is a grey lid over the whole colouring. It is turned on
    // by the ceiling's own pass, with the slab it belongs to.
    if (ceilGrad.current) ceilGrad.current.visible = false;
    // The shadow map is 2048² texels and a redraw of every caster, and it is a photograph's shadow: a drawing and a
    // flat colouring are made of unlit materials that cannot receive one. It is switched here, with the mode.
    {
      const rr = renderer.current;
      if (rr) {
        const want = spec.shadow && !noshShadow.current;
        if (rr.shadowMap.enabled !== want) {
          rr.shadowMap.enabled = want;
          rr.shadowMap.needsUpdate = want;
        }
      }
    }
    // Rebuild the room's overall size chains on each mode pass. Removing the old group first prevents stale or duplicate labels when modes change.
    {
      const staleDims = s.getObjectByName('tech-dims');
      if (staleDims) {
        s.remove(staleDims);
        staleDims.traverse((o) => {
          if ((o as THREE.Sprite).isSprite) {
            const sp = o as THREE.Sprite;
            sp.material.map?.dispose();
            sp.material.dispose();
          } else if ((o as THREE.Line).isLine) {
            const ln = o as THREE.Line;
            ln.geometry.dispose();
            (ln.material as THREE.Material).dispose();
          }
        });
      }
    }
    if (mode === 'technical' || mode === 'flat') {
      // The room's overall sizes stay visible in both the engineering drawing and the coloured 3D view.
      const grp = new THREE.Group();
      grp.name = 'tech-dims';
      const bx0 = mm(data.bounds.minX), bx1 = mm(data.bounds.maxX);
      const bz0 = planZ(data.bounds.minY), bz1 = planZ(data.bounds.maxY);
      const zOff = bz1 + 0.5, xOff = bx0 - 0.5;
      const lineMat = new THREE.LineBasicMaterial({ color: 0x111111 });
      const seg = (ax: number, ay: number, az: number, bx: number, by: number, bz: number): void => {
        const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(ax, ay, az), new THREE.Vector3(bx, by, bz)]);
        grp.add(new THREE.Line(g, lineMat));
      };
      seg(bx0, 0.02, zOff, bx1, 0.02, zOff);
      seg(bx0, 0.02, zOff - 0.14, bx0, 0.02, zOff + 0.14);
      seg(bx1, 0.02, zOff - 0.14, bx1, 0.02, zOff + 0.14);
      seg(xOff, 0.02, bz0, xOff, 0.02, bz1);
      seg(xOff - 0.14, 0.02, bz0, xOff + 0.14, 0.02, bz0);
      seg(xOff - 0.14, 0.02, bz1, xOff + 0.14, 0.02, bz1);
      // Keep the number facing the eye so a dimension never has to be read upside down.
      const num = (text: string, x: number, z: number): void => {
        const c = document.createElement('canvas');
        c.width = 256; c.height = 64;
        const g2 = c.getContext('2d');
        if (!g2) return;
        g2.clearRect(0, 0, 256, 64);
        g2.font = 'bold 44px sans-serif';
        g2.textAlign = 'center';
        g2.textBaseline = 'middle';
        g2.lineWidth = 8;
        g2.strokeStyle = '#ffffff';
        g2.strokeText(text, 128, 34);
        g2.fillStyle = '#111111';
        g2.fillText(text, 128, 34);
        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
        sp.position.set(x, 0.22, z);
        sp.scale.set(0.9, 0.225, 1);
        grp.add(sp);
      };
      num(`${Math.round(data.bounds.maxX - data.bounds.minX)}`, (bx0 + bx1) / 2, zOff + 0.18);
      num(`${Math.round(data.bounds.maxY - data.bounds.minY)}`, xOff - 0.2, (bz0 + bz1) / 2);
      s.add(grp);
    }
    if (drawing) {
      // «صفر ظلال»: the ambient band along the foot of every wall is a shadow baked as a gradient, and on the drawing
      // it is a grey smear under a line that is meant to be read with a rule. It comes off with the colour.
      const aoSkirt = s.getObjectByName('ao-skirt');
      if (aoSkirt) aoSkirt.visible = false;
      // A window keeps its glass, but glass on white paper is nothing: a light blue-grey tint is what makes the
      // pane read as a pane in his reference drawing instead of a blank panel in the wall. The two line weights and
      // the outlines themselves are the paint pass's (`three/presentation.ts`), which is where a switch can reach
      // them without rebuilding anything.
      for (const [, m] of meshes.current) {
        if (m.userData.tech !== 'keep') continue;
        const mat = m.material as THREE.MeshPhysicalMaterial;
        if (mat.transparent === true && mat.opacity < 0.5) mat.color.setHex(0xC6D6DE);
      }
    }
    // (د) The merge: in the drawing every part is its own mesh, so a room of flat faces costs one draw call each
    // although three materials cover all of them. The parts stay in `meshes.current` and only what is drawn is
    // merged: the originals leave the scene, and the merged copies carry the same faces in the same place. Measured
    // on five cameras a few degrees apart: 1178 draw calls become 240, the triangles drawn are identical, and the
    // two drawings differ by 453-552 of 182,130 pixels (0.25-0.30%) - a fringe on the joints where two faces lie on
    // the same plane with different materials and the draw order decides the tie. Between one camera and the next
    // the merged drawing changes by FEWER pixels than the unmerged one (38,598 against 38,666 and so on), so it does
    // not shimmer as the camera turns. `?merge=0` draws it the old way on the same build.
    // The merged copies out of the scene first: the parts they stand for have to go back before anything is measured.
    for (const o of techMerged.current) s.remove(o);
    // The parts are taken out of the scene while a merged copy stands for them, so every build puts back exactly
    // those and nothing else: `?merge=0`, the lit view and the next build find the drawing as they left it.
    for (const m of mergeDetached.current) if (m.parent !== s) s.add(m);
    mergeDetached.current = [];
    techMerged.current = [];
    mergeGroups.current = [];
    let mergeOn = true;
    try { mergeOn = new URLSearchParams(window.location.search).get('merge') !== '0'; } catch { mergeOn = true; }
    /**
     * The merged drawing is the same drawing until the room changes, so it is kept and reused: a switch into the
     * drawing used to rebuild it and pay 260 new GL buffers for a picture it had already made. The key is everything
     * the merge reads — the room's framing, the swing, the see-through option, the walls and the slab — plus which
     * parts are visible at this moment, because the merge copies only those.
     */
    /**
     * What the merge copies is the mode's own drawing, not the camera's frame: the group visibility in `draw` decides
     * what is seen, so the copies do not have to be rebuilt when the camera turns. The one thing that must be left out
     * is what the mode itself does not draw — the slab in a drawing, the washes of light — and that is marked on the
     * mesh by the paint pass, so a round trip into the drawing and back finds the same key and pays nothing.
     */
    // Which parts the merge may copy: the ones this frame would draw. A part the culling hid is left out, exactly as
    // it was before the cache — copying it in would make its whole group's visibility false and take the group with it,
    // which is a unit going missing from the drawing.
    const visibilitySig = ((): string => {
      let n = 0;
      let h = 0;
      for (const [id, m] of meshes.current) {
        if (m.visible) continue;
        n += 1;
        for (let i = 0; i < id.length; i += 1) h = (h * 31 + id.charCodeAt(i)) | 0;
      }
      return `${n}:${h}`;
    })();
    // The key is the DRAWING, not the mode's name. `technical` and `wireframe` are the same white surfaces over the same
    // parts and differ only in how the edges are drawn, which the layer decides after this; keying on the mode rebuilt
    // 246 GL buffers every time he pressed either one. Two modes that paint the same surfaces share the copies.
    const mergeKey = drawing && mergeOn
      ? `${spec.surfaces}|${layoutKey}|${swing}|${transparent ? 1 : 0}|${showWalls ? 1 : 0}|${showCeiling ? 1 : 0}|${visibilitySig}`
      : '';
    if (mergeCache.current && mergeCache.current.key !== mergeKey && mergeKey !== '') {
      // A different room or a different option: the old copies are geometry nobody will draw again.
      for (const o of mergeCache.current.objects) o.traverse((x) => { const g = (x as THREE.Mesh).geometry; if (g) g.dispose(); });
      mergeCache.current = null;
    }
    if (mergeKey && mergeCache.current) {
      // A hit: the copies go back into the scene and their parts come back out, exactly as the build left them.
      for (const o of mergeCache.current.objects) s.add(o);
      for (const g of mergeCache.current.groups) {
        g.merged = true;
        for (const m of g.members) { s.remove(m); mergeDetached.current.push(m); }
        mergeGroups.current.push(g);
      }
      techMerged.current = mergeCache.current.objects;
    } else if (drawing && mergeOn) {
      try {
      const { solid, door } = drawingMaterials();
      let edgeMat: THREE.LineBasicMaterial | null = null;
      for (const [, m] of meshes.current) {
        const e = m.getObjectByName(`${m.name}-edges`) as THREE.LineSegments | undefined;
        if (e) { edgeMat = e.material as THREE.LineBasicMaterial; break; }
      }
      s.updateMatrixWorld(true);
      // ExtrudeGeometry is non-indexed and BoxGeometry is indexed; mergeGeometries will not mix the two, so every
      // copy is flattened first and the merge sees one shape of data.
      const flat = (g: THREE.BufferGeometry): THREE.BufferGeometry => (g.index ? g.toNonIndexed() : g.clone());
      // The drawing's own merge, not `mergeGeometries`: that one is the LED strips' helper - it copies position and
      // normal only, disposes its inputs, and throws on a geometry with no normal, which every EdgesGeometry is.
      // The drawing is drawn with MeshBasicMaterial and LineBasicMaterial, so position is all either of them reads.
      const joinParts = (list: THREE.BufferGeometry[]): THREE.BufferGeometry | null => {
        let n = 0;
        for (const g of list) {
          const p = g.attributes.position as THREE.BufferAttribute | undefined;
          if (!p) return null;
          n += p.count;
        }
        const pos = new Float32Array(n * 3);
        let o = 0;
        for (const g of list) {
          const p = g.attributes.position as THREE.BufferAttribute;
          pos.set(p.array as Float32Array, o);
          o += p.count * 3;
        }
        const out = new THREE.BufferGeometry();
        out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        return out;
      };
      // One group per thing the culling can decide about: a wall by its id, a unit by its unit id, and anything else
      // keeps its own mesh - those are hidden by name, and a group cannot follow a decision made per name.
      const groups = new Map<string, { mat: THREE.Material; list: Array<{ m: THREE.Mesh; g: THREE.BufferGeometry }>; lines: THREE.BufferGeometry[] }>();
      const skips: Record<string, number> = {};
      const skip = (why: string): void => { skips[why] = (skips[why] ?? 0) + 1; };
      mergeSkips.current = skips;
      for (const [, m] of meshes.current) {
        if (!m.visible) { skip(`invisible:${m.userData.tech ?? 'solid'}`); continue; }
        if (m.userData.tech === 'keep') { skip('keep'); continue; }
        if (m.userData.tech === 'hide') { skip('hide'); continue; }
        // A mesh with no positions is not a surface: a line or a point object would take the whole drawing down.
        const gm = m.geometry as THREE.BufferGeometry | undefined;
        if (!gm?.attributes?.position) { skip('no-positions'); continue; }
        const mat = m.material as THREE.Material;
        // A ghost carcass keeps its own mesh: transparent objects are sorted one against the other, and a single
        // merged transparent mesh sorts as one thing, which puts a shelf behind a door in front of it.
        if (mat !== solid && mat !== door) { skip('other-material'); continue; }
        const uid = m.userData.unitId as string | undefined;
        // A unit is one thing to the eye and one thing to the culling, so it is one group. Keying a part before its
        // unit is what made every group a group of one: measured at 252 groups of 1 part and 283 draw calls for a
        // drawing that fits in a couple of dozen. A wall's own decision still comes first - a wall is never a unit -
        // and the box cull is what a part keeps when it belongs to no unit.
        const key = wallCull.current.has(m.name) ? `w:${m.name}`
          : uid ? `u:${uid}`
            : boxCull.current.has(m.name) ? `b:${m.name}`
              : null;
        if (!key) { skip('no-cull-key'); continue; }
        const g = flat(m.geometry as THREE.BufferGeometry);
        g.applyMatrix4(m.matrixWorld);
        const gk = `${key}|${mat === door ? 'door' : 'solid'}`;
        const slot = groups.get(gk) ?? { mat, list: [], lines: [] as THREE.BufferGeometry[] };
        slot.list.push({ m, g });
        groups.set(gk, slot);
        const e = m.getObjectByName(`${m.name}-edges`) as THREE.LineSegments | undefined;
        if (e) {
          const lg = flat(e.geometry as THREE.BufferGeometry);
          lg.applyMatrix4(e.matrixWorld);
          slot.lines.push(lg);
        }
      }
      for (const [, { mat, list, lines }] of groups) {
        let merged: THREE.BufferGeometry | null = null;
        try { merged = joinParts(list.map((x) => x.g)); } catch { merged = null; }
        if (!merged) console.error('merge null');
        list.forEach((x) => x.g.dispose());
        // A null merge means the attributes disagreed: that group stays as it was, one mesh each, rather than a
        // hole in the drawing.
        if (!merged) continue;
        merged.computeBoundingSphere();
        // A polygonOffset on the merged faces was tried here and measured: it made the difference ten times worse
        // (495 -> 6879 pixels), because pushing a face back lets the lines that belong behind it come through. The
        // tie is not solved by moving the surface; it is left alone until there is a fix that measures zero.
        const one = new THREE.Mesh(merged, mat);
        one.name = 'tech-merged';
        s.add(one);
        techMerged.current.push(one);
        mergeGroups.current.push({ obj: one, members: list.map((x) => x.m), merged: true });
        // Out of the scene, not merely invisible: the culling in `draw` writes `visible` on these very meshes, so
        // their flag has to stay true to what the rules say. A part that is not in the scene cannot be drawn twice.
        for (const x of list) { s.remove(x.m); mergeDetached.current.push(x.m); }
        if (lines.length && edgeMat) {
          const lg = joinParts(lines);
          lines.forEach((g) => g.dispose());
          if (lg) {
            const seg = new THREE.LineSegments(lg, edgeMat);
            seg.name = 'tech-merged-edges';
            s.add(seg);
            techMerged.current.push(seg);
            mergeGroups.current.push({ obj: seg, members: list.map((x) => x.m), merged: true });
          }
        }
      }
        // Kept for the next switch into the drawing, out of the scene and out of nobody's way.
        mergeCache.current = { key: mergeKey, objects: techMerged.current.slice(), groups: mergeGroups.current.slice() };
      } catch (e) { console.error('merge threw', (e as Error).stack); }
    }
    // Keep the sheet's own frame for the PDF. Captured here, after the drawing is complete, and only when the paper
    // view is the one on screen.
    // The selection outline: one box round everything the picked unit is made of. A sink base has no single mesh
    // of its own — it is drawn from its parts — so the box is the union of every mesh that carries its unit id.
    if (outline.current) {
      s.remove(outline.current);
      outline.current.geometry.dispose();
      disposeMaterial(outline.current.material as THREE.Material | THREE.Material[]);
      outline.current = null;
    }
    if (label.current) {
      s.remove(label.current);
      const m = label.current.material as THREE.SpriteMaterial;
      m.map?.dispose();
      m.dispose();
      label.current = null;
    }
    let sizeText: { w: number; d: number; h: number } | null = null;
    if (selected) {
      const box3 = new THREE.Box3();
      let any = false;
      // The box is the unit's own footprint and height, from the model. The union of its meshes was not the unit:
      // it carried the worktop and the plinth, so the box round a 900x600x850 cooker measured 620x900x946 and the
      // size card beside it disagreed with the box it sat on.
      const unit = project.units.find((u) => u.id === selected);
      const pts = unit ? unitFootprint(project.room, unit) : [];
      if (unit && pts.length) {
        for (const q of pts) {
          box3.expandByPoint(new THREE.Vector3(mm(q.x), mm(unit.elevation), planZ(q.y)));
          box3.expandByPoint(new THREE.Vector3(mm(q.x), mm(unit.elevation + unit.height), planZ(q.y)));
        }
        any = true;
      }
      if (!any) {
        for (const mesh of meshes.current.values()) {
          if (mesh.userData.unitId !== selected) continue;
          box3.expandByObject(mesh);
          any = true;
        }
      }
      if (any) {
        const helper = new THREE.Box3Helper(box3, new THREE.Color(0x2f6fd0));
        const hm = helper.material as THREE.LineBasicMaterial;
        hm.depthTest = false;
        helper.renderOrder = 9;
        s.add(helper);
        outline.current = helper as unknown as THREE.LineSegments;
        // The numbers are the model's own, the same ones the plan and the sheet print. The outline follows what is
        // drawn, which includes the worktop and the plinth, so reading the size off the box would overstate it.
        const centre = box3.getCenter(new THREE.Vector3());
        const size = unit ? unitSizeMm(unit) : null;
        if (size) sizeText = { w: size.w, d: size.d, h: size.h };
        const tag = unitLabel(unit?.name ?? '', size ? `${size.w}×${size.d}×${size.h} مم` : '');
        tag.position.set(centre.x, box3.max.y + 0.22, centre.z);
        s.add(tag);
        label.current = tag;
      }
    }
    // The dark backing behind the fronts is not built here. Three attempts, all reverted: per-unit panels showed as
    // dark stripes between units; grouping by the units' back plane merged the wall run with the base run; and
    // grouping by the model's own `wall` + layer draws the run's bounding box, which spans the window and covers it.
    // A run is a run of CONTIGUOUS units, and a panel behind it has to be cut by the openings the wall has - neither
    // of which this loop knows. The cleaner fix is main's: the carcass itself needs a front face behind its doors, so
    // a joint shows a carcass and not the room's background.
    onSize?.(sizeText);
    // The shadow map is not updated every frame (autoUpdate is off), so it has to be asked for once the room is
    // built. Without this the live view kept a map from before the meshes existed: everything sat in shadow and the
    // floor went near black, while the still - which forces its own update - came out light. That difference
    // between the phone's picture and the saved picture is this line.
    // A window reflects the room it stands in. The pane had a studio environment and nothing else, so it came out a
    // flat pale rectangle with no kitchen in it — the one detail that says "render" before anything else does. A cube
    // camera standing at the window renders the room once, when the room changes, into a small cube map, and that
    // becomes the glass's environment. The panes are hidden for that one render: a mirror in front of the mirror.
    const _cubeStart = performance.now();
    (timings.current as any).preCube = _cubeStart - timings.current.t0;
    const rr0 = renderer.current;
    if (rr0 && !technical) {
      const win = data.boxes
        .filter((b) => b.kind === 'opening' && !isDoorway(b))
        .sort((a, b) => (b.max.x - b.min.x) * (b.max.z - b.min.z) - (a.max.x - a.min.x) * (a.max.z - a.min.z))[0];
      const panes = [...meshes.current.values()].filter((m) => m.userData.tech === 'keep');
      if (win && panes.length) {
        const rt = cubeRT.current ?? (cubeRT.current = new THREE.WebGLCubeRenderTarget(256, {
          generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter,
        }));
        const cam = cubeCam.current ?? (cubeCam.current = new THREE.CubeCamera(0.05, 40, rt));
        // Inside the room, 250 mm off the opening: in the opening itself the camera sees half a sky and the pane
        // reflects the outside of the building.
        const cx = (win.min.x + win.max.x) / 2, cy = (win.min.y + win.max.y) / 2;
        const vx = roomMid.x - cx, vy = roomMid.y - cy;
        const len = Math.hypot(vx, vy) || 1;
        cam.position.set(
          mm(cx) + mm(vx / len) * 0.25,
          mm((win.min.z + win.max.z) / 2),
          planZ(cy) + planZ(vy / len) * 0.25,
        );
        for (const p of panes) p.visible = false;
        // A surface that reflects the room must not be in the room while the room is being rendered: with the coat
        // on the floor, the tops and the leaves, the cube fed on its own reflection and the counter came out a
        // blue speckled sheet instead of marble. Hidden for the one render, exactly like the panes.
        const mirroredOut = reflect.current.map((r) => r.mesh);
        for (const m of mirroredOut) m.visible = false;
        cam.update(rr0, s);
        for (const m of mirroredOut) m.visible = true;
        for (const p of panes) p.visible = true;
        // The glass and the hob share the room's own reflection: a hob reflecting a studio reads as plastic.
        const mirrored = [...panes];
        for (const p of mirrored) {
          const mat = p.material as THREE.MeshPhysicalMaterial;
          mat.envMap = rt.texture;
          mat.envMapIntensity = 0.6;
          mat.needsUpdate = true;
        }
        // The window lies across the room, not only across itself: a door, a floor tile and a polished top all carry
        // it. Without this the coat on a leaf had nothing to reflect and every front stayed a flat fill.
        for (const r of reflect.current) {
          const mats = Array.isArray(r.mesh.material) ? r.mesh.material : [r.mesh.material];
          for (const one of mats) {
            const pm2 = one as THREE.MeshPhysicalMaterial;
            if (!('envMap' in pm2)) continue;
            pm2.envMap = rt.texture;
            // This pass runs after the build and writes over whatever the worktop branch set: a worktop asked for
            // 0.7 and the finished material read 0.35, which is why raising it changed no pixel. Each kind has its
            // own number here, because this is the last word.
            pm2.envMapIntensity = r.kind === 'front' ? 0.7 : r.kind === 'floor' ? 0.3 : r.kind === 'top' ? 1.5 : 0.35;
            pm2.needsUpdate = true;
          }
        }
      }
    }
    (timings.current as any).cube = performance.now() - _cubeStart;
    const rr = renderer.current;
    if (rr) rr.shadowMap.needsUpdate = true;
    draw();
    // eslint-disable-next-line react-hooks/exhaustive-deps
    // `mode` used to be in this list and is used nowhere in the body: every mode switch re-ran the whole scene effect
    // for nothing, and its tail calls `draw()` a second time after the paint pass has already drawn. Measured over six
    // switches, three meshes that the drawing had hidden were visible afterwards (`splash-0`, `splash-trim-0-0`,
    // `led-strips`); this is the one line that made a display switch touch the scene at all.
  // `mode` is in this list because the paint pass lives in this effect: without it, pressing «ملوّن» changed the
  // state, changed `mode`, and nothing ever ran the pass that reads it - the button lit up blue and the picture did
  // not change by a pixel (owner, 31 Dec). The switch costs a rebuild of the room's meshes rather than the free
  // re-material the mode table is built for; the merge cache is kept, so switching between two drawing modes still
  // reuses the merged copies. Making the switch free again means lifting the paint pass out of the build, and that is
  // the next step, not this one.
    };
    modePaint.current = paintTail;
    paintTail();
  // `spec.lights` rather than `mode`: the only thing in the build that the mode decides is whether the strips get
  // their own lights, and a switch between two modes that both have none must not run the build at all.
  }, [data, showCeiling, showWalls, selected, project, preset, swing, transparent, spec.lights, showNumbers]);

  /**
   * A mode switch: the paint pass over the meshes that are already there. No build, no dispose, no new geometry — the
   * number `__three.presentation().built` is what says so, and it must not move across a switch.
   */
  useEffect(() => {
    if (paintFirst.current) { paintFirst.current = false; return; }
    modePaint.current?.();
  }, [mode]);

  // the tape line: the same two points as the plan, on the floor
  useEffect(() => {
    const line = tape.current;
    if (!line) return;
    if (!measure) { line.visible = false; draw(); return; }
    const pos = line.geometry.getAttribute('position') as THREE.BufferAttribute;
    pos.setXYZ(0, mm(measure.a.x), 0.02, planZ(measure.a.y));
    pos.setXYZ(1, mm(measure.b.x), 0.02, planZ(measure.b.y));
    pos.needsUpdate = true;
    line.geometry.computeBoundingSphere();
    line.visible = true;
    draw();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [measure?.a.x, measure?.a.y, measure?.b.x, measure?.b.y, data]);

  // camera presets and the first framing
  useEffect(() => {
    timings.current.scene = performance.now() - timings.current.t0;
    const o = orbit.current;
    const b = data.bounds;
    const cx = mm((b.minX + b.maxX) / 2);
    const cz = planZ((b.minY + b.maxY) / 2);
    const span = Math.max(mm(b.maxX - b.minX), mm(b.maxY - b.minY));
    // Every preset is an explicit camera position and look-at point, both in metres, so the
    // framing is the same on a phone and on a tablet and does not depend on the room's aspect.
    const look = (px: number, py: number, pz: number, tx: number, ty: number, tz: number): void => {
      const dx = px - tx, dy = py - ty, dz = pz - tz;
      o.target.set(tx, ty, tz);
      o.radius = Math.hypot(dx, dy, dz);
      o.phi = Math.acos(Math.max(-1, Math.min(1, dy / o.radius)));
      o.theta = Math.atan2(dz, dx);
    };
    // Every preset used to be an absolute distance in metres, so how much of the frame the kitchen filled
    // depended on the viewport's shape: the same room was framed on a 390x844 phone and lost in white space on a
    // 360x800 one, which is what he saw on his own phone. The distance is now derived from the room's own size
    // and the lens actually in use, so the room fills the frame at any aspect ratio.
    const fovV = () => (((camera.current?.fov ?? 60) * Math.PI) / 180);
    // The horizontal field is the VERTICAL one and the screen's own aspect, not a 64-degree constant typed beside it.
    // On his phone (390x467, fov 60) the real horizontal field is 51.4 degrees; the presets framed the room for 64 and
    // stood too close, which is a kitchen overflowing the frame and a corner filling the screen. A number used by both
    // the check and the drawing has to be one number, and it has to come from the view.
    const fovH = 2 * Math.atan(Math.tan(fovV() / 2) * Math.max(0.2, camera.current?.aspect ?? 1));
    const fill = (targetY: number, topY: number): number => {
      const minZ = Math.min(planZ(b.minY), planZ(b.maxY));
      const maxZ = Math.max(planZ(b.minY), planZ(b.maxY));
      const cam = camera.current;
      return cameraFitRadius(
        { minX: mm(b.minX), maxX: mm(b.maxX), minY: 0, maxY: topY, minZ, maxZ },
        { x: o.target.x, y: targetY, z: o.target.z },
        o.theta,
        o.phi,
        cam?.fov ?? 60,
        cam?.aspect ?? 1,
        0.05,
      );
    };
    const half = span / 2;
    // Where the kitchen actually is, so a preset always looks AT the units instead of guessing
    // which walls carry them. Falls back to the room centre when there are no units yet.
    const centres = [
      ...data.boxes.filter((b) => b.kind === 'unit' || b.kind === 'corner')
        .map((b) => ({ x: mm((b.min.x + b.max.x) / 2), z: planZ((b.min.y + b.max.y) / 2) })),
      ...data.polygons.map((poly) => {
        const xs = poly.points.map((p) => mm(p.x));
        const ys = poly.points.map((p) => mm(p.y));
        return { x: (Math.min(...xs) + Math.max(...xs)) / 2, z: (Math.min(...ys) + Math.max(...ys)) / 2 };
      }),
    ];
    const kc = centres.length
      ? { x: centres.reduce((a, c) => a + c.x, 0) / centres.length, z: centres.reduce((a, c) => a + c.z, 0) / centres.length }
      : { x: cx, z: cz };
    let ux = cx - kc.x, uz = cz - kc.z;
    const ul = Math.hypot(ux, uz);
    if (ul < 0.15) { ux = 1; uz = 0; } else { ux /= ul; uz /= ul; }

    // «من فوق» is a dollhouse view, not a straight-down one: from directly overhead the fronts are edge-on,
    // so the room reads as grey blocks with no finishes and no unit divisions. From about 58 degrees the
    // worktops, the fronts and the base/wall/tall distinction are all visible, which is what he looks for.
    // Shot from the wall-2 side looking back at wall 0, which is the plan's own orientation: wall 0 at the
    // top of the screen, wall 2 at the bottom, wall 3 on the left and wall 1 on the right. From the other
    // side the whole room read 180 degrees from the plan.
    // Steepened from 1.8/0.8: at that angle the near runs were seen almost edge-on, so their worktops read as
    // a sliver and the run looked like bare brown boxes — he read that as "no worktop on two walls". At
    // 2.3/0.55 every counter top reads as a band on all four runs and the fronts are still visible.
    // Where the camera may stand in the corner view, from the units' own bearings around the room centre.
    azClamp.current = azimuthArc(
      data.boxes.filter((b) => b.kind === 'unit' || b.kind === 'corner')
        .map((b) => ({ x: mm((b.min.x + b.max.x) / 2), z: planZ((b.min.y + b.max.y) / 2) })),
      { x: cx, z: cz },
    );
    if (preset === 'top') look(cx, half * 2.3, cz + half * 0.55, cx, 0, cz);
    else if (preset === 'eye') {
      // Stand in the corner of the room farthest from the kitchen and look at it, eye height.
      const corners: Array<{ x: number; z: number }> = [
        { x: mm(b.minX) + 0.7, z: planZ(b.minY) + 0.7 }, { x: mm(b.maxX) - 0.7, z: planZ(b.minY) + 0.7 },
        { x: mm(b.minX) + 0.7, z: planZ(b.maxY) - 0.7 }, { x: mm(b.maxX) - 0.7, z: planZ(b.maxY) - 0.7 },
      ];
      let far = corners[0] as { x: number; z: number };
      for (const c of corners) {
        if (Math.hypot(c.x - kc.x, c.z - kc.z) > Math.hypot(far.x - kc.x, far.z - kc.z)) far = c;
      }
      // Pulled back to the room's own bounds and aimed at the middle of the run: standing 0.7 m off the
      // corner put the near end of the run in the lens and left half the frame as empty floor.
      // Stand on the line from the kitchen's centre to the farthest corner, far enough back that the whole run
      // is in frame, but never outside the room: from outside, the near wall is culled and the room reads as a
      // stage set. The distance comes from the room's own diagonal.
      // The default view exists to show the kitchen, so the kitchen fills the frame: stand on the line from the
      // run's centre toward the farthest corner, close enough that the run spans the width, low enough to see
      // under the wall units, and aim at the middle of the run. The lens is wide because a phone is narrow.
      const dx = far.x - kc.x, dz = far.z - kc.z;
      const len = Math.hypot(dx, dz) || 1;
      const roomDiag = Math.hypot(mm(b.maxX - b.minX), mm(b.maxY - b.minY));
      const dist = Math.max(1.8, Math.min(len * 0.95, roomDiag * 0.45));
      const camX = kc.x + (dx / len) * dist, camZ = kc.z + (dz / len) * dist;
      const inset = 0.35;
      const clampX = Math.min(Math.max(camX, mm(b.minX) + inset), mm(b.maxX) - inset);
      const clampZ = Math.min(Math.max(camZ, planZ(b.minY) + inset), planZ(b.maxY) - inset);
      look(clampX, 1.55, clampZ, kc.x, 1.2, kc.z);
    }
    else if (preset === 'paper') {
      // The sheet's engineering page. One drawing of the WHOLE room, from 35 degrees above the horizon, far enough
      // out that no wall and no unit is cut by the edge of the page: a page that crops a wall at the margin reads as
      // a photograph of a corner, and a corner is not a drawing of a room. Nothing in this preset follows the
      // kitchen — the page is of the room — so the target is the room's own centre and the distance fits its own box
      // including the ceiling, which is why the camera stands well back and looks at the middle of the walls.
      const room = project.room.length
        ? {
          minX: mm(Math.min(...project.room.map((q) => q.x))), maxX: mm(Math.max(...project.room.map((q) => q.x))),
          minZ: planZ(Math.min(...project.room.map((q) => q.y))), maxZ: planZ(Math.max(...project.room.map((q) => q.y))),
        }
        : { minX: mm(b.minX), maxX: mm(b.maxX), minZ: planZ(b.minY), maxZ: planZ(b.maxY) };
      const topY = mm(project.ceilingHeight);
      const tx = (room.minX + room.maxX) / 2;
      const tz = (room.minZ + room.maxZ) / 2;
      const ty = topY * 0.45;
      // The room's own box, corner to corner, around that target: anything inside it is inside the frame.
      const rBox = Math.hypot((room.maxX - room.minX) / 2, (room.maxZ - room.minZ) / 2, topY * 0.55);
      const need = (rBox / Math.sin(Math.min(fovH, fovV()) / 2)) * 1.06;
      // `?elev=` is a measurement knob: the opening view's elevation is the one number that decides how the room's
      // projection sits in a portrait frame.
      const elevDeg = (() => { try { const v = new URLSearchParams(window.location.search).get('elev'); return v ? Number(v) : 35; } catch { return 35; } })();
      const elev = (Math.max(10, Math.min(80, elevDeg)) * Math.PI) / 180;
      o.target.set(tx, ty, tz);
      o.radius = need;
      o.phi = Math.PI / 2 - elev;
      // From the side the kitchen is not on: the kitchen's own centre is what the page must look across, so the
      // camera stands on the far side of the room from it.
      o.theta = Math.atan2(uz, ux);
    }
    else if (preset === 'corner') {
      // Standing in the room, at eye height, on the floor point no unit occupies. It used to stand above the wall
      // tops — 2.92 m in a 2.7 m room — because from inside the near wall hid the kitchen; the ceiling came off with
      // it and the room floated in a cream void, 42% of the default frame with no geometry under it. Every wall is
      // one-sided and drawn for the inside, so from outside the room none of them is drawn at all.
      // Inside the room's far corner, 0.35 m off each wall, at 1.95 m - below a 2.7 m ceiling - looking at the middle
      // of the work wall at 1.0 m. A "corner" view is an overview of the kitchen from a corner of the room, not a
      // view from the doorway: at eye height outside it the room had no walls drawn at all.
      const inset = 0.35;
      const px = Math.min(Math.max(cx + ux * half * 2.2, mm(b.minX) + inset), mm(b.maxX) - inset);
      const pz = Math.min(Math.max(cz + uz * half * 2.2, planZ(b.minY) + inset), planZ(b.maxY) - inset);
      const eyeY = Math.min(1.95, mm(project.ceilingHeight) - 0.35);
      look(px, eyeY, pz, kc.x, 1.0, kc.z);
    }
    else {
      // "in front of wall N": stand inside the room facing that wall.
      const w = Number(preset.slice(5)) || 0;
      const f = wallFrames(project.room)[w];
      if (!f) look(cx + ux * half * 2.0, half * 2.0, cz + uz * half * 2.0, cx, 0.9, cz);
      else {
        const mx = mm(f.a.x + (f.u.x * f.length) / 2);
        const mz = planZ(f.a.y + (f.u.y * f.length) / 2);
        // n is a unit vector, not a length: never run it through mm(). -n points into the room.
        // Standing "half the room" back put the camera inside the run on the opposite wall, so the whole view was
        // the inside of a cabinet. The camera now stands 55% of the room's own depth from the wall it faces, and
        // never further than 2.6 m, which keeps it on the floor for any room shape.
        const spanX = mm(data.bounds.maxX - data.bounds.minX);
        const spanZ = mm(data.bounds.maxY - data.bounds.minY);
        const depthToFar = Math.abs(f.n.x) * spanX + Math.abs(f.n.y) * spanZ;
        // Far enough back that the whole wall fits the 64-degree horizontal field, and never past the room.
        const fitBack = (mm(f.length) / 2) / Math.tan((32 * Math.PI) / 180) * 1.12;
        // Never back into the run on the opposite wall: at 90% of the room the camera stood inside a tall unit and the
        // frame was one grey block. Keep a clear metre between the camera and the wall behind it.
        const roomBack = Math.max(1.2, depthToFar - 1.0);
        const back = technical ? Math.max(fitBack, roomBack * 1.35) : Math.max(1.2, Math.min(fitBack, roomBack));
        // f.n points INTO the room (the wall boxes are built from the boundary to boundary - n*t), so standing
        // back means moving along +n. Moving along -n put the camera outside the room: that is why the wall view
        // was a cropped, angled mess with the background showing through half the frame.
        // Centred on the wall's own middle height: aiming at the counter left the top of the wall out of frame and
        // the background showing above it.
        const midH = mm(project.ceilingHeight) / 2;
        // «لقطة قبل حيطة» فيها وحدة عالية (تلاجة ١٫٨م) في أوضة ٣م: من ٢م مسافة الكادر بيشيل ٢٫٧٥م بس، فالوحدة
        // بتملا الصورة. الحيطة بتاخد عدسة أوسع شوية — لسه مش عين سمكة، بس الكادر بيشيل الحيطة كلها.
        if (camera.current) {
          // A line drawing is an elevation, not a photograph: the wide lens that keeps a room in frame bends the
          // wall's straight lines. The technical view takes a narrow one and stands outside, and the near wall is
          // cut away for it — the same cut the corner view uses.
          const wide = technical ? 26 : Math.min(100, fovFor(camera.current.aspect) * 1.25);
          if (camera.current.fov !== wide) { camera.current.fov = wide; camera.current.updateProjectionMatrix(); }
        }
        look(mx + f.n.x * back, midH, mz + f.n.y * back, mx, midH, mz);
        // A wall view frames the wall, not the room: fit the wall's own length and height to the lens.
        const needW = (mm(f.length) / 2) / Math.tan(fovH / 2);
        const needH = (midH) / Math.tan(fovV() / 2);
        // Never so far back that the camera leaves the room: from outside, the near wall is culled and the frame
        // fills with the back of the wall instead of the kitchen.
        // The cap is what keeps a photograph inside the room. An elevation stands outside it on purpose, and capping
        // the technical view at the room's depth put a half-metre of a 2.1 m wall in the frame.
        o.radius = technical
          ? Math.max(needW, needH) * 1.06
          : Math.min(Math.max(needW, needH) * 1.06, roomBack);
        // «اللقطة المايلة»: a straight-on wall shot puts a tall unit dead centre and reads as a sketch. With
        // ?wall34=1 the same wall is taken three-quarter, so its side and the run beside it are in the frame.
        try {
          if (new URLSearchParams(window.location.search).get('wall34') === '1') {
            o.theta += 0.42;
            o.phi = Math.max(0.55, o.phi - 0.05);
          }
        } catch { /* no URL in this context */ }
      }
    }
    // Only the views that stand outside the room may be re-framed by distance: the eye preset stands inside it,
    // and pushing it back moved the camera through the wall and turned the interior into a dollhouse.
    if (preset === 'top') {
      o.radius = fill(o.target.y, mm(project.ceilingHeight));
    }
    // «مساحة ميتة فوق وتحت»: a preset's distance is computed for a landscape-ish frame, and on a 360x659 canvas the
    // kitchen came out as a band across the middle with grey above and below it. On a portrait frame the same room
    // stands 15% closer and uses the height; the wall clamp still keeps the eye out of what it would walk into.
    if (preset !== 'top' && (camera.current?.aspect ?? 1) < 1) o.radius *= 0.85;
    // The ceiling is decided here, once the camera stands where this preset puts it. The boxes were built before the
    // camera moved, so a preset that lifts the eye above the ceiling would otherwise keep the slab the rule hides.
    const ceilOn = ceilingVisible({
      showCeiling, preset, cameraY: camera.current?.position.y, ceilingHeight: mm(project.ceilingHeight),
    });
    for (const b of data.boxes) {
      if (b.kind !== 'ceiling') continue;
      const cm = meshes.current.get(b.id);
      if (cm) cm.visible = ceilOn;
    }
    draw();
    (window as unknown as Record<string, unknown>).__three = {
      orbit: { ...o }, bounds: data.bounds, camera: camera.current?.position.toArray(),
      /** How many units the view is drawing right now, and how many it knows about. The cull hides meshes; this is the
       * count that says whether it ever puts them back, which is the whole of «في وحدات ممسحة». */
      timings: () => ({ ...timings.current }),
      /**
       * The display mode, and what a switch into it cost. «التبديل ما يعيدش بناء الميشات» is this number or it is an
       * opinion: `meshes` and `built` must be identical either side of a switch, and `switches` counts the switches
       * themselves so a run that never switched cannot pass by standing still.
       */
      /**
       * The camera as it stands RIGHT NOW, not as it stood at the last preset.
       *
       * The diagnostics above are written in the camera pass, so a drag or a pinch left them reading the state from
       * before the gesture - which is how a working orbit was once measured as broken. These read the live objects.
       */
      cameraNow: () => {
        const c = camera.current;
        if (!c) return null;
        const o = orbit.current;
        const minX = mm(data.bounds.minX), maxX = mm(data.bounds.maxX);
        const minZ = planZ(data.bounds.minY), maxZ = planZ(data.bounds.maxY);
        const top = mm(project.ceilingHeight ?? 2400);
        const p = c.position;
        const insideXZ = p.x > minX && p.x < maxX && p.z > minZ && p.z < maxZ;
        const insideY = p.y > 0 && p.y < top;
        // How far the eye is from the nearest wall plane, in metres: under the near plane is a wall cut open.
        // Distance to the room's own box: positive when the eye is outside it, negative when it is inside.
        const dx = Math.max(minX - p.x, 0, p.x - maxX);
        const dz = Math.max(minZ - p.z, 0, p.z - maxZ);
        const dy = Math.max(-p.y, 0, p.y - top);
        const gap = (dx || dz || dy) ? Math.hypot(dx, dy, dz) : -Math.min(p.x - minX, maxX - p.x, p.z - minZ, maxZ - p.z, p.y, top - p.y);
        return {
          position: [p.x, p.y, p.z].map((n) => Math.round(n * 1000) / 1000),
          // The distance the eye is actually standing at, not the one he asked for: the wall clamp is between them.
          radius: Math.round(p.distanceTo(o.target) * 1000) / 1000,
          wantedRadius: Math.round(o.radius * 1000) / 1000,
          theta: Math.round(o.theta * 1000) / 1000,
          phi: Math.round(o.phi * 1000) / 1000,
          near: c.near,
          target: [o.target.x, o.target.y, o.target.z].map((n) => Math.round(n * 1000) / 1000),
          insideRoom: insideXZ && insideY,
          gapToWall: Math.round(gap * 1000) / 1000,
          clippedByNear: gap >= 0 && gap < c.near,
        };
      },
      /**
       * What the last `n` frames cost: the median of the whole `draw()` call, the median of the `render` inside it, and
       * what a frame hands the driver. `total - render` is the view's own bookkeeping (culls, chip test, merge groups),
       * which is the part that a cheaper frame can remove without touching the picture.
       */
      cost: (n = 16) => {
        const f = FRAME_COST.slice(-Math.max(1, n));
        if (!f.length) return null;
        const med = (a: number[]): number => { const b = [...a].sort((x, y) => x - y); return Math.round((b[b.length >> 1] ?? 0) * 10) / 10; };
        return {
          frames: f.length,
          medianTotalMs: med(f.map((x) => x.total)),
          medianRenderMs: med(f.map((x) => x.render)),
          medianBookkeepingMs: med(f.map((x) => x.total - x.render)),
          lastCalls: f[f.length - 1]!.calls,
          lastTris: f[f.length - 1]!.tris,
        };
      },
      /**
       * The nearest visible solid to the eye, in metres, and which one it is. The near plane is 0.05 m: when this is
       * under it, the frame is drawing the inside of a wall or a cabinet that the camera has walked into. The room's
       * own box says whether the eye is inside the room; this says whether it is inside a THING, which is what he sees.
       */
      /**
       * How much of the frame the room's own eight corners take, in NDC: 1 is the edge of the canvas. A pixel scan of a
       * screenshot cannot answer this - the mode bar and the zoom buttons are in the same frame - and it is the same
       * question the fit asks, so it is answered with the same projection.
       */
      frame: () => {
        const c = camera.current;
        if (!c) return null;
        const b2 = data.bounds;
        const xs = [mm(b2.minX), mm(b2.maxX)];
        const ys = [0, mm(project.ceilingHeight)];
        const zs = [planZ(b2.minY), planZ(b2.maxY)];
        const v = new THREE.Vector3();
        let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
        for (const x of xs) for (const y of ys) for (const z of zs) {
          v.set(x, y, z).project(c);
          x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x);
          y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y);
        }
        const r = (n: number): number => Math.round(n * 1000) / 1000;
        return { ndcX: [r(x0), r(x1)], ndcY: [r(y0), r(y1)], widthFrac: r((x1 - x0) / 2), heightFrac: r((y1 - y0) / 2), aspect: r(c.aspect), fov: c.fov };
      },
      nearestSolid: () => {
        const c = camera.current;
        if (!c) return null;
        let best = Number.POSITIVE_INFINITY;
        let name = '';
        for (const [id, m] of meshes.current) {
          if (!m.visible) continue;
          CULL_BOX.setFromObject(m);
          const d = CULL_BOX.distanceToPoint(c.position);
          if (d < best) { best = d; name = m.name || id; }
        }
        return {
          metres: Math.round(best * 1000) / 1000,
          name,
          near: c.near,
          cuts: best < c.near,
        };
      },
      /**
       * One frame at a chosen pixel ratio, timed. «١ ولا ٢؟» is a decision about a phone, so the answer is what each
       * one costs on the same angle: the buffer it produces, the milliseconds `render` took, and what it drew.
       */
      ratio: (n: number) => {
        const r = renderer.current, s2 = scene.current, c2 = camera.current, h = host.current;
        if (!r || !s2 || !c2 || !h) return null;
        r.setPixelRatio(n);
        r.setSize(h.clientWidth || 1, h.clientHeight || 1);
        const ms: number[] = [];
        for (let k = 0; k < 5; k += 1) {
          const t = performance.now();
          r.render(s2, c2);
          ms.push(performance.now() - t);
        }
        ms.sort((a, b) => a - b);
        return {
          ratio: n,
          buffer: [r.domElement.width, r.domElement.height],
          css: [r.domElement.clientWidth, r.domElement.clientHeight],
          medianRenderMs: Math.round((ms[ms.length >> 1] ?? 0) * 10) / 10,
          calls: r.info.render.calls,
          tris: r.info.render.triangles,
        };
      },
      presentation: () => ({
        mode: modeRef.current,
        spec: PRESENTATIONS[modeRef.current],
        meshes: meshes.current.size,
        built: built.current,
        thrown: thrown.current,
        builtIds: [...builtIds.current],
        thrownIds: [...thrownIds.current],
        switches: switches.current,
        paint: paintStats.current,
        shadowMap: renderer.current?.shadowMap.enabled ?? null,
        drawCalls: renderer.current?.info.render.calls ?? null,
        triangles: renderer.current?.info.render.triangles ?? null,
        geometries: renderer.current?.info.memory.geometries ?? null,
        dataRev: dataRev.current,
        geomHash: (() => { let h = 0; for (const [, m] of meshes.current) { const u = (m.geometry as THREE.BufferGeometry)?.uuid ?? ''; for (let i = 0; i < u.length; i += 1) h = (h * 31 + u.charCodeAt(i)) | 0; } return h; })(),
        merged: techMerged.current.length,
        /**
         * The wireframe layer: how many segments the one buffer holds, and whether the scene is drawing it. «الطبقة
         * مدموجة» is this number and one draw call, not a claim.
         */
        edges: edgeLayer.current
          ? { segments: edgeLayer.current.segments, visible: edgeLayer.current.object.visible, inScene: edgeLayer.current.object.parent !== null, key: edgeLayer.current.key }
          : null,
        mergeSkips: mergeSkips.current,
        /** The lens the frame was drawn with, and the size it was drawn at: two builds cannot be compared without them. */
        /** Parts still wearing the drawing's shared white while the view is in another mode. It must be 0. */
        /**
         * One line per unit in the project, counted on the meshes themselves: how many parts it has, how many of them
         * the view is actually drawing, and why the rest are not. «وحدة مش ظاهرة» is this table or it is a guess, and
         * the plan draws 48 of them, so a unit missing here is a unit missing from the picture.
         */
        slabs: (() => { const out: Array<Record<string, unknown>> = []; scene.current?.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh || !m.visible) return; const bb = new THREE.Box3().setFromObject(m); const sz = bb.getSize(new THREE.Vector3()); if (sz.x > 2 && sz.z > 2) out.push({ name: m.name, y: +bb.max.y.toFixed(2), size: [+sz.x.toFixed(1), +sz.y.toFixed(2), +sz.z.toFixed(1)], mat: (m.material as THREE.Material)?.type, transparent: (m.material as THREE.Material)?.transparent }); }); return out.slice(0, 12); })(),
        ceilings: (() => { const out: Array<{ id: string; present: boolean; visible: boolean; inScene: boolean }> = []; for (const b of data.boxes) { if (b.kind !== 'ceiling') continue; const m = meshes.current.get(b.id); out.push({ id: b.id, present: !!m, visible: m?.visible ?? false, inScene: m?.parent !== null }); } return out; })(),
      }),
      // Measuring switch: what the merge decided, group by group. A group drawn merged while some of its parts were
      // hidden is the case that draws more than the unmerged drawing, and this is how that is found.
      /**
       * What the wireframe layer would hold at a given edge threshold, without keeping it: a mode is measured before it
       * is believed. `__three.edgeTry(45).segments` is the number; the layer itself is left as it was.
       */
      edgeTry: (minFaceMm2: number) => {
        const probe = wireframeEdges(data, 'probe', minFaceMm2);
        const out = { minFaceMm2, segments: probe.segments, vertices: probe.object.geometry.getAttribute('position').count };
        disposeEdgeLayer(probe);
        return out;
      },
      merge: () => mergeGroups.current.map((g) => ({
        parts: g.members.length,
        visible: g.members.filter((m) => m.visible).length,
        drawn: g.obj.visible,
        inScene: g.members.filter((m) => m.parent !== null).length,
      })),
      /**
       * A 360 picture of the room: one cube rendered from the middle of the kitchen and unrolled into the 2:1
       * equirectangular image every viewer reads. The app already renders a cube for the window's reflection, but
       * that one is 256 px and hidden behind the panes; this is a picture of the room for the client, so it is
       * rendered at 1024 a face and rolled out at 2048 x 1024.
       */
      equirect: (outW = 2048): { dataUrl: string; width: number; height: number } | null => {
        const r = renderer.current, sc = scene.current;
        if (!r || !sc) return null;
        const size = 1024;
        const rt = new THREE.WebGLCubeRenderTarget(size, { generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
        const cam = new THREE.CubeCamera(0.05, 200, rt);
        const t = orbit.current.target;
        cam.position.set(t.x, t.y, t.z);
        // The panes and the mirror coats are taken out for the one render: a camera in the middle of the room sees
        // its own reflection in them, which is a grey wash and not a kitchen.
        const hidden: THREE.Object3D[] = [];
        for (const [, m] of meshes.current) {
          if (m.userData.tech === 'keep' && m.visible) { m.visible = false; hidden.push(m); }
        }
        // The room is closed and dressed for the shot: the drawing hides the ceiling, the sky behind the openings and
        // whatever else it does not need to read the plan, and a 360 that keeps them hidden shows a blank white
        // rectangle where the window is. Everything that is a surface comes back for the one render.
        const shown: THREE.Object3D[] = [];
        sc.traverse((o) => {
          if (o.visible === false && (o as THREE.Mesh).isMesh) { o.visible = true; shown.push(o); }
        });
        // The room is open on +z: the drawing has no surface there, so a cube camera pointed at it photographed the
        // void as one flat white panel - the panel that was hunted through six attempts. A wall with a doorway goes up
        // for this one render and comes down before the function returns: it is not in the model, not in the plan, not
        // in the elevations, not in the cut list and not in the paper. It takes the room's own wall material and the
        // room's own wall height from a wall that is already standing, so it is the same wall, not a look-alike.
        const shotWall = ((): THREE.Group | null => {
          let wallMesh: THREE.Mesh | null = null;
          let plinthMat: THREE.Material | null = null;
          for (const [n, m] of meshes.current) {
            if (!(m.geometry as THREE.BufferGeometry | undefined)?.attributes?.position) continue;
            if (!wallMesh && wallCull.current.has(n)) wallMesh = m;
            if (!plinthMat && /plinth/i.test(n) && m.material) plinthMat = m.material as THREE.Material;
          }
          if (!wallMesh) return null;
          const mat = wallMesh.material as THREE.Material;
          const b = data.bounds;
          const x0 = mm(b.minX), x1 = mm(b.maxX), z = planZ(b.maxY);
          const wallBox = new THREE.Box3().setFromObject(wallMesh);
          const wSize = wallBox.getSize(new THREE.Vector3());
          const H = Math.max(2.4, wallBox.max.y);
          // The wall this one stands in for carries its tiles in its own UVs, so the new wall copies the tile size off
          // it rather than guessing: the same texture stretched over a wider panel is why the first attempt read as a
          // smooth grey slab next to walls that have a grid on them.
          const uvA = (wallMesh.geometry as THREE.BufferGeometry).attributes.uv as THREE.BufferAttribute | undefined;
          let uPerM = 1 / Math.max(0.5, wSize.z || wSize.x), vPerM = 1 / Math.max(0.5, wSize.y);
          if (uvA) {
            let maxU = 0, maxV = 0;
            for (let i = 0; i < uvA.count; i += 1) { maxU = Math.max(maxU, uvA.getX(i)); maxV = Math.max(maxV, uvA.getY(i)); }
            if (maxU > 0) uPerM = maxU / Math.max(0.5, wSize.z || wSize.x);
            if (maxV > 0) vPerM = maxV / Math.max(0.5, wSize.y);
          }
          const doorW = 1.05, doorH = 2.15, reveal = 0.42;
          const cx = x0 + (x1 - x0) * 0.62;
          const dx0 = cx - doorW / 2, dx1 = cx + doorW / 2;
          const g = new THREE.Group();
          // A face of the wall, in the room's own tile size.
          const face = (w: number, h: number, px: number, py: number): void => {
            const geo = new THREE.PlaneGeometry(w, h);
            const uv = geo.attributes.uv as THREE.BufferAttribute;
            for (let i = 0; i < uv.count; i += 1) uv.setXY(i, uv.getX(i) * w * uPerM, uv.getY(i) * h * vPerM);
            const m = new THREE.Mesh(geo, mat);
            m.position.set(px, py, z);
            g.add(m);
          };
          face(dx0 - x0, H, (x0 + dx0) / 2, H / 2);
          face(x1 - dx1, H, (dx1 + x1) / 2, H / 2);
          face(doorW, H - doorH, cx, (doorH + H) / 2);
          // The joints between the tiles: the room's walls carry them as thin lines, and a wall without them reads as a
          // painted panel. Drawn only where the wall is solid - a joint across the opening would draw the doorway shut.
          {
            const pts: number[] = [];
            const tw = 0.6, th = 0.3;
            for (let gx = x0 + tw; gx < x1; gx += tw) {
              if (gx > dx0 && gx < dx1) {
                pts.push(gx, doorH, z - 0.002, gx, H, z - 0.002);
              } else {
                pts.push(gx, 0, z - 0.002, gx, H, z - 0.002);
              }
            }
            for (let gy = th; gy < H; gy += th) {
              if (gy < doorH) {
                pts.push(x0, gy, z - 0.002, dx0, gy, z - 0.002, dx1, gy, z - 0.002, x1, gy, z - 0.002);
              } else {
                pts.push(x0, gy, z - 0.002, x1, gy, z - 0.002);
              }
            }
            const lg = new THREE.BufferGeometry();
            lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pts), 3));
            g.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0xb6ad9e, transparent: true, opacity: 0.55 })));
          }
          // The opening: jambs and a head running back out of the room, and a back at the end of the reveal. The
          // reveal takes a darker cut of the wall's own colour, which is what a recess looks like - the passage behind
          // it is darker again, so the opening reads as depth instead of a rectangle drawn on a flat panel.
          const dark = (k: number): THREE.Material => {
            const c = (mat as THREE.MeshStandardMaterial).clone();
            if (c.color) c.color.multiplyScalar(k);
            return c;
          };
          const jambMat = dark(0.72), backMat = dark(0.42);
          const slab = (w: number, h: number, d: number, px: number, py: number, pz: number, mm2: THREE.Material): void => {
            const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mm2);
            m.position.set(px, py, pz);
            g.add(m);
          };
          slab(0.06, doorH, reveal, dx0 + 0.03, doorH / 2, z + reveal / 2, jambMat);
          slab(0.06, doorH, reveal, dx1 - 0.03, doorH / 2, z + reveal / 2, jambMat);
          slab(doorW, 0.06, reveal, cx, doorH - 0.03, z + reveal / 2, jambMat);
          slab(doorW, doorH, 0.06, cx, doorH / 2, z + reveal + 0.03, backMat);
          // The plinth the room's own walls stand on, taken from a plinth that is already in the scene.
          if (plinthMat) {
            const sk = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, 0.1, 0.02), plinthMat);
            sk.position.set((x0 + x1) / 2, 0.05, z - 0.011);
            g.add(sk);
          }
          // One warm fill so the wall takes the room's light, and a dimmer one inside the passage so the two read apart.
          const fillShot = new THREE.PointLight(0xffe9cc, 3.2, 14, 2);
          fillShot.position.set(cx, Math.min(2.45, H * 0.82), z - 2.0);
          g.add(fillShot);
          const fillIn = new THREE.PointLight(0xffd9a8, 1.6, 3.2, 2);
          fillIn.position.set(cx, 1.6, z + reveal * 0.6);
          g.add(fillIn);
          g.name = '__shotWall';
          sc.add(g);
          return g;
        })();
        const wasBg = sc.background;
        cam.update(r, sc);
        if (shotWall) {
          sc.remove(shotWall);
          shotWall.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); });
        }
        sc.background = wasBg;
        for (const o of shown) o.visible = false;
        for (const m of hidden) m.visible = true;
        // What is actually in the four compass directions, named, taken while the room is dressed for the shot: the
        // white panel in the 360 was hunted by changing things, and a ray answers it in one line.
        {
          const t2 = orbit.current.target;
          const probe: Record<string, unknown> = {};
          for (const [k, v] of [['+x', [1, 0, 0]], ['-x', [-1, 0, 0]], ['+z', [0, 0, 1]], ['-z', [0, 0, -1]], ['+y', [0, 1, 0]]] as const) {
            const rc = new THREE.Raycaster(new THREE.Vector3(t2.x, t2.y, t2.z), new THREE.Vector3(v[0]!, v[1]!, v[2]!), 0.01, 30);
            probe[k] = rc.intersectObjects(sc.children, true).filter((h) => (h.object as THREE.Mesh).isMesh).slice(0, 3)
              .map((h) => {
                const me = h.object as THREE.Mesh;
                const bbx = new THREE.Box3().setFromObject(me);
                const sz = bbx.getSize(new THREE.Vector3());
                const mat = me.material as THREE.MeshBasicMaterial | undefined;
                return { name: me.name || '(unnamed)', colour: mat && 'color' in mat ? mat.color.getHexString() : null, d: +h.distance.toFixed(2), size: [+sz.x.toFixed(2), +sz.y.toFixed(2), +sz.z.toFixed(2)] };
              });
          }
          (window as unknown as { __eqRay?: unknown }).__eqRay = probe;
        }
        const buf = new Uint8Array(size * size * 4);
        const faces: Uint8ClampedArray[] = [];
        const faceStats: Array<{ f: number; lit: number; mean: number }> = [];
        for (let f = 0; f < 6; f += 1) {
          r.readRenderTargetPixels(rt, 0, 0, size, size, buf, f);
          let lit = 0, sum = 0;
          for (let i = 0; i < buf.length; i += 4) {
            const v = (buf[i]! + buf[i + 1]! + buf[i + 2]!) / 3;
            sum += v;
            if (v > 8) lit += 1;
          }
          faceStats.push({ f, lit, mean: Math.round(sum / (buf.length / 4)) });
          faces.push(new Uint8ClampedArray(buf));
        }
        (window as unknown as { __eqFaces?: unknown }).__eqFaces = faceStats;
        rt.dispose();
        const outH = Math.round(outW / 2);
        const cv = document.createElement('canvas');
        cv.width = outW; cv.height = outH;
        const ctx = cv.getContext('2d');
        if (!ctx) return null;
        const img = ctx.createImageData(outW, outH);
        const d = img.data;
        for (let y = 0; y < outH; y += 1) {
          const lat = (0.5 - (y + 0.5) / outH) * Math.PI;
          const cl = Math.cos(lat), sl = Math.sin(lat);
          for (let x = 0; x < outW; x += 1) {
            const lon = ((x + 0.5) / outW * 2 - 1) * Math.PI;
            const dx = cl * Math.cos(lon), dy = sl, dz = cl * Math.sin(lon);
            const ax = Math.abs(dx), ay = Math.abs(dy), az = Math.abs(dz);
            let face: number, u: number, v: number;
            if (ax >= ay && ax >= az) {
              if (dx > 0) { face = 0; u = -dz / ax; v = -dy / ax; } else { face = 1; u = dz / ax; v = -dy / ax; }
            } else if (ay >= az) {
              if (dy > 0) { face = 2; u = dx / ay; v = dz / ay; } else { face = 3; u = dx / ay; v = -dz / ay; }
            } else if (dz > 0) { face = 4; u = dx / az; v = -dy / az; } else { face = 5; u = -dx / az; v = -dy / az; }
            const fx = Math.min(size - 1, Math.max(0, Math.round((u * 0.5 + 0.5) * (size - 1))));
            const fy = Math.min(size - 1, Math.max(0, Math.round((v * 0.5 + 0.5) * (size - 1))));
            // The cube is read back bottom-up, so the row is taken from the other end.
            // The six faces were read into six separate buffers, so the row is an offset inside ONE face. Indexing it
            // with the face number as well read past the end for faces 1-5 and every one of those pixels came back
            // black - which is what turned the first 360s into a narrow strip of kitchen in a black field.
            const src = ((size - 1 - fy) * size + fx) * 4;
            const f = faces[face]!;
            const o = (y * outW + x) * 4;
            d[o] = f[src]!; d[o + 1] = f[src + 1]!; d[o + 2] = f[src + 2]!; d[o + 3] = 255;
          }
        }
        ctx.putImageData(img, 0, 0);
        const png = cv.toDataURL('image/png');
        (window as unknown as { __eqSize?: unknown }).__eqSize = { canvas: [cv.width, cv.height], asked: outW };
        return { dataUrl: png, width: outW, height: outH };
      },
      visibleUnits: () => {
        const seen = new Set<string>();
        const shown = new Set<string>();
        // What is actually on the screen, which is not the same question once the drawing is merged: a merged group
        // stands for its parts and they are out of the scene, so `visible` alone would call a drawn unit missing.
        const drawn = new Set<string>();
        for (const [, m] of meshes.current) {
          const uid = m.userData.unitId as string | undefined;
          if (!uid) continue;
          seen.add(uid);
          if (m.visible) shown.add(uid);
        }
        // Why each unit is not drawn, so «مش ظاهر» can be answered instead of assumed: the dot against the unit's own
        // outward plane, and whether the camera is inside the room at all.
        const why: Array<{ id: string; dot: number }> = [];
        for (const id of seen) {
          if (shown.has(id)) continue;
          const u = unitCull.current.get(id);
          const cam = camera.current?.position;
          why.push({ id, dot: u && cam ? +u.outward.dot(new THREE.Vector3().subVectors(cam, u.centre)).toFixed(2) : NaN });
        }
        for (const [, m] of meshes.current) {
          const uid = m.userData.unitId as string | undefined;
          if (!uid) continue;
          if (m.visible && m.parent) drawn.add(uid);
        }
        for (const grp of mergeGroups.current) {
          if (!grp.obj.visible) continue;
          for (const m of grp.members) {
            const uid = m.userData.unitId as string | undefined;
            if (uid) drawn.add(uid);
          }
        }
        return { units: seen.size, visible: shown.size, drawn: drawn.size, hidden: why, theta: +orbit.current.theta.toFixed(4), phi: +orbit.current.phi.toFixed(4), radius: +orbit.current.radius.toFixed(3) };
      },
      /** What one frame actually costs: draw calls, triangles, the pixel ratio the canvas is running at, and the
       * buffer it draws into. «The app is slow» is answered here or not at all. */
      info: () => {
        const rr = renderer.current;
        if (!rr) return null;
        return {
          calls: rr.info.render.calls,
          triangles: rr.info.render.triangles,
          geometries: rr.info.memory.geometries,
          textures: rr.info.memory.textures,
          programs: rr.info.programs?.length ?? null,
          pixelRatio: rr.getPixelRatio(),
          dpr: window.devicePixelRatio,
          buffer: [rr.domElement.width, rr.domElement.height],
          css: [rr.domElement.clientWidth, rr.domElement.clientHeight],
          /** Multisampling the driver actually gave us: a phone that answers 4 is drawing every pixel four times. */
          samples: (() => {
            try {
              const gl = rr.getContext() as WebGL2RenderingContext;
              return gl.getParameter(gl.SAMPLES) as number;
            } catch { return null; }
          })(),
        };
      },
      /**
       * The ID pass: one render per unit, everything of the other units out of the frame, and the pixels that unit owns
       * counted off the frame itself. The counter says a mesh is visible; this says it reaches the screen, which is the
       * only thing «٤٨ في الصورة» can mean. Walls, floor and the shell stay in so a unit behind a wall counts zero.
       */
      /** The wall cull as it actually stands: every registered wall, its outward normal, the camera's signed distance
       *  along it, and whether the mesh is visible. A wall left in the picture is read from this, not guessed at. */
      walls: [...wallCull.current.entries()].map(([id, w]) => {
        const d = camera.current ? new THREE.Vector3().subVectors(camera.current.position, w.centre).dot(w.outward) : null;
        return {
          id, centre: w.centre.toArray().map((n) => +n.toFixed(3)),
          outward: w.outward.toArray().map((n) => +n.toFixed(2)),
          dot: d == null ? null : +d.toFixed(3), outside: d != null && d > 0.15,
          mesh: meshes.current.has(id), visible: meshes.current.get(id)?.visible ?? null,
        };
      }),
      /**
       * Every mesh's material as it actually stands after the scene is built, not as the code intended it.
       *
       * Three separate edits in one session changed a number and produced byte-identical frames: the floor's
       * roughness, the ceiling grid's intensity, and the splashback's reflection. Each was a different cause and the
       * same shape - a value written by the code and overwritten by something later, or a mesh on screen that is not
       * the one in `meshes`. Reading the finished material is what tells those two apart in one call.
       */
      /** The sky cards, which live in their own map and so are invisible to mats(). A window with no sky in it is
       *  either a card that was never built, one that is hidden, or one placed where the glass does not look. */
      skies: () => [...sky.current.entries()].map(([id, m]) => {
        const out = skyOut.current.get(id) ?? null;
        return {
          id, visible: m.visible, type: (m.material as THREE.Material)?.type ?? null,
          pos: m.position.toArray().map((n) => +n.toFixed(2)),
          scale: m.scale.toArray().map((n) => +n.toFixed(2)),
          rot: [+m.rotation.x.toFixed(2), +m.rotation.y.toFixed(2), +m.rotation.z.toFixed(2)],
          inScene: m.parent === scene.current,
        };
      }),
      /**
       * What the frame's draw calls are made of: the visible objects in the scene, counted by kind and by material.
       * «٢٧٣ draw call» is only actionable once it is known which objects they are - the merge has to key on something
       * that is true of a whole group of them at once, and this is that key.
       */
      drawHist: () => {
        const sc = scene.current;
        if (!sc) return null;
        const byMat = new Map<string, number>();
        const byKind = new Map<string, number>();
        let visible = 0;
        let all = 0;
        sc.traverse((o) => {
          all += 1;
          if (!o.visible) return;
          const asMesh = o as THREE.Mesh;
          const isDrawable = (asMesh as unknown as { isMesh?: boolean }).isMesh || (asMesh as unknown as { isSprite?: boolean }).isSprite || (asMesh as unknown as { isLine?: boolean }).isLine;
          if (!isDrawable) return;
          visible += 1;
          const mat = (asMesh.material as THREE.Material | undefined)?.name ?? ((asMesh as unknown as { isSprite?: boolean }).isSprite ? 'sprite' : 'none');
          byMat.set(mat, (byMat.get(mat) ?? 0) + 1);
          const kind = (o.userData?.kind as string | undefined) ?? ((asMesh as unknown as { isSprite?: boolean }).isSprite ? 'sprite' : 'other');
          byKind.set(kind, (byKind.get(kind) ?? 0) + 1);
        });
        const top = (m: Map<string, number>): Array<[string, number]> => [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12);
        return { objects: all, drawable: visible, byMat: top(byMat), byKind: top(byKind) };
      },
      /**
       * What a frame would cost if the scene were merged down to `keep` draw calls: everything but the `keep` largest
       * visible objects is hidden, a frame is timed, and they are put back. Instrumentation only, and it answers the
       * question the merge has to answer before it is written - how many milliseconds the 283 calls are worth.
       */
      fewCalls: (keep = 10) => {
        const r = renderer.current, sc = scene.current, c = camera.current;
        if (!r || !sc || !c) return null;
        const drawn: THREE.Object3D[] = [];
        sc.traverse((o) => {
          const any = o as unknown as { isMesh?: boolean; isSprite?: boolean; isLine?: boolean };
          if (o.visible && (any.isMesh || any.isSprite || any.isLine)) drawn.push(o);
        });
        const size = (o: THREE.Object3D): number => {
          const b = new THREE.Box3().setFromObject(o);
          return b.getSize(new THREE.Vector3()).length();
        };
        const ranked = drawn.map((o) => ({ o, s: size(o) })).sort((a, b) => b.s - a.s);
        const hide = ranked.slice(keep);
        const callsBefore = r.info.render.calls;
        for (const h of hide) h.o.visible = false;
        const ms: number[] = [];
        for (let k = 0; k < 5; k += 1) {
          const t = performance.now();
          r.render(sc, c);
          ms.push(performance.now() - t);
        }
        ms.sort((a, b) => a - b);
        const callsAfter = r.info.render.calls;
        for (const h of hide) h.o.visible = true;
        return {
          drawn: drawn.length, hidden: hide.length, kept: keep,
          callsBefore, callsAfter,
          medianRenderMs: Math.round((ms[ms.length >> 1] ?? 0) * 10) / 10,
        };
      },
      /** Every drawable in the scene with what a merge would have to key on: its name, its kind, its unit, its material
       * object and its triangle count. */
      drawList: () => {
        const sc = scene.current;
        if (!sc) return null;
        const rows: Array<Record<string, unknown>> = [];
        sc.traverse((o) => {
          const any = o as unknown as { isMesh?: boolean; isSprite?: boolean; isLine?: boolean; material?: THREE.Material; geometry?: THREE.BufferGeometry };
          if (!(any.isMesh || any.isSprite || any.isLine)) return;
          rows.push({
            name: o.name,
            kind: (o.userData?.kind as string | undefined) ?? null,
            unit: (o.userData?.unitId as string | undefined) ?? null,
            mat: any.material?.uuid ?? null,
            matType: any.material?.type ?? null,
            transparent: (any.material as THREE.Material | undefined)?.transparent ?? null,
            tris: any.geometry ? Math.round((any.geometry.index ? any.geometry.index.count : (any.geometry.attributes.position?.count ?? 0)) / 3) : 0,
            visible: o.visible,
            sprite: !!any.isSprite, line: !!any.isLine,
          });
        });
        return rows;
      },
      mats: () => [...meshes.current.entries()].map(([id, m]) => {
        const mat = m.material as THREE.MeshStandardMaterial;
        return {
          id, visible: m.visible,
          // The material's own identity: two leaves that share one material share its map, and that is the question a
          // white door with a wood grain asks.
          uuid: (m.material as THREE.Material | undefined)?.uuid ?? null,
          mat: mat?.name ?? null, type: mat?.type ?? null,
          colour: mat?.color ? mat.color.getHexString() : null,
          roughness: mat?.roughness ?? null, metalness: mat?.metalness ?? null,
          env: mat?.envMapIntensity ?? null,
          hasMap: !!mat?.map, hasNormal: !!mat?.normalMap,
        };
      }),
      /** What is actually under a point of the canvas: the mesh ids and colours, nearest first. A dark patch in a
       *  frame is guessed at from a colour and hunted for by elimination otherwise; this answers it in one call. */
      /** What the wall rule decided, wall by wall: whether the wall is in the cull map, its dot, and its visibility. */
      wallState: () => {
        const c = camera.current;
        const out: Array<Record<string, unknown>> = [];
        for (const [id, m] of meshes.current) {
          if (!/^wall/.test(id)) continue;
          const w = wallCull.current.get(id);
          const dot = w && c ? +w.outward.dot(new THREE.Vector3().subVectors(c.position, w.centre)).toFixed(2) : null;
          out.push({ id, inCull: !!w, dot, visible: m.visible, kind: m.userData.kind ?? null, parent: m.parent ? m.parent.type : null });
        }
        return out;
      },
      /** Every mesh by name, and a way to hide a set of them and look again: how a pixel that is covered is named. */
      meshNames: () => [...meshes.current.keys()],
      /** What the frame is actually drawing: in the scene, visible, and not culled by the frustum. */
      visibleNow: () => {
        const cam = camera.current;
        const f = new THREE.Frustum();
        if (cam) { cam.updateMatrixWorld(); f.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); }
        let inScene = 0, visible = 0, inFrustum = 0;
        const names: string[] = [];
        for (const [id, m] of meshes.current) {
          if (m.parent === null) continue;
          inScene += 1;
          if (!m.visible) continue;
          visible += 1;
          const b = new THREE.Box3().setFromObject(m);
          const pass = !cam || f.intersectsBox(b);
          if (pass) inFrustum += 1;
          names.push(id);
        }
        return { total: meshes.current.size, inScene, visible, inFrustum, names };
      },
      hide: (keys: string[]) => { for (const k of keys) { const m = meshes.current.get(k); if (m) m.visible = false; } draw(); },
      showAll: () => { for (const [, m] of meshes.current) m.visible = true; draw(); },
      /** The colour at one pixel of the frame, read back from the canvas that is on screen. */
      pixel: (x: number, y: number) => {
        const c = renderer.current?.domElement;
        if (!c) return null;
        const g = c.getContext('webgl2', { preserveDrawingBuffer: true }) as WebGL2RenderingContext | null;
        if (!g) return null;
        const px = new Uint8Array(4);
        g.readPixels(Math.round(x), Math.round(c.height - 1 - y), 1, 1, g.RGBA, g.UNSIGNED_BYTE, px);
        return [px[0], px[1], px[2]];
      },
      pick: (nx: number, ny: number) => {
        const cam = camera.current;
        if (!cam) return [];
        const rc = new THREE.Raycaster();
        rc.setFromCamera(new THREE.Vector2(nx, ny), cam);
        // Only what is actually drawn: the cull hides a mesh with `visible = false`, and a raycast does not look at
        // that flag. Without this the near wall was reported as 67% of the frame while it was hidden, and the
        // picture was read through a wall that was never in it.
        const shown = (o: THREE.Object3D | null): boolean => { for (let n = o; n; n = n.parent) if (!n.visible) return false; return true; };
        // The whole scene, not only `meshes.current`: a wash of light, a sky card, a dimension line and the merged
        // copies of the drawing are all drawn surfaces that are not in that map, and a raycast that skips them
        // answered "nothing here" about a pixel that plainly has something in it.
        const all: THREE.Object3D[] = [];
        scene.current?.traverse((o) => { if ((o as THREE.Mesh).isMesh) all.push(o); });
        return rc.intersectObjects(all, false).filter((h) => shown(h.object)).slice(0, 4).map((h) => {
          const m = (h.object as THREE.Mesh).material as THREE.MeshStandardMaterial;
          // The face normal, so a question about a surface facing down is answered by the face and not by a guess.
          const n = h.face ? h.face.normal.clone().transformDirection(h.object.matrixWorld) : null;
          return { id: h.object.name, colour: m.color ? m.color.getHexString() : null, metal: m.metalness, dist: +h.distance.toFixed(2), transparent: m.transparent, opacity: m.opacity, depthWrite: m.depthWrite, n: n ? [+n.x.toFixed(2), +n.y.toFixed(2), +n.z.toFixed(2)] : null };
        });
      }, size: [host.current?.clientWidth, host.current?.clientHeight],

      /**
       * What the frame actually costs: draw calls and triangles for one render, and the frame rate the browser
       * manages over `ms`. Measured, not guessed — a feature that looks free in the code still costs a draw call
       * per surface on his phone.
       */
      /** What a named mesh's material actually is, after the build and after a frame. A material written in the code
       *  and a material the GPU is given are two different things, and this is how the difference is seen. */
      /** Everything added straight to the scene, which is where the room's own shell lives - not in `meshes.current`. */
      sceneKids: (): Array<{ name: string; type: string; visible: boolean; y: number; kids: number }> =>
        (scene.current?.children ?? []).map((o) => ({
          name: o.name || '(unnamed)', type: o.type, visible: o.visible,
          y: +(o.position.y.toFixed(2)), kids: o.children.length,
        })),
      /** What is in a direction from the middle of the room - a name, not a guess. */
      ray: (x: number, y: number, z: number): Array<{ name: string; type: string; colour: string | null; dist: number }> => {
        const sc = scene.current;
        if (!sc) return [];
        const t = orbit.current.target;
        const rc = new THREE.Raycaster(new THREE.Vector3(t.x, t.y, t.z), new THREE.Vector3(x, y, z).normalize(), 0.01, 30);
        return rc.intersectObjects(sc.children, true)
          .filter((h) => (h.object as THREE.Mesh).isMesh)
          .slice(0, 4)
          .map((h) => {
            const mesh = h.object as THREE.Mesh;
            const mm2 = mesh.material as THREE.MeshBasicMaterial | undefined;
            const bb = new THREE.Box3().setFromObject(mesh);
            const sz = bb.getSize(new THREE.Vector3());
            const chain: string[] = [];
            let o: THREE.Object3D | null = mesh;
            while (o) { chain.push(`${o.name || '(unnamed)'}:${o.type}`); o = o.parent; }
            return {
              name: mesh.name || '(unnamed)', type: mesh.type,
              kind: (mesh.userData.kind as string | undefined) ?? null,
              colour: mm2 && 'color' in mm2 ? mm2.color.getHexString() : null,
              dist: +h.distance.toFixed(2),
              size: [+sz.x.toFixed(2), +sz.y.toFixed(2), +sz.z.toFixed(2)],
              chain: chain.join(' < '),
            };
          });
      },
      /** Every mesh in the model with the room kind it carries and whether it is in the scene, for the 360's poles. */
      kinds: (): Array<{ name: string; kind: string | null; tech: string | null; visible: boolean; inScene: boolean }> =>
        [...meshes.current.entries()].map(([name, m]) => ({
          name,
          kind: (m.userData.kind as string | undefined) ?? null,
          tech: (m.userData.tech as string | undefined) ?? null,
          visible: m.visible,
          inScene: m.parent !== null,
        })).filter((r) => r.kind !== null || r.tech === 'keep'),
      meshInfo: (name: string): unknown => {
        const m = meshes.current.get(name) as THREE.Mesh | undefined;
        if (!m) return null;
        const mm = m.material as THREE.MeshStandardMaterial;
        return {
          name, type: mm.type, color: mm.color ? mm.color.getHexString() : null, transparent: mm.transparent,
          opacity: mm.opacity, roughness: mm.roughness, metalness: mm.metalness, map: !!mm.map, depthWrite: mm.depthWrite,
        };
      },
      /** How many objects in the scene carry this name, for checking that a display mode took its own work away. */
      count: (name: string): number => {
        const ss = scene.current;
        if (!ss) return -1;
        let n = 0;
        ss.traverse((ob) => { if (ob.name === name) n += 1; });
        return n;
      },
      perf: async (ms = 3000): Promise<unknown> => {
        const rr = renderer.current, ss = scene.current, cc = camera.current;
        if (!rr || !ss || !cc) return null;
        rr.info.reset();
        rr.render(ss, cc);
        const calls = rr.info.render.calls, tris = rr.info.render.triangles;
        const t0 = performance.now();
        let n = 0;
        await new Promise<void>((done) => {
          const step = () => { n += 1; if (performance.now() - t0 < ms) requestAnimationFrame(step); else done(); };
          requestAnimationFrame(step);
        });
        const secs = (performance.now() - t0) / 1000;
        return { calls, tris, frames: n, fps: Math.round((n / secs) * 10) / 10 };
      },
      /** Every mesh whose box comes within `r` of a point in metres, for naming the piece a render is showing. */
      near: (x: number, y: number, z: number, r = 0.3): unknown => {
        const ss = scene.current;
        if (!ss) return null;
        const pt = new THREE.Vector3(x, y, z);
        const out: Array<{ name: string; dist: number; size: number[] }> = [];
        ss.traverse((ob) => {
          if (!(ob as THREE.Mesh).isMesh) return;
          const box = new THREE.Box3().setFromObject(ob as THREE.Mesh);
          const d = box.distanceToPoint(pt);
          if (d > r) return;
          const size = box.getSize(new THREE.Vector3());
          out.push({ name: ob.name || '(unnamed)', dist: Math.round(d * 1000) / 1000, size: [size.x, size.y, size.z].map((v) => Math.round(v * 1000) / 1000) });
        });
        return out.sort((a, b) => a.dist - b.dist).slice(0, 12);
      },
      /** What is actually in the scene: how many solids and outlines, and in which material colours. */
      probe: (): unknown => {
        const ss = scene.current;
        if (!ss) return null;
        let lines = 0, solids = 0;
        const mats: Record<string, number> = {};
        ss.traverse((ob) => {
          if ((ob as THREE.LineSegments).isLineSegments) { lines += 1; return; }
          if (!(ob as THREE.Mesh).isMesh) return;
          solids += 1;
          const m = (ob as THREE.Mesh).material as THREE.MeshStandardMaterial;
          const k = `${m.type}:${m.color ? m.color.getHexString() : '-'}:${m.transparent ? 'T' : 'O'}`;
          mats[k] = (mats[k] ?? 0) + 1;
        });
        return { lines, solids, mats };
      },
      /** Put the camera on one named piece of the scene, for a close-up of the thing being checked. */
      focus: (name: string, radius: number, theta: number, phi: number): unknown => {
        const ss = scene.current;
        const ob = ss?.getObjectByName(name);
        if (!ob) return null;
        const box = new THREE.Box3().setFromObject(ob);
        const c = box.getCenter(new THREE.Vector3());
        const oo = orbit.current;
        oo.target.set(c.x, c.y, c.z);
        oo.radius = radius;
        oo.theta = theta;
        oo.phi = phi;
        draw();
        const w = (window as unknown as Record<string, unknown>).__three as Record<string, unknown>;
        w.orbit = { ...oo };
        return { orbit: { ...oo }, centre: [c.x, c.y, c.z] };
      },
      /**
       * Stand the camera exactly where a recorded frame was taken. A before-and-after pair only means something
       * if both shots are the same picture of the same room, and the presets re-frame themselves to the room.
       */
      /**
       * Put the camera on an absolute angle and draw the frame with it. `setOrbit` already moves the camera - the
       * screenshots that said otherwise were read from a canvas whose drawing buffer was empty - but it draws once,
       * and the wall rule reads the camera position, so a test that photographed the frame straight after saw the
       * picture from before the move. This draws twice: the first frame applies the culling the new position implies,
       * the second draws what that position actually sees. `readOrbit` returns what the renderer used, so a test can
       * compare what it asked for with what it got.
       */
      pinOrbit: (theta: number, phi: number, radius: number, tx?: number, ty?: number, tz?: number) => {
        const oo = orbit.current;
        oo.theta = theta;
        oo.phi = phi;
        oo.radius = radius;
        // The target is what the eye looks at, and it is fitted to the room: two runs of the same build can fit it a
        // few millimetres apart, which moved the picture by 283-483 pixels while theta/phi/radius read back identical.
        // A pinned camera pins what it looks at.
        if (tx !== undefined && ty !== undefined && tz !== undefined) oo.target.set(tx, ty, tz);
        draw();
        draw();
        const c = camera.current;
        return {
          theta: oo.theta, phi: oo.phi, radius: oo.radius,
          target: [oo.target.x, oo.target.y, oo.target.z] as [number, number, number],
          camera: c ? (c.position.toArray() as [number, number, number]) : null,
        };
      },
      /**
       * Show the room with every unit mesh hidden, for the harness's independent check: a number chip that lands on a
       * pixel the units do not change is a number on something that is not a cabinet - a wall, the floor, the ceiling.
       * That check reads the picture, not the raycast it is guarding.
       */
      hideUnits: (hide: boolean) => {
        for (const [, m] of meshes.current) {
          if (m.userData?.unitId == null) continue;
          m.visible = !hide;
        }
        draw();
        return true;
      },
      unitChips: () => {
        const all: Array<{ n: number; visible: boolean }> = [];
        for (const [, sp] of unitNumberLabels.current) all.push({ n: sp.userData.unitNumber as number, visible: sp.visible });
        // What the first ray of a hidden chip actually met, so «why is nothing drawn» has an answer instead of a guess.
        const why: Array<Record<string, unknown>> = [];
        const c = camera.current; const s = scene.current;
        if (c && s) {
          for (const [id, sp] of unitNumberLabels.current) {
            if (why.length >= 6) continue;
            CHIP_DIR.subVectors(sp.position, c.position);
            const dist = CHIP_DIR.length();
            CHIP_DIR.divideScalar(dist || 1);
            CHIP_RAY.camera = c;
            CHIP_RAY.set(c.position, CHIP_DIR);
            CHIP_RAY.near = 0.01;
            CHIP_RAY.far = Math.max(0.02, dist - 0.01);
            CHIP_HITS.length = 0;
            CHIP_RAY.intersectObjects(s.children, true, CHIP_HITS);
            const h = CHIP_HITS[0];
            why.push({
              n: sp.userData.unitNumber as number,
              shown: sp.visible,
              wall: (project.units.find((u) => u.id === id) as { wall?: number } | undefined)?.wall ?? null,
              want: id,
              dist: Math.round(dist * 1000) / 1000,
              hits: CHIP_HITS.slice(0, 3).map((x) => { const o = x.object as THREE.Object3D; return { name: o.name || '', unitId: o.userData?.unitId ?? null, d: Math.round(x.distance * 1000) / 1000, vis: o.visible, sp: Boolean((o as unknown as { isSprite?: boolean }).isSprite) }; }),
            });
          }
        }
        // Where the drawn chips land on the canvas, so «two numbers on top of each other» is a number and not an eye.
        let closest: { pair: string; px: number } | null = null;
        let minGap = Infinity;
        const pts: Array<{ n: number; x: number; y: number; px: number }> = [];
        let chipPx = 0;
        const r0 = renderer.current;
        const c0 = camera.current;
        if (r0 && c0) {
          const W = r0.domElement.width; const H = r0.domElement.height;
          for (const [, sp] of unitNumberLabels.current) {
            if (!sp.visible) continue;
            const v = sp.position.clone().project(c0);
            const depth = c0.position.distanceTo(sp.position);
            const px = (((sp.scale.x / Math.max(0.001, depth)) * (H / 2)) / Math.tan((45 * Math.PI) / 360))
              * ((sp.userData.glyph as number | undefined) ?? 1);
            pts.push({ n: sp.userData.unitNumber as number, x: (v.x + 1) / 2 * W, y: (1 - v.y) / 2 * H, px });
          }
          if (pts.length) chipPx = Math.round(pts.reduce((a, q) => a + q.px, 0) / pts.length);
          for (let i = 0; i < pts.length; i += 1) {
            for (let j = i + 1; j < pts.length; j += 1) {
              const a = pts[i]!; const b = pts[j]!;
              const d = Math.hypot(a.x - b.x, a.y - b.y);
              if (!closest || d < closest.px) closest = { pair: `${a.n}/${b.n}`, px: Math.round(d) };
              const gap = d - (a.px + b.px) / 2;
              if (gap < minGap) minGap = gap;
            }
          }
        }
        // Where each drawn wall's own centre lands on the canvas: the harness samples the picture there to learn the
        // plaster's colour in this frame, so its «a number on the wall» check reads the wall itself instead of guessing
        // a colour from the frame's histogram.
        const wallPts: Array<{ x: number; y: number }> = [];
        const rw = renderer.current; const cw = camera.current; const sw = scene.current;
        if (rw && cw && sw) {
          const W2 = rw.domElement.width; const H2 = rw.domElement.height;
          const box = new THREE.Box3();
          for (const [, wm] of meshes.current) {
            if (!/^wall/.test((wm as THREE.Object3D).name ?? '')) continue;
            if (!(wm as THREE.Object3D).visible) continue;
            box.setFromObject(wm as THREE.Object3D);
            // The top of the wall, not its middle: the middle is behind a cabinet on most walls, and the colour there is
            // the cabinet's. Measured: sampling the centres gave the harness (104,87,59) - wood - as «plaster», and it
            // then flagged 14 clean chips at high-n. The top 150 mm of a wall is bare in every view.
            const centre = box.getCenter(new THREE.Vector3());
            const v = new THREE.Vector3(centre.x, box.max.y - 0.15, centre.z).project(cw);
            wallPts.push({ x: Math.round(((v.x + 1) / 2) * W2), y: Math.round(((1 - v.y) / 2) * H2) });
          }
        }
        return { total: all.length, visible: all.filter((x) => x.visible).length, hidden: all.filter((x) => !x.visible).map((x) => x.n), chipPx, closest, minGapPx: Number.isFinite(minGap) ? Math.round(minGap) : null, pts, wallPts, why };
      },
      readOrbit: () => {
        const oo = orbit.current;
        const c = camera.current;
        return {
          theta: oo.theta, phi: oo.phi, radius: oo.radius,
          target: [oo.target.x, oo.target.y, oo.target.z] as [number, number, number],
          camera: c ? (c.position.toArray() as [number, number, number]) : null,
          fov: c ? c.fov : null, aspect: c ? c.aspect : null,
        };
      },
      setOrbit: (t: { theta: number; phi: number; radius: number; tx: number; ty: number; tz: number }): unknown => {
        const oo = orbit.current;
        oo.theta = t.theta;
        oo.phi = t.phi;
        oo.radius = t.radius;
        oo.target.set(t.tx, t.ty, t.tz);
        draw();
        const w = (window as unknown as Record<string, unknown>).__three as Record<string, unknown>;
        w.orbit = { ...oo };
        w.camera = camera.current?.position.toArray();
        return { orbit: { ...oo }, camera: camera.current?.position.toArray() };
      },
      /**
       * A still of what is on screen, at `width` pixels across. The camera and the renderer are put back exactly
       * as they were, so pressing render never leaves the live view resized. This is the picture the app saves:
       * the same scene he is looking at, at print resolution rather than phone resolution.
       */
      still: async (width: number, height: number): Promise<Blob | null> => {
        const rr = renderer.current, ss = scene.current, cc = camera.current;
        if (!rr || !ss || !cc) return null;
        const prevRatio = rr.getPixelRatio();
        const prev = rr.getSize(new THREE.Vector2());
        const prevAspect = cc.aspect;
        const prevFov = cc.fov;
        // A still can afford the shadow map the live view cannot: 2048 with a wider blur, for the picture only.
        const key = shadowKey.current;
        const prevMap = key?.shadow.mapSize.x ?? 0;
        if (key) {
          key.shadow.map?.dispose();
          key.shadow.map = null;
          key.shadow.mapSize.set(2048, 2048);
          key.shadow.radius = 6;
          rr.shadowMap.needsUpdate = true;
        }
        const o = orbit.current;
        const prevRadius = o.radius;
        const prevTargetY = o.target.y;
        rr.setPixelRatio(1);
        rr.setSize(width, height, false);
        cc.aspect = width / height;
        // A 4:3 sheet is wider than the phone frame: holding the horizontal field shows the same run across,
        // with less headroom, instead of cropping the room's ends off.
        cc.fov = fovFor(cc.aspect);
        cc.updateProjectionMatrix();
        // A dollhouse view is fitted to the phone's tall frame, so at 4:3 the same distance cut the floor off
        // the bottom. The fit is redone against the still's own lens, which is what `fill` reads.
        if (preset === 'top') {
          o.radius = fill(o.target.y, mm(project.ceilingHeight));
          draw();
        } else {
          // A standing view holds the wall's width across the frame, so at 4:3 it loses height instead: the
          // uppers and the window head were cropped off the top of a picture meant for a client, and stepping the
          // camera back put it behind a tall unit. The still keeps the vertical field he already has on the phone
          // and takes the extra width, so the picture holds exactly what he sees, floor and ceiling included,
          // with more of the run either side instead of less headroom.
          cc.fov = prevFov;
          cc.updateProjectionMatrix();
          draw();
        }
        // toBlob, not toDataURL: toDataURL is synchronous and blocks the page for ~450 ms at this size, which
        // reads as a frozen app in his hand. toBlob hands the same pixels over asynchronously.
        // But toBlob answers null in an Android WebView more often than in a desktop browser, and null was being
        // read as "rendering is not available on this device". It falls back to toDataURL, which is the path every
        // WebView supports, and records which one answered so the failure can be named instead of guessed at.
        const readback = async (): Promise<Blob | null> => {
          const viaBlob = await new Promise<Blob | null>((res) => {
            try { rr.domElement.toBlob((b) => res(b), 'image/png'); } catch { res(null); }
          });
          if (viaBlob && viaBlob.size > 0) { (window as unknown as Record<string, unknown>).__threeLastReadback = 'toBlob'; return viaBlob; }
          try {
            const url = rr.domElement.toDataURL('image/png');
            if (url && url.length > 64) {
              const bin = atob(url.slice(url.indexOf(',') + 1));
              const bytes = new Uint8Array(bin.length);
              for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
              (window as unknown as Record<string, unknown>).__threeLastReadback = 'toDataURL';
              return new Blob([bytes], { type: 'image/png' });
            }
          } catch { /* fall through to null */ }
          (window as unknown as Record<string, unknown>).__threeLastReadback = 'none';
          return null;
        };
        // A readback that throws must not skip the restore below: the canvas would stay at the still's size and the
        // screen would draw the page's frame inside the phone's box.
        let blob: Blob | null = null;
        try { blob = await readback(); } catch { blob = null; }
        rr.setPixelRatio(prevRatio);
        rr.setSize(prev.x, prev.y, false);
        cc.aspect = prevAspect;
        cc.fov = prevFov;
        cc.updateProjectionMatrix();
        if (key && prevMap) {
          key.shadow.map?.dispose();
          key.shadow.map = null;
          key.shadow.mapSize.set(prevMap, prevMap);
          key.shadow.radius = 9;
          rr.shadowMap.needsUpdate = true;
        }
        o.radius = prevRadius;
        o.target.y = prevTargetY;
        draw();
        return blob;
      },
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [presetSignal, layoutKey, data.bounds.minX, data.bounds.maxX, data.bounds.minY, data.bounds.maxY]);

  // orbit, pinch and pan with real pointer events
  useEffect(() => {
    const el = host.current!;
    const pts = new Map<number, { x: number; y: number }>();
    let mode: 'orbit' | 'pinch' | 'pan' | null = null;
    let last = { x: 0, y: 0 };
    let pinchStart = 0;
    let radiusStart = 0;
    // A double tap is a second finger-down within this window, without the first one having dragged the room.
    let lastTapAt = 0;
    let travelled = 0;
    const down = (e: PointerEvent): void => {
      // A second tap that starts within the window of a tap that did not drag the room is a double tap, and it is
      // decided HERE, on the way down: the way up of a touch is where the browser is least predictable (measured: the
      // same two taps zoomed by mouse and did nothing by touch), and a decision taken on the second finger-down cannot
      // be missed by an `up` that arrives late or not at all.
      const tapNow = performance.now();
      if (pts.size === 0 && lastTapAt > 0 && tapNow - lastTapAt < 320) { lastTapAt = 0; zoomBy(0.7); }
      interacting.current = true;
      travelled = 0;
      el.setPointerCapture(e.pointerId);
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 2) {
        const [a, b] = [...pts.values()] as [{ x: number; y: number }, { x: number; y: number }];
        mode = 'pinch';
        pinchStart = Math.hypot(a.x - b.x, a.y - b.y);
        radiusStart = orbit.current.radius;
      } else {
        mode = e.shiftKey || e.button === 2 ? 'pan' : 'orbit';
        last = { x: e.clientX, y: e.clientY };
      }
    };
    const move = (e: PointerEvent): void => {
      if (!pts.has(e.pointerId) || !mode) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const o = orbit.current;
      if (mode === 'pinch' && pts.size >= 2) {
        const [a, b] = [...pts.values()] as [{ x: number; y: number }, { x: number; y: number }];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        // The floor is the fit distance, not 1.2 m: a pinch may not walk the eye into the room.
        const cam = camera.current;
        const zb = cam
          ? zoomBounds(
            { w: mm(data.bounds.maxX - data.bounds.minX), d: mm(data.bounds.maxY - data.bounds.minY), h: mm(project.ceilingHeight ?? 2400) },
            cam.fov,
            cam.aspect,
          )
          : { min: 1.2, max: 40 };
        o.radius = Math.min(zb.max, Math.max(zb.min, (radiusStart * pinchStart) / Math.max(d, 1)));
        draw();
        return;
      }
      const dx = e.clientX - last.x;
      const dy = e.clientY - last.y;
      travelled += Math.abs(dx) + Math.abs(dy);
      last = { x: e.clientX, y: e.clientY };
      if (mode === 'orbit') {
        o.theta -= dx * 0.008;
        // A hard stop at the limit: the view stays where it stopped instead of springing back, so a thumb
        // dragging past it feels the edge and nothing else.
        const c = azClamp.current;
        if (c && preset === 'corner') {
          const TAU = Math.PI * 2;
          let t = o.theta;
          while (t > c.mid + Math.PI) t -= TAU;
          while (t <= c.mid - Math.PI) t += TAU;
          o.theta = Math.min(Math.max(t, c.min), c.max);
        }
        o.phi = Math.min(Math.PI / 2.02, Math.max(0.05, o.phi - dy * 0.006));
      } else {
        const k = o.radius * 0.0016;
        o.target.x -= dx * k * Math.cos(o.theta);
        o.target.z -= dx * k * Math.sin(o.theta);
        o.target.y += dy * k;
        // THE ROOM CANNOT BE DRAGGED OUT OF THE FRAME. The radius was already bounded, but the target was not: a thumb
        // held on the glass walked the kitchen off the edge and left an empty room, which is the one thing a bounded
        // view must not do. The target stays within half the room's own size of the room's centre.
        const cx = (mm(data.bounds.minX) + mm(data.bounds.maxX)) / 2;
        const cz = (planZ(data.bounds.minY) + planZ(data.bounds.maxY)) / 2;
        const cy = mm(project.ceilingHeight ?? 2400) / 2;
        const halfX = Math.max(0.6, (mm(data.bounds.maxX) - mm(data.bounds.minX)) / 2);
        const halfZ = Math.max(0.6, (mm(data.bounds.maxY) - mm(data.bounds.minY)) / 2);
        const halfY = Math.max(0.4, cy);
        o.target.x = Math.min(cx + halfX, Math.max(cx - halfX, o.target.x));
        o.target.z = Math.min(cz + halfZ, Math.max(cz - halfZ, o.target.z));
        o.target.y = Math.min(cy + halfY, Math.max(0.2, o.target.y));
      }
      draw();
    };
    const up = (e: PointerEvent): void => {
      pts.delete(e.pointerId);
      if (pts.size === 0) {
        mode = null;
        // The finger is off: the next frame is the full one, and it is drawn now rather than on the next gesture.
        interacting.current = false;
        draw();
        // Remembered for the next finger-down: a tap that did not drag the room is half of a double tap.
        lastTapAt = travelled < 12 ? performance.now() : 0;
      }
    };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    return () => {
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // tap to select: a click that did not drag picks the unit under the finger
  useEffect(() => {
    const el = host.current!;
    let downAt: { x: number; y: number; t: number } | null = null;
    const down = (e: PointerEvent): void => { downAt = { x: e.clientX, y: e.clientY, t: Date.now() }; };
    const up = (e: PointerEvent): void => {
      if (!downAt) return;
      const moved = Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y);
      const quick = Date.now() - downAt.t < 400;
      downAt = null;
      if (moved > 8 || !quick) return;
      const r = renderer.current, c = camera.current;
      if (!r || !c) return;
      const rect = el.getBoundingClientRect();
      const pointer = new THREE.Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1,
      );
      const ray = new THREE.Raycaster();
      ray.setFromCamera(pointer, c);
      const hits = ray.intersectObjects([...meshes.current.values()] as THREE.Object3D[], false);
      const hit = hits.find((h) => (h.object as THREE.Mesh).userData.unitId);
      const id = hit ? ((hit.object as THREE.Mesh).userData.unitId as string) : null;
      onSelect(id);
      force((n) => n + 1);
    };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointerup', up);
    return () => {
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointerup', up);
    };
  }, [onSelect]);

  if (failed) {
    return (
      <div data-testid="three-failed" style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, textAlign: 'center', background: '#f3efe8', color: '#1f2933', fontSize: 15, lineHeight: 1.6 }}>
        المتصفح ده مش بيدعم العرض ثلاثي الأبعاد (WebGL). المسقط والواجهات شغالين عادي.
      </div>
    );
  }
  /**
   * The tab's display modes, on the picture. Five controls, each at least 44 x 44 CSS px — the size a finger is, not
   * the size a mouse is — and the two that are not built yet say so instead of doing nothing when they are pressed.
   */
  const MODE_LABEL: Record<string, string> = { top: 'مسقط', elevation: 'واجهة', wireframe: 'سلكي', hidden: 'مخفي', flat: 'ملوّن', technical: 'هندسي', lit: 'واقعي' };
  /**
   * The `top` mode's picture. It is `planSvg`'s own string, not a drawing of this component's making, so the plan the
   * 3D tab shows and the plan the room tab shows cannot drift apart: the test compares the two strings byte for byte.
   */
  const topSvg = useMemo(() => (mode === 'top' ? topDrawing(project) : null), [mode, project]);
  /**
   * `elevation`: one wall square on, and the wall is his to pick. The index is the same one the plan and the sheet use,
   * so «حيطة ٢» in the 3D tab and «حيطة ٢» on the paper are the same wall by construction rather than by agreement.
   */
  const walls = wallCount(project);
  const elevSvg = useMemo(
    () => (mode === 'elevation' ? elevationDrawing(project, Math.min(elevWall, walls - 1)) : null),
    [mode, project, elevWall, walls],
  );
  /** The sheet the tab is showing instead of the room: the plan or one elevation, drawn by the 2D line's own code. */
  const sheetSvg = topSvg ?? elevSvg;
  /** Where the sheet is mounted, so the elevation can be cropped to its drawing instead of shown as an A3 page. */
  const sheetHost = useRef<HTMLDivElement>(null);
  /** The copy the zoom transform is applied to. It is INSIDE the host: a transform on the host itself moves its own box
   *  and the drawing then draws over the bar above it, which is what the first zoom did. */
  const sheetScale = useRef<HTMLDivElement>(null);
  /**
   * The elevation's drawing, not the page it is printed on.
   *
   * `elevationSvg` draws the A3 sheet: the wall with its chains and levels, and beside and below it the title block, the
   * notes, the hardware list and the section detail. Fitted to a phone, the sheet made the wall a patch in the middle
   * and the numbers unreadable — measured at 360 CSS px wide, the chain came out at 4 px a glyph. The tab is where he
   * looks at a wall while he works; the page is what the export tab is for. So the tab shows the drawing: the viewBox
   * is narrowed to the ink of everything that is not sheet furniture, measured after the SVG is in the document.
   *
   * The string is never rewritten — the viewBox is set on the mounted copy — so the drawing the tab shows is still the
   * one `elevationSvg` produced, byte for byte, and a change to the sheet changes the tab.
   */
  useEffect(() => {
    if (!elevSvg) return;
    const host = sheetHost.current;
    const svg = host?.querySelector('svg') as SVGSVGElement | null;
    if (!svg || !svg.viewBox?.baseVal) return;
    // Measured after the sheet is in the document, and measured on what is actually shown: every label and the wall
    // itself, with the page's furniture already out of the layout by the style above. A frame computed from the model
    // alone cannot know how wide a level's Arabic label is, and the first two attempts cut labels on one side or the
    // other — «فتحة شباك» on the right, «قمة علوي (1500) · قاع علوي (2300)» on the left, by 258 px.
    // THE LONG LEVEL LABELS WRAP, AND NOTHING IS TAKEN OUT OF THEM. A level's label is a list — «قمة علوي (1500) ·
    // قاع علوي (2300)» — printed on one line, and that one line is what made the drawing small: it stood 258 px outside
    // the frame. Split at its own separators, the same words take two lines and the drawing gains the width back. The
    // words, the numbers and the export are untouched; only the tab's copy wraps.
    for (const t of svg.querySelectorAll('text')) {
      const text = (t.textContent ?? '').trim();
      if (text.length < 16 || !text.includes('·')) continue;
      const parts = text.split('·').map((x) => x.trim()).filter(Boolean);
      if (parts.length < 2) continue;
      const size = Number(t.getAttribute('font-size') ?? '0') || 0;
      const step = size * 1.2;
      const y0 = Number(t.getAttribute('y') ?? '0') || 0;
      // The block stays where the single line was: the first line rises by half the lines added below it.
      while (t.firstChild) t.removeChild(t.firstChild);
      parts.forEach((part, i) => {
        const span = document.createElementNS('http://www.w3.org/2000/svg', 'tspan');
        span.setAttribute('x', t.getAttribute('x') ?? '0');
        span.setAttribute('y', String(y0 + (i - (parts.length - 1) / 2) * step));
        span.textContent = part;
        t.appendChild(span);
      });
    }
    // The measurement is of the sheet's own layout, not of a zoomed copy of it: a pinch must not change the frame.
    const scaled = sheetScale.current;
    const wasTransform = scaled ? scaled.style.transform : '';
    if (scaled) { scaled.style.transform = 'none'; }
    const frame = svg.getBoundingClientRect();
    if (scaled) { scaled.style.transform = wasTransform; }
    if (!frame.width || !frame.height) return;
    const vb = svg.viewBox.baseVal;
    const perPx = vb.width / frame.width;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const add = (r: DOMRect): void => {
      if (!r.width && !r.height) return;
      x0 = Math.min(x0, vb.x + (r.left - frame.left) * perPx);
      y0 = Math.min(y0, vb.y + (r.top - frame.top) * perPx);
      x1 = Math.max(x1, vb.x + (r.right - frame.left) * perPx);
      y1 = Math.max(y1, vb.y + (r.bottom - frame.top) * perPx);
    };
    for (const t of svg.querySelectorAll('text')) {
      if (getComputedStyle(t).display === 'none') continue;
      add(t.getBoundingClientRect());
    }
    for (const wall of svg.querySelectorAll('[data-kind="wall"], [data-kind="opening"], [data-kind="chain-band"], [data-kind="levels"]')) {
      if (getComputedStyle(wall).display === 'none') continue;
      add(wall.getBoundingClientRect());
    }
    if (!Number.isFinite(x0)) return;
    // A margin of 3% of the drawing's own size on every side, symmetric: the same room on the left as on the right, so
    // the wall sits in the middle of the tab rather than against one edge.
    const padX = (x1 - x0) * 0.03, padY = (y1 - y0) * 0.03;
    svg.setAttribute('viewBox', [x0 - padX, y0 - padY, (x1 - x0) + padX * 2, (y1 - y0) + padY * 2].map((n) => n.toFixed(1)).join(' '));
  }, [elevSvg, elevWall]);

  useEffect(() => {
    const el = barRef.current;
    if (!el) return;
    const h = Math.ceil(el.getBoundingClientRect().height) + 16;
    setBarHeight((old) => (Math.abs(old - h) > 1 ? h : old));
  }, [mode, showNumbers, walls]);

  // A new sheet starts fitted: another wall, another mode, the whole drawing.
  useEffect(() => { setSheetZoom(1); setSheetPan({ x: 0, y: 0 }); }, [mode, elevWall]);

  /** The fit: the whole drawing, centred. «ملاءمة» is the way back from any zoom, the way it is in the 3D view. */
  const fitSheet = useCallback(() => { setSheetZoom(1); setSheetPan({ x: 0, y: 0 }); }, []);

  /**
   * Pinch, double-tap and drag on a sheet. The drawing is an SVG, so this is a transform on the copy: no rebuild, no
   * re-render of the drawing itself, and the pan is clamped to the edges so the picture cannot be pushed out of sight.
   */
  useEffect(() => {
    const host = sheetHost.current;
    if (!host || !sheetSvg) return;
    const box = () => host.getBoundingClientRect();
    const clamp = (z: number, p: { x: number; y: number }) => {
      const b = box();
      const minX = Math.min(0, b.width - b.width * z);
      const minY = Math.min(0, b.height - b.height * z);
      return { x: Math.min(0, Math.max(minX, p.x)), y: Math.min(0, Math.max(minY, p.y)) };
    };
    const pts = new Map<number, { x: number; y: number }>();
    let start: { z: number; d: number; pan: { x: number; y: number }; mid: { x: number; y: number } } | null = null;
    let drag: { x: number; y: number; pan: { x: number; y: number } } | null = null;
    let lastTap = 0;
    const dist = () => {
      const [a, b] = [...pts.values()];
      return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
    };
    const mid = () => {
      const [a, b] = [...pts.values()];
      return a && b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } : { x: 0, y: 0 };
    };
    const down = (e: PointerEvent): void => {
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      host.setPointerCapture?.(e.pointerId);
      if (pts.size === 1) {
        const b = box();
        drag = { x: e.clientX - b.left, y: e.clientY - b.top, pan: sheetPanRef.current };
        // A double tap zooms about the point he tapped, so the thing he tapped stays under his finger.
        const now = Date.now();
        if (now - lastTap < 320) {
          const z = sheetZoomRef.current > 1.05 ? 1 : 2;
          const at = { x: e.clientX - b.left, y: e.clientY - b.top };
          setSheetZoom(z);
          setSheetPan(clamp(z, z === 1 ? { x: 0, y: 0 } : { x: at.x - at.x * z, y: at.y - at.y * z }));
          lastTap = 0;
          drag = null;
        } else {
          lastTap = now;
        }
      }
      if (pts.size === 2) {
        start = { z: sheetZoomRef.current, d: dist(), pan: sheetPanRef.current, mid: mid() };
        drag = null;
      }
    };
    const move = (e: PointerEvent): void => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 2 && start) {
        const z = Math.min(4, Math.max(1, (start.z * dist()) / (start.d || 1)));
        const b = box();
        const m = mid();
        const ax = start.mid.x - b.left, ay = start.mid.y - b.top;
        const nx = m.x - b.left, ny = m.y - b.top;
        setSheetZoom(z);
        setSheetPan(clamp(z, { x: start.pan.x + (nx - ax) - ax * (z - start.z), y: start.pan.y + (ny - ay) - ay * (z - start.z) }));
        return;
      }
      if (pts.size === 1 && drag && sheetZoomRef.current > 1) {
        const b = box();
        const nx = e.clientX - b.left, ny = e.clientY - b.top;
        setSheetPan(clamp(sheetZoomRef.current, { x: drag.pan.x + (nx - drag.x), y: drag.pan.y + (ny - drag.y) }));
      }
    };
    const up = (e: PointerEvent): void => {
      pts.delete(e.pointerId);
      if (pts.size < 2) start = null;
      if (pts.size === 0) drag = null;
    };
    host.addEventListener('pointerdown', down);
    host.addEventListener('pointermove', move);
    host.addEventListener('pointerup', up);
    host.addEventListener('pointercancel', up);
    return () => {
      host.removeEventListener('pointerdown', down);
      host.removeEventListener('pointermove', move);
      host.removeEventListener('pointerup', up);
      host.removeEventListener('pointercancel', up);
    };
  }, [sheetSvg, mode, elevWall, sheetZoom, sheetPan]);

  const zoomBar = (
    <div
      data-testid="three-zoom"
      style={{
        // The physical right edge, not the inline end: the shell's own floating buttons («تعديل», «مشكلة واحدة») sit
        // at the inline end, and in this RTL layout that is the left. Measured on a screenshot: the zoom pair landed on
        // top of them.
        position: 'absolute', bottom: 56, right: 8, display: 'flex', flexDirection: 'column', gap: 6, zIndex: 3,
      }}
    >
      {([['zoom-in', 0.7, '+'], ['zoom-out', 1 / 0.7, '−']] as Array<[string, number, string]>).map(([id, factor, label]) => (
        <button
          key={id}
          type="button"
          data-testid={id}
          aria-label={id === 'zoom-in' ? 'تقريب' : 'تبعيد'}
          onClick={() => zoomBy(factor)}
          style={{
            width: 44, height: 44, borderRadius: 12, fontSize: 22, lineHeight: 1,
            border: '1px solid #c9c3b6', background: 'rgba(255,255,255,0.92)', color: '#1f2933',
            touchAction: 'manipulation',
          }}
        >{label}</button>
      ))}
    </div>
  );

  const modeBar = (
    <div
      ref={barRef}
      data-testid="viewmode-bar"
      style={{
        position: 'absolute', top: 8,
        // The shell's «fit» button occupies the start corner; in the wide layout the panel toggle occupies the other.
        // Reserve both corners and let the controls scroll on one finger-sized row instead of overlapping either control
        // or covering the drawing with a second row. The drawing keeps the space below this one-row bar.
        insetInlineStart: 56, insetInlineEnd: 80,
        // «واقعي» must be visible without a scroll, and seven modes plus the numbers do not fit in the 224 px between
        // the shell's own two controls (measured: scrollWidth 352 against clientWidth 224, and the lit button landed at
        // x 264-304 with 16 px of it on screen). Two rows of four show every mode at once.
        display: 'flex', flexWrap: 'wrap', gap: 4, zIndex: 3, direction: 'rtl',
        overflow: 'visible', touchAction: 'manipulation', maxWidth: 224,
      }}
    >
      {/* Only the modes that are built. A control that cannot do anything is worse than a control that is not there:
          it tells the man pressing it that the feature exists and is broken (owner, 31 Dec). The technical drawing is
          on the bar because it is built and it is the mode the tab opens on - without it, «ملوّن» would be a door with
          no way back. The four reserved modes stay in `TAB_MODES`, which is the owner's list, and come back here the
          day their stage says `done`. */}
      {/* «واقعي» comes first, at the right edge where a man looks: the bar has 224 px between the shell's own
          controls and seven buttons of 44 do not fit in it, so the mode the owner asked for sat off the end of a
          scroll he never made. The rest keep their order behind it. */}
      {(['lit', 'technical', ...TAB_MODES.filter((m) => m !== 'lit')] as Presentation[]).filter((m) => PRESENTATIONS[m].stage === 'done').map((m) => {
        const row = PRESENTATIONS[m];
        const ready = row.stage === 'done';
        const on = mode === m;
        return (
          <button
            key={m}
            type="button"
            data-testid={row.testId}
            data-stage={row.stage}
            disabled={!ready}
            aria-pressed={on}
            title={row.note}
            onClick={() => setLocalMode(m)}
            style={{
              minWidth: 40, minHeight: 44, padding: '0 6px', borderRadius: 10, fontSize: 11, lineHeight: 1.1,
              border: on ? '2px solid #2f6fd0' : '1px solid #c9c3b6',
              background: ready ? (on ? '#e8f0fc' : 'rgba(255,255,255,0.92)') : 'rgba(255,255,255,0.55)',
              color: ready ? '#1f2933' : '#8a857c',
              touchAction: 'manipulation',
            }}
          >{MODE_LABEL[m] ?? m}</button>
        );
      })}
      {/* The unit numbers are the customer-to-fitter key, not part of the room, so they get their own switch and it
          starts off: a finished presentation does not show numbers. */}
      <button
        type="button"
        data-testid="three-numbers"
        aria-pressed={showNumbers}
        title="أرقام الوحدات - نفس أرقام المسقط والورق"
        onClick={() => setShowNumbers((v) => !v)}
        style={{
          minWidth: 44, minHeight: 44, padding: '0 10px', borderRadius: 10, fontSize: 12, lineHeight: 1.1,
          border: showNumbers ? '2px solid #1f6f43' : '1px solid #c9c3b6',
          background: showNumbers ? '#e7f4ec' : 'rgba(255,255,255,0.92)',
          color: '#1f2933', touchAction: 'manipulation',
        }}
      >أرقام</button>
    </div>
  );
  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      {/*
        The canvas stays mounted and goes invisible in `top`: unmounting it would give the renderer's context back and
        the next switch would pay for a new one. `visibility: hidden` also takes the pointer handlers out of the way,
        which is what «the orbit does not move the plan» means in practice.
      */}
      <div
        ref={host}
        data-testid="three-view"
        style={{ position: 'absolute', inset: 0, touchAction: 'none', visibility: sheetSvg ? 'hidden' : 'visible' }}
      />
      {sheetSvg ? (
        <div
          data-testid={topSvg ? 'top-plan' : 'elev-plan'}
          style={{
            position: 'absolute', inset: 0, background: '#ffffff', boxSizing: 'border-box',
            // The bar stands at `top: 8` and its controls are 44 high, so nothing of the drawing may start above 60:
            // the first pass put the room's own overall chain (4100) underneath the buttons, measured on a screenshot.
            padding: `${barHeight}px 0 0 0`,
            display: 'flex', flexDirection: 'column', overflow: 'hidden',
          }}
        >
          {/* One row of controls under the bar, so no drawing is ever behind a control: the wall tabs, and «ملاءمة» —
              the whole drawing from any zoom, the way «لقطة كاملة» is the way back in the 3D view. It exists only while
              a sheet is on screen: in the 3D modes it was a row of buttons over the room. */}
          <div data-testid="elev-walls" style={{ display: sheetSvg ? 'flex' : 'none', gap: 6, padding: '4px 8px', direction: 'rtl', flex: '0 0 auto', alignItems: 'center' }}>
            <button
              type="button"
              data-testid="sheet-fit"
              onClick={fitSheet}
              style={{ minWidth: 44, minHeight: 44, padding: '0 10px', borderRadius: 10, fontSize: 12, lineHeight: 1.1, border: '1px solid #c9c3b6', background: 'rgba(255,255,255,0.92)', color: '#1f2933', touchAction: 'manipulation' }}
            >ملاءمة</button>
          {elevSvg ? (
            <>
              {Array.from({ length: walls }, (_, i) => (
                <button
                  key={i}
                  type="button"
                  data-testid={`elev-wall-${i}`}
                  aria-pressed={Math.min(elevWall, walls - 1) === i}
                  onClick={() => setElevWall(i)}
                  style={{
                    minWidth: 44, minHeight: 44, padding: '0 10px', borderRadius: 10, fontSize: 12, lineHeight: 1.1,
                    border: Math.min(elevWall, walls - 1) === i ? '2px solid #2f6fd0' : '1px solid #c9c3b6',
                    background: Math.min(elevWall, walls - 1) === i ? '#e8f0fc' : 'rgba(255,255,255,0.92)',
                    color: '#1f2933', touchAction: 'manipulation',
                  }}
                >{`حيطة ${i + 1}`}</button>
              ))}
            </>
          ) : null}
          </div>
          {/* The sheet is drawn by `planSvg` / `elevationSvg` at its own size and this only makes the picture fill what
              is left of the tab: `meet` takes the smaller of the two ratios, so the whole drawing is on screen and it
              is as large as the space allows. The string itself is inserted untouched, which is the whole point. */}
          <style>{`[data-testid="top-plan"] svg,[data-testid="elev-plan"] svg{display:block;width:100%;height:100%;max-width:100%;max-height:100%}${
            // The page around the drawing is not the drawing: the title block, the notes, the schedules, the legends and
            // the section detail are taken out of the tab's copy. They stay in the string and in the export; here they
            // would only be a caption under a wall he is reading.
            [...SHEET_FURNITURE].map((k) => `[data-testid="elev-plan"] [data-kind="${k}"]{display:none}`).join('')
          }`}</style>
          <div ref={sheetHost} data-testid="sheet-zoom" style={{ flex: '1 1 auto', minHeight: 0, overflow: 'hidden', touchAction: 'none', position: 'relative' }}>
            <div
              ref={sheetScale}
              style={{
                width: '100%', height: '100%',
                transform: `translate(${sheetPan.x}px, ${sheetPan.y}px) scale(${sheetZoom})`,
                transformOrigin: '0 0',
              }}
              dangerouslySetInnerHTML={{ __html: sheetSvg }}
            />
          </div>
        </div>
      ) : null}
      {modeBar}
      {/* The zoom is on screen, not only under two fingers: a pinch is not discoverable, and «الزوم مش شغال» was a
          floor that clamped the pinch away - a button that does nothing would have said so in one press. */}
      {sheetSvg ? null : zoomBar}
    </div>
  );
}
