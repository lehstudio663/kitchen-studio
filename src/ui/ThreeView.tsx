/** A mesh can carry a material array now (a unit body is a carcass with two side faces), and disposing an array as if
 * it were one material throws inside the render and takes the rest of the frame with it. */
function disposeMaterial(m: THREE.Material | THREE.Material[] | undefined): void {
  if (!m) return;
  if (Array.isArray(m)) { for (const x of m) if (x.userData?.shared !== true) x.dispose(); return; }
  if (m.userData?.shared !== true) m.dispose();
}

import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import type { Project } from '../core/types';
import { buildScene, unitBoxMetres, type SceneBox, type SceneKind } from '../render3d/scene';
import { frameToWorld } from '../core/room';
import { worktopOf } from '../core/worktop';
import { framingKey, sceneKeepIds } from '../render3d/keys';
import { colourHex, finishesOf, floorTileRepeat, jointMm as jointOf, splashTileRepeat, tileSize, trimMm as trimOf, type Finishes } from '../core/finish';
import { entryById } from '../core/catalogue';
import { wallFrames } from '../core/room';
import { elevationChain } from '../render2d/elevationSvg';
import { fmtMm } from '../core/format';
import { worktopSlabs } from '../core/worktop';
import { mm } from '../render3d/units';
import { unitFootprint, unitSizeMm } from '../core/units';

/**
 * Vertical field of view for a given frame shape, holding the HORIZONTAL field at 64 degrees.
 *
 * A phone held upright is narrow: a fixed vertical field of view leaves only ~28 degrees across, which is what
 * made the inside view feel cramped. Holding the horizontal field instead keeps the room reading the same on a
 * phone, on a tablet, and in a 4:3 still made for a sheet or a client.
 */
const fovFor = (aspect: number): number => {
  const h = (64 * Math.PI) / 180;
  const v = 2 * Math.atan(Math.tan(h / 2) / Math.max(aspect, 0.2));
  return Math.min(95, Math.max(45, (v * 180) / Math.PI));
};

/**
 * Plan millimetres to world metres, without mirroring the plan.
 *
 * The plan is drawn with y down (wall 0 at the top of the sheet), so a unit at plan (x, y) must land at
 * world (x, z = +y): negating y flipped the whole room, which put wall 1 on the left and wall 3 on the
 * right and made the 3D disagree with the plan. `planZ` is the only place that conversion happens.
 */
const planZ = (planY: number): number => mm(planY);

export type ViewPreset = 'corner' | 'top' | 'eye' | 'front0' | 'front1' | 'front2' | 'front3';

interface Props {
  project: Project;
  selected: string | null;
  onSelect: (id: string | null) => void;
  showCeiling: boolean;
  showWalls: boolean;
  /** The technical view: monochrome, walls you can see through, edges carrying the drawing instead of colour. */
  technical?: boolean;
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


/** Small procedural maps, made once: a brushed direction for aluminium, a grain for the worktop. Flat colours
 *  with a roughness number read as a render preview; a surface needs something in it to be a material. */
function brushedTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 1) {
    const v = 226 + Math.round(Math.random() * 29);
    g.strokeStyle = `rgb(${v},${v},${v})`;
    g.beginPath(); g.moveTo(0, y + 0.5); g.lineTo(128, y + 0.5); g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1, 4);
  return t;
}

function skyTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 16; c.height = 128;
  const g = c.getContext('2d')!;
  const grad = g.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, '#7fb3d9');
  grad.addColorStop(0.55, '#cfe3ef');
  grad.addColorStop(0.78, '#e8e2d4');
  grad.addColorStop(1, '#b9b39f');
  g.fillStyle = grad;
  g.fillRect(0, 0, 16, 128);
  return new THREE.CanvasTexture(c);
}

function stoneTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i += 1) {
    const x = Math.random() * 256, y = Math.random() * 256, r = 0.4 + Math.random() * 2.4;
    const v = 196 + Math.round(Math.random() * 59);
    g.fillStyle = `rgba(${v},${v},${v},0.5)`;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  for (let i = 0; i < 5; i += 1) {
    g.strokeStyle = 'rgba(120,120,120,0.18)';
    g.lineWidth = 0.7 + Math.random() * 1.4;
    g.beginPath();
    let x = Math.random() * 256, y = 0;
    g.moveTo(x, y);
    while (y < 256) { x += (Math.random() - 0.5) * 40; y += 12 + Math.random() * 20; g.lineTo(x, y); }
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(2, 2);
  return t;
}

/**
 * A splashback tile, drawn at the size the client bought.
 *
 * The band wore one photo of long white tiles whatever the finish said, so 60x30 and 30x90 were the same wall and a
 * grey tile came out cream. The canvas holds two tiles across and two down, so a repeat of (length / 2w, height /
 * 2h) lands a joint on every tile module; one cell per canvas would make every tile identical and read as a printed
 * sheet rather than a wall.
 */
/** A seeded random, so the same board draws the same veins on every frame and in every session. */
function seeded(seed: number): () => number {
  let x = seed || 1;
  return () => { x = (x * 1664525 + 1013904223) % 4294967296; return x / 4294967296; };
}

/**
 * A catalogue surface: the board's own face, its veins or grain, and the joint on the tile module.
 *
 * The veins are drawn, not photographed. The textures inside a commercial CAD package are licensed to that package,
 * so a name from a real catalogue is paired with a surface this app makes itself — the name is what he sells with,
 * and the surface has to be faithful without being somebody else's file.
 */
function boardTexture(wMm: number, hMm: number, look: { base: string; vein: string; veins: number; speckle?: number; bands?: number }, jointWanted: number, seedKey: string): THREE.Texture {
  const cellPx = 256;
  const c = document.createElement('canvas');
  c.width = cellPx * 2;
  c.height = Math.max(16, Math.round((cellPx * 2 * hMm) / wMm));
  const g = c.getContext('2d')!;
  let seed = 0;
  for (let i = 0; i < seedKey.length; i += 1) seed = (seed * 31 + seedKey.charCodeAt(i)) % 2147483647;
  const rnd = seeded(seed);
  const joint = Math.max(1.5, (jointWanted * cellPx) / wMm);
  const cw = c.width / 2, ch = c.height / 2;
  g.fillStyle = look.base;
  g.fillRect(0, 0, c.width, c.height);
  // The stone: a few veins that wander, and a speckle for a granite.
  if (look.veins > 0) {
    const count = Math.round(2 + look.veins * 10);
    for (let i = 0; i < count; i += 1) {
      g.strokeStyle = look.vein;
      g.globalAlpha = 0.12 + look.veins * 0.5;
      g.lineWidth = 0.6 + rnd() * (1.2 + look.veins * 3);
      g.beginPath();
      let x = rnd() * c.width, y = rnd() * c.height;
      g.moveTo(x, y);
      for (let k = 0; k < 6; k += 1) { x += (rnd() - 0.5) * c.width * 0.5; y += (rnd() - 0.5) * c.height * 0.4; g.lineTo(x, y); }
      g.stroke();
    }
    g.globalAlpha = 1;
  }
  if (look.speckle) {
    for (let i = 0; i < 1400 * look.speckle; i += 1) {
      g.fillStyle = look.vein;
      g.globalAlpha = 0.25 + rnd() * 0.4;
      const r = 0.4 + rnd() * 1.8;
      g.beginPath(); g.arc(rnd() * c.width, rnd() * c.height, r, 0, Math.PI * 2); g.fill();
    }
    g.globalAlpha = 1;
  }
  // The joint, on the module he bought.
  g.fillStyle = '#B4AFA5';
  for (let i = 0; i < 2; i += 1) {
    for (let j = 0; j < 2; j += 1) {
      g.fillRect(i * cw, j * ch, joint / 2, ch);
      g.fillRect(i * cw, j * ch, cw, joint / 2);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function tileTexture(wMm: number, hMm: number, colour: string, jointWanted = 3): THREE.Texture {
  const cellPx = 192;
  const c = document.createElement('canvas');
  c.width = cellPx * 2;
  c.height = Math.max(16, Math.round((cellPx * 2 * hMm) / wMm));
  const g = c.getContext('2d')!;
  const joint = Math.max(1.5, (jointWanted * cellPx) / wMm); // the joint he picked, at this canvas's scale
  const cw = c.width / 2, ch = c.height / 2;
  g.fillStyle = '#B4AFA5';
  g.fillRect(0, 0, c.width, c.height);
  for (let i = 0; i < 2; i += 1) {
    for (let j = 0; j < 2; j += 1) {
      g.fillStyle = shadeHex(colour, 0.95 + ((i * 7 + j * 13) % 9) / 100);
      g.fillRect(i * cw + joint / 2, j * ch + joint / 2, cw - joint, ch - joint);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** A colour multiplied, kept in its own hue: no two tiles in a real wall carry the same value. */
function shadeHex(hex: string, k: number): string {
  const n = colourHex(hex);
  const r = Math.min(255, Math.round(((n >> 16) & 255) * k));
  const g = Math.min(255, Math.round(((n >> 8) & 255) * k));
  const b = Math.min(255, Math.round((n & 255) * k));
  return `rgb(${r},${g},${b})`;
}

/**
 * One LED strip's geometry, in world space, ready to be merged with the rest. The strips are a light source, not a
 * surface: they are drawn with an emissive colour and no light, because a PointLight or a RectAreaLight per strip
 * would put a real light on every strip in the room and cost the frame rate on his phone for a 8 mm line.
 */
function ledGeometry(poly: { points: { x: number; y: number }[]; holes?: { x: number; y: number }[][]; z0: number; z1: number }): THREE.BufferGeometry {
  const shape = new THREE.Shape(poly.points.map((p) => new THREE.Vector2(mm(p.x), -mm(p.y))).reverse());
  for (const h of poly.holes ?? []) shape.holes.push(new THREE.Path(h.map((p) => new THREE.Vector2(mm(p.x), -mm(p.y))).reverse()));
  const g = new THREE.ExtrudeGeometry(shape, { depth: mm(poly.z1 - poly.z0), bevelEnabled: false });
  g.rotateX(-Math.PI / 2);
  g.translate(0, mm(poly.z0), 0);
  return g.index ? g.toNonIndexed() : g;
}

/** Every strip in the room as one buffer, so the whole room's lighting costs one draw call and not one per strip. */
function mergeGeometries(list: THREE.BufferGeometry[]): THREE.BufferGeometry | null {
  if (!list.length) return null;
  const parts = list.map((g) => ({ g, pos: g.attributes.position!, nor: g.attributes.normal! }));
  let n = 0;
  for (const p of parts) n += p.pos.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
  let o = 0;
  for (const p of parts) {
    pos.set(p.pos.array as Float32Array, o);
    nor.set(p.nor.array as Float32Array, o);
    o += p.pos.count * 3;
    p.g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  return out;
}


/**
 * How much light this kitchen's own front needs to read its own colour. The five light levels were tuned on one
 * finish (`#8C7A55`) and a fixed set cannot be right for a black kitchen and a cream one: measured at the recorded
 * camera, the dark front read (43,34,28) against a design colour of (58,46,34) and the light one (200,194,185)
 * against (216,203,180). This is the correction curve through those three measured points — luminance in, a
 * multiplier out — clamped so no project can be lit into a white blur.
 */
function lightGain(colour: string): number {
  const hex = /^#?([0-9a-f]{6})$/i.exec(colour.trim());
  if (!hex) return 1;
  const n = parseInt(hex[1]!, 16);
  const lin = (c: number): number => { const v = c / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const Y = 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
  const ref = 0.198;
  const dark = Math.max(0, (ref - Y) / ref);
  const light = Math.max(0, (Y - ref) / (1 - ref));
  return Math.min(2.2, Math.max(0.85, 1.03 + 0.9 * dark + 0.36 * light));
}

const APPLIANCE = 0xb9c2c9;
const COLOURS: Record<string, number> = {
  floor: 0xefe9dd,
  ceiling: 0xf7f4ee,
  wall: 0xfbf9f5,
  unit: 0x8c7a55,
  wallunit: 0xfffdf6,
  appliance: 0xb9c2c9,
  corner: 0x8c7a55,
  opening: 0xcfe8f5,
  frame: 0x3b3f43,
  sill: 0xe9e3d6,
};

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
 * Which boxes a preset draws. Exported so a test can hold the rule: looking down into the room (from above or
 * from the corner) must not draw the ceiling, because a roof slab over an open box reads as broken geometry
 * and, in the corner preset, hid the whole kitchen behind a pale panel.
 */
/**
 * In the corner preset the camera stands outside the room looking down in. The two walls between it and the
 * kitchen are drawn at full height, and the near one filled the bottom of the frame as a pale slab that read as
 * a floor lying outside the building (his worst note on 08). Cut away the walls the camera is behind, the way a
 * dollhouse is cut: the same room, minus the panel you are looking through.
 */
export function isNearWall(centre: { x: number; y: number }, roomMid: { x: number; y: number }, cam: { x: number; z: number }): boolean {
  const vx = centre.x - roomMid.x, vy = centre.y - roomMid.y;
  return vx * (cam.x - roomMid.x) + vy * (cam.z - roomMid.y) > 0;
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
/** Print size for the sheet's engineering page: 1600 CSS px at DPR 2 is a 3200 px wide image. */
const PAPER_PX = { w: 1600, h: 1200 };
let lastPaperAt = 0;
export function lastPaperShot(): { dataUrl: string; width: number; height: number } | null {
  return paperShot;
}

export type TechnicalSurface = 'keep' | 'solid' | 'hide';

export function technicalSurface(kind: SceneKind, isAppliance: boolean): TechnicalSurface {
  // Paper: an appliance is white with black lines like everything else. Only glass keeps its own material, because
  // a pane with nothing in it stops reading as a pane.
  if (kind === 'opening') return 'keep';
  if (isAppliance) return 'solid';
  if (kind === 'ceiling') return 'hide';
  return 'solid';
}

export function azimuthArc(
  centres: Array<{ x: number; z: number }>,
  c: { x: number; z: number },
): { min: number; max: number; mid: number } | null {
  const dirs: number[] = [];
  for (const p of centres) {
    const dx = p.x - c.x, dz = p.z - c.z;
    if (Math.hypot(dx, dz) < 0.15) continue;
    dirs.push(Math.atan2(dz, dx));
  }
  if (!dirs.length) return null;
  dirs.sort((a, b) => a - b);
  const TAU = Math.PI * 2;
  let gapAt = 0, gapLen = -1;
  for (let i = 0; i < dirs.length; i++) {
    const a = dirs[i]!;
    const b = i + 1 < dirs.length ? dirs[i + 1]! : dirs[0]! + TAU;
    if (b - a > gapLen) { gapLen = b - a; gapAt = a; }
  }
  if (gapLen <= Math.PI / 3 + 1e-6) return null;
  const margin = (10 * Math.PI) / 180;
  const min = gapAt + margin, max = gapAt + gapLen - margin;
  return { min, max, mid: (min + max) / 2 };
}

/** The cutaway test for this draw: true when a plan position belongs to a wall the camera is behind. */
export function makeCutaway(
  data: { bounds: { minX: number; maxX: number; minY: number; maxY: number } },
  preset: ViewPreset,
  cam: { x: number; z: number } | undefined,
): (xMm: number, yMm: number) => boolean {
  const mid = { x: mm((data.bounds.minX + data.bounds.maxX) / 2), y: planZ((data.bounds.minY + data.bounds.maxY) / 2) };
  return (xMm, yMm) => preset === 'corner' && !!cam && isNearWall({ x: mm(xMm), y: planZ(yMm) }, mid, cam);
}

/**
 * The colour a polygon is drawn in. This used to key the floor on `layer === 'floor'`, which is also the name of
 * the base run's layer — so every base cabinet front, plinth and appliance face in his kitchen was painted the
 * app's floor cream instead of the «بنّي» he chose. The floor is a kind, not a layer.
 */
export function polygonColour(
  poly: { kind: string; layer?: 'floor' | 'wall'; colour?: string; cue?: string; id?: string },
  fin: Finishes,
): number {
  if (poly.colour) return colourHex(poly.colour);
  if (poly.kind === 'floor') return COLOURS.floor!;
  // A leaf is a leaf on a base cabinet and on a wall cabinet alike: one door channel, not one per layer. Everything
  // else keeps the finish it had, so a file written before the channels existed draws exactly as it did.
  const isLeaf = (poly.cue ?? '').includes('front') || (poly.id ?? '').includes('-front');
  if (isLeaf) return colourHex(fin.door.colour);
  return colourHex((poly.layer === 'wall' ? fin.wall : fin.base).colour);
}

export function drawsBox(
  b: { kind: string },
  o: { preset: ViewPreset; showCeiling: boolean; showWalls: boolean },
): boolean {
  // The ceiling used to be hidden in the corner view too, which is the default one: the room read as an open box
    // with light coming from nowhere, and the ceiling switch did nothing there. The switch now means what it says in
    // every preset except «من فوق», where the ceiling would be the whole picture: that camera looks straight down,
    // so a slab over the room covers everything the view exists to show.
    if (b.kind === 'ceiling' && (!o.showCeiling || o.preset === 'top')) return false;
  if (b.kind === 'wall' && !o.showWalls) return false;
  return true;
}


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

export function ThreeView({
  project, selected, onSelect, showCeiling, showWalls, technical = false, swing = 'closed', transparent = false,
  preset, presetSignal, measure, onSize,
}: Props): ReactElement {
  const host = useRef<HTMLDivElement>(null);
  const renderer = useRef<THREE.WebGLRenderer | null>(null);
  const scene = useRef<THREE.Scene | null>(null);
  const camera = useRef<THREE.PerspectiveCamera | null>(null);
  const meshes = useRef(new Map<string, THREE.Mesh>());
  /** Wall boxes with the direction that points away from the room, so a wall between the camera and the
   *  kitchen can be dropped instead of filling the frame (his «مزنوق في وسط المطبخ»). */
  const wallCull = useRef(new Map<string, { centre: THREE.Vector3; outward: THREE.Vector3 }>());
  /**
   * The two materials the technical view shares across every surface. They are one instance by design — hundreds of
   * identical materials is hundreds of shader programs — so they must never be disposed with the mesh that happened
   * to be using them: a disposed shared material renders black, and one rebuild of the scene turned the whole
   * kitchen black.
   */
  const techMats = useRef<{ solid: THREE.MeshBasicMaterial; ghost: THREE.MeshBasicMaterial; door: THREE.MeshBasicMaterial } | null>(null);
  /** The dimension chains of the technical view: one group per wall, so a cut-away wall takes its chain with it. */
  const chain = useRef<THREE.Group | null>(null);
  // Everything standing on a wall goes with the wall: the cabinets are what he was seeing from behind, and the
  // back of a carcase reads worse than nothing at all.
  const boxCull = useRef(new Map<string, { centre: THREE.Vector3; outward: THREE.Vector3 }>());
  // The corner view may not swing round to the back of the kitchen: from there the units stand on the wall the
  // camera is behind, so the cutaway takes them with it and the room reads as an empty white box. The arc is
  // read from where the units actually are — the widest stretch of the plan with no unit in it is where the
  // camera may stand — so a one-wall kitchen and an L have different limits, and a project with no units has
  // no limit at all.
  const azClamp = useRef<{ min: number; max: number; mid: number } | null>(null);
  /** Which display mode the meshes in the scene were built in; a change rebuilds them. */
  const techMode = useRef<boolean | null>(null);
  const shadowKey = useRef<THREE.DirectionalLight | null>(null);
  const windowLight = useRef<THREE.RectAreaLight | null>(null);
  const fillLight = useRef<THREE.DirectionalLight | null>(null);
  const skyLight = useRef<THREE.HemisphereLight | null>(null);
  const sky = useRef(new Map<string, THREE.Mesh>());
  // Where each sky card faces, and whether the corner preset already cut its wall away: a card is only ever
  // wanted when the camera is inside the room looking out through that opening. From outside, the card for the
  // door stood in front of the room as a pale slab lying across the floor.
  const contact = useRef<THREE.Mesh | null>(null);
  const splashLine = useRef<THREE.Mesh | null>(null);
  const skyOut = useRef(new Map<string, { x: number; y: number }>());
  const skyNear = useRef(new Map<string, boolean>());
  const brushed = useRef<THREE.Texture | null>(null);
  const stone = useRef<THREE.Texture | null>(null);
  const skyTex = useRef<THREE.Texture | null>(null);
  const pbr = useRef<{ metal?: THREE.Texture[]; stone?: THREE.Texture[]; wall?: THREE.Texture[]; floor?: THREE.Texture[]; tile?: THREE.Texture[]; leaf?: THREE.Texture[] }>({});
  const orbit = useRef({ theta: Math.PI / 4, phi: Math.PI / 3.2, radius: 8, target: new THREE.Vector3() });
  const tape = useRef<THREE.Line | null>(null);
  /** The name and size card over the picked unit, drawn with the outline and removed with it. */
  const label = useRef<THREE.Sprite | null>(null);
  /** The box drawn round the selected unit: an outline, so picking a unit never changes what it is made of. */
  const outline = useRef<THREE.LineSegments | null>(null);
  /** The four wall numbers, so a unit can be followed from the plan to the 3D by its wall alone. */
  const wallLabels = useRef(new Map<number, THREE.Sprite>());
  const [, force] = useState(0);

  // The inside of a carcass only exists when the view can show it: an open door or a see-through unit.
  // The sheet always shows the inside: doors and drawers open, shelves in place. A technical drawing of a closed
  // kitchen says nothing about how it is made, and that is the one thing this view is for.
  const showsInside = swing !== 'closed' || transparent === true || technical === true;
  const data = useMemo(
    () => buildScene(project, {
      internals: showsInside,
      swing: { mode: technical && swing === 'closed' ? 'all' : swing, unitId: selected },
    }),
    [project, showsInside, swing, selected, technical],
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
    if (skyLight.current) skyLight.current.intensity = 1.15 * gain;
    if (shadowKey.current) shadowKey.current.intensity = 1.0 * gain;
    if (fillLight.current) fillLight.current.intensity = 1.7 * gain;
    if (windowLight.current) windowLight.current.intensity = 4.8 * gain;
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
    let r: THREE.WebGLRenderer;
    try {
      r = new THREE.WebGLRenderer({ antialias: true, alpha: false, preserveDrawingBuffer: true });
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
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    r.setSize(el.clientWidth, el.clientHeight);
    // Film-like tone mapping with a fixed exposure: without it the bright cream walls blew out and the
    // shadows crushed to black, which is what made the view read as a flat sketch.
    RectAreaLightUniformsLib.init();
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.0;
    r.outputColorSpace = THREE.SRGBColorSpace;
    // The composer clears to the renderer's clear colour, so it has to match the scene background or the
    // post-processed view sits on a grey card instead of the room's own tone.
    r.setClearColor(0xffffff, 1);
    r.shadowMap.enabled = true;
    // The shadow does not change when the camera moves, only when the room does: it is re-rendered on a
    // geometry change (see the scene-contents effect), not on every frame.
    r.shadowMap.autoUpdate = false;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    el.appendChild(r.domElement);
    const s = new THREE.Scene();
    // The composer tone-maps everything, the clear colour included, so a plain 0xf3efe8 came out grey. The
    // background is set above 1.0 in linear space so ACES lands it on the room's own cream.
    s.background = new THREE.Color(1.55, 1.47, 1.33);
    // A small procedural room, pre-filtered, so every finish has something to reflect: this is what makes a
    // matt lacquered front read as matt and the marble read as polished.
    const pmrem = new THREE.PMREMGenerator(r);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    s.environment = envTex;
    s.environmentIntensity = 0.3;
    pmrem.dispose();
    const cam = new THREE.PerspectiveCamera(55, el.clientWidth / el.clientHeight, 0.05, 200);
    cam.fov = fovFor(cam.aspect);
    cam.updateProjectionMatrix();
    // Light: a soft sky fill, one shadow-casting key from the window side, and a cool bounce from the
    // opposite wall so a face turned away from the key still has shape instead of going flat.
    // A hard key drew a straight-edged diagonal across the base run and a crease across the floor. The light
    // that makes an interior read is the window, not the key: the key is now a soft top light and the fill is
    // raised so a face turned away from it keeps its shape instead of falling into a shadow with a cut edge.
    const sky = new THREE.HemisphereLight(0xffffff, 0xc9bfae, 0.52 * gainRef.current);
    s.add(sky);
    skyLight.current = sky;
    const dir = new THREE.DirectionalLight(0xfff4e2, 2.6 * gainRef.current);
    dir.position.set(4, 8, 6);
    dir.castShadow = true;
    // 2048 cost four times the fill of 1024 and, on a phone, was the single most expensive thing per frame.
    dir.shadow.mapSize.set(1024, 1024);
    dir.shadow.bias = -0.0006;
    dir.shadow.normalBias = 0.02;
    dir.shadow.radius = 4;
    const sc = dir.shadow.camera;
    sc.near = 0.5; sc.far = 40;
    s.add(dir);
    shadowKey.current = dir;
    const fill = new THREE.DirectionalLight(0xdce7ff, 0.7 * gainRef.current);
    fillLight.current = fill;
    fill.position.set(-6, 5, -4);
    s.add(fill);
    // The light that makes an interior read: a rectangle area light the size of the window, just inside it,
    // pointed into the room. Uniform ambient fills shadows by definition; a big soft source does not.
    const win = new THREE.RectAreaLight(0xfff6e8, 4.8 * gainRef.current, 1.6, 1.2);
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
      for (const sp of wallLabels.current.values()) {
        scene.current?.remove(sp);
        sp.material.map?.dispose();
        sp.material.dispose();
      }
      wallLabels.current.clear();
      if (outline.current) { outline.current.geometry.dispose(); disposeMaterial(outline.current.material as THREE.Material | THREE.Material[]); outline.current = null; }
      r.dispose();
      if (r.domElement.parentElement === el) el.removeChild(r.domElement);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const draw = (): void => {
    const r = renderer.current, s = scene.current, c = camera.current;
    if (!r || !s || !c) return;
    const o = orbit.current;
    const sinPhi = Math.sin(o.phi);
    c.position.set(
      o.target.x + o.radius * sinPhi * Math.cos(o.theta),
      o.target.y + o.radius * Math.cos(o.phi),
      o.target.z + o.radius * sinPhi * Math.sin(o.theta),
    );
    c.lookAt(o.target);
    // Drop the walls the camera is standing outside of: from outside, a near wall hides the whole kitchen.
    for (const [id, w] of wallCull.current) {
      const m = meshes.current.get(id);
      if (!m) continue;
      const outside = w.outward.dot(new THREE.Vector3().subVectors(c.position, w.centre)) > 0.15;
      m.visible = !outside;
    }
    // Every wall that carries units keeps its chain, cut away or not: the drawing is read from one corner, but the
    // numbers are the room's, not the camera's. A wall seen almost edge-on keeps its line and its witness lines but
    // loses its figures: a wall running away from the camera projects its numbers on top of each other, and a row of
    // overlapping figures is worse than a chain you can only read from the other corner.
    if (chain.current) {
      const right = new THREE.Vector3().setFromMatrixColumn(c.matrixWorld, 0).setY(0).normalize();
      for (const wg of chain.current.children) {
        const u = wg.userData.u as THREE.Vector3 | undefined;
        if (!u) continue;
        // A wall that runs away from the camera is drawn in its elevation, not here: its witness lines cross each
        // other in projection and the chain reads as a scaffold of slanted lines. Either the whole chain is legible
        // or it is not drawn at all — half a chain is worse than none.
        wg.visible = Math.abs(u.dot(right)) >= 0.55;
      }
    }
    for (const [id, w] of boxCull.current) {
      const m = meshes.current.get(id);
      if (!m) continue;
      const outside = w.outward.dot(new THREE.Vector3().subVectors(c.position, w.centre)) > 0.05;
      m.visible = !outside;
    }
    // A sky card is only seen from inside the room, through its own opening. From outside it is a pane of sky
    // standing where the wall was cut away, which is what read as a pale slab lying across the floor.
    for (const [id, m] of sky.current) {
      const out = skyOut.current.get(id);
      if (!out) continue;
      const dot = (c.position.x - m.position.x) * out.x + (c.position.z - m.position.z) * out.y;
      m.visible = !skyNear.current.get(id) && dot < 0;
    }
    // One render per update. This used to render here AND schedule a second identical render on the next
    // animation frame, which doubled every frame's cost for a picture that was already on screen.
    r.render(s, c);
  };

  // scene contents: added, updated and disposed by id, never rebuilt wholesale
  useEffect(() => {
    const s = scene.current;
    if (!s) return;
    // The shadow camera is fitted to the room itself: a fixed box either clipped the far wall or spent the
    // whole map on empty floor.
    const k = shadowKey.current;
    if (k) {
      const cx = mm((data.bounds.minX + data.bounds.maxX) / 2);
      const cz = planZ((data.bounds.minY + data.bounds.maxY) / 2);
      const spanX = Math.max(mm(data.bounds.maxX - data.bounds.minX), 1.5);
      const spanZ = Math.max(mm(data.bounds.maxY - data.bounds.minY), 1.5);
      const reach = Math.max(spanX, spanZ) * 0.75 + 1.2;
      k.position.set(cx + reach, 6.5, cz + reach);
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
        w.intensity = 3.2 * Math.max(1, (1.4 / Math.max(width, height)) ** 0.5);
        w.visible = true;
      } else if (w) {
        w.visible = false;
      }
    }
    // Walls the camera is behind are cut away in the corner preset: see isNearWall.
    const cutaway = makeCutaway(data, preset, camera.current?.position);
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
        const nearOpening = cutaway((o.min.x + o.max.x) / 2, (o.min.y + o.max.y) / 2);
        const w = mm(o.max.x - o.min.x), d = mm(o.max.y - o.min.y), h = mm(o.max.z - o.min.z);
        const thinX = w < d;
        const px = mm((o.min.x + o.max.x) / 2), pz = planZ((o.min.y + o.max.y) / 2), py = mm((o.min.z + o.max.z) / 2);
        const m = sky.current.get(o.id);
        const geo = new THREE.PlaneGeometry(1, 1);
        const mesh = m ?? new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: skyTex.current }));
        if (!m) { s.add(mesh); sky.current.set(o.id, mesh); } else geo.dispose();
        mesh.visible = !nearOpening;
        {
          const cx0 = (o.min.x + o.max.x) / 2, cy0 = (o.min.y + o.max.y) / 2;
          const vx = cx0 - roomMid.x, vy = cy0 - roomMid.y;
          const len = Math.hypot(vx, vy) || 1;
          skyOut.current.set(o.id, { x: vx / len, y: vy / len });
          skyNear.current.set(o.id, nearOpening);
        }
        mesh.scale.set(Math.max(w, d) + 0.6, h + 0.6, 1);
        // The pane belongs in the middle of the wall's thickness, not 450 mm outside it: proud of the wall it
        // floated in front of the room as a pale rectangle (his "window proud of the wall" and, from the corner
        // view, a slab lying outside the building).
        if (thinX) { mesh.position.set(px, py, pz); mesh.rotation.set(0, Math.PI / 2, 0); }
        else { mesh.position.set(px, py, pz); mesh.rotation.set(0, 0, 0); }
      }
    }
    const wanted = new Map<string, SceneBox>();
    // A window that is only a pale rectangle reads as a model, not as a window. Every opening gets a frame
    // round it and a sill under it, sized off the opening itself: 60 mm bars, 20 mm proud of the wall each
    // side, and a 120 mm sill pushed into the room on the side the room is on.
    for (const b of data.boxes) {
      if (b.kind !== 'opening') continue;
      if (isDoorway(b)) continue;
      if (cutaway((b.min.x + b.max.x) / 2, (b.min.y + b.max.y) / 2)) continue;
      const spanX = b.max.x - b.min.x;
      const spanY = b.max.y - b.min.y;
      const throughX = spanX <= spanY;
      const bar = 60;
      // The bars stand 10 mm proud of each face of the wall: flush with the plaster they were hidden by the
      // glass the moment it was given a thickness.
      const proud = 10;
      const inner = { ...b };
      const box = (id: string, kind: 'frame' | 'sill', x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): void => {
        wanted.set(id, { id, kind, min: { x: x0, y: y0, z: z0 }, max: { x: x1, y: y1, z: z1 } });
      };
      if (throughX) {
        const x0 = b.min.x - proud, x1 = b.max.x + proud;
        box(`${b.id}-f0`, 'frame', x0, b.min.y, b.max.z - bar, x1, b.max.y, b.max.z);
        box(`${b.id}-f1`, 'frame', x0, b.min.y, b.min.z, x1, b.max.y, b.min.z + bar);
        box(`${b.id}-f2`, 'frame', x0, b.min.y, b.min.z, x1, b.min.y + bar, b.max.z);
        box(`${b.id}-f3`, 'frame', x0, b.max.y - bar, b.min.z, x1, b.max.y, b.max.z);
        const into = roomMid.x < b.min.x ? -1 : 1;
        const sx = into < 0 ? b.min.x - 120 : b.max.x;
        box(`${b.id}-sill`, 'sill', sx, b.min.y, b.min.z - 30, sx + 120, b.max.y, b.min.z + 10);
      } else {
        const y0 = b.min.y - proud, y1 = b.max.y + proud;
        box(`${b.id}-f0`, 'frame', b.min.x, y0, b.max.z - bar, b.max.x, y1, b.max.z);
        box(`${b.id}-f1`, 'frame', b.min.x, y0, b.min.z, b.max.x, y1, b.min.z + bar);
        box(`${b.id}-f2`, 'frame', b.min.x, y0, b.min.z, b.min.x + bar, y1, b.max.z);
        box(`${b.id}-f3`, 'frame', b.max.x - bar, y0, b.min.z, b.max.x, y1, b.max.z);
        const into = roomMid.y < b.min.y ? -1 : 1;
        const sy = into < 0 ? b.min.y - 120 : b.max.y;
        box(`${b.id}-sill`, 'sill', b.min.x, sy, b.min.z - 30, b.max.x, sy + 120, b.min.z + 10);
      }
      void inner;
    }
    for (const b of data.boxes) {
      // The from-above preset is the one he will use to read a whole layout, and a roof slab over an open box
      // read as broken geometry. Looking down, the ceiling comes off whatever the toggle says.
      if (!drawsBox(b, { preset, showCeiling, showWalls })) continue;
      if (b.kind === 'wall' && cutaway((b.min.x + b.max.x) / 2, (b.min.y + b.max.y) / 2)) continue;
      wanted.set(b.id, b);
    }
    // Contact shading, baked into the geometry: a band of floor just outside each base unit's footprint,
    // black with an alpha ramp from the unit outwards. Every surface used to meet every other at one flat
    // value, which is what made the view read as a sketch. A screen-space AO pass would be the other route,
    // but SSAOPass and GTAOPass both render a blank canvas on the software GL this is checked on, and a
    // shading pass that cannot be seen in a frame is not a fix.
    {
      const on = contactWanted();
      if (!on) {
        if (contact.current) { s.remove(contact.current); contact.current.geometry.dispose(); contact.current = null; }
      } else {
        const pos: number[] = [];
        const uv: number[] = [];
        const band = 0.09;
        const wallBand = 0.09;
        const y = 0.002;
        const push = (ax: number, az: number, bx: number, bz: number, ox: number, oz: number): void => {
          const d = band;
          const p1 = [ax, y, az], p2 = [bx, y, bz];
          const p3 = [bx + ox * d, y, bz + oz * d], p4 = [ax + ox * d, y, az + oz * d];
          pos.push(...p1, ...p2, ...p3, ...p1, ...p3, ...p4);
          uv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
        };
        const walls = [...wanted.values()].filter((w) => w.kind === 'wall');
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
              strip(a - wallBand, a - wallBand, a, a);
              strip(c, c, c + wallBand, c + wallBand);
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
              strip(a - wallBand, a - wallBand, a, a);
              strip(c, c, c + wallBand, c + wallBand);
              pos.push(xf, y1, a, xf, y1, c, xf, y1 + wallBand, c, xf, y1, a, xf, y1 + wallBand, c, xf, y1 + wallBand, a);
              uv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
            }
          }
        }
        if (!contact.current) {
          const cv = document.createElement('canvas');
          cv.width = 4; cv.height = 64;
          const g2 = cv.getContext('2d');
          if (g2) {
            const grd = g2.createLinearGradient(0, 0, 0, 64);
            grd.addColorStop(0, 'rgba(0,0,0,0)');
            grd.addColorStop(1, 'rgba(0,0,0,1)');
            g2.fillStyle = grd;
            g2.fillRect(0, 0, 4, 64);
          }
          const tex = new THREE.CanvasTexture(cv);
          const mat = new THREE.MeshBasicMaterial({
            map: tex, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide,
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
      }
    }
    // Corner extrusions and the marble slabs live in the same map but are not boxes: without their ids here
    // they were disposed and rebuilt on every update, including a plain selection change.
    const keep = sceneKeepIds(data, project);
    // remove what is gone
    for (const [id, mesh] of meshes.current) {
      if (!wanted.has(id) && !keep.has(id)) {
        s.remove(mesh);
        mesh.geometry.dispose();
        disposeMaterial(mesh.material as THREE.Material | THREE.Material[]);
        meshes.current.delete(id);
      }
    }
    // The technical view is a different material set, so switching it rebuilds the meshes rather than leaving the
    // ones already in the scene in the old colours.
    if (techMode.current !== technical) {
      for (const [, m] of meshes.current) s.remove(m);
      meshes.current.clear();
      techMode.current = technical;
    }
    // add or update
    for (const [id, b] of wanted) {
      const isWallUnit = b.layer === 'wall';
      // A «فاصل» spacer and the hood duct are stored under the appliance category, so every filler in his
      // design was drawn in brushed grey metal: the olive-brown / grey-blue / brown run he saw. A filler is
      // carcass, not an appliance, so it takes the unit's own finish.
      const owner = b.unitId !== undefined ? project.units.find((u) => u.id === b.unitId) : undefined;
      const isAppliance = owner?.category === 'appliance' && owner.panel !== true
        && !!owner.applianceKind && owner.applianceKind !== 'duct' && owner.applianceKind !== 'sink';
      // Each appliance reads as itself, not as the run it stands in: a fridge is steel, a hob is black glass, a
      // washer is white enamel. One steel colour for all of them made a brown tall unit look like a cabinet.
      const APPLIANCE_LOOK: Record<string, { colour: number; roughness: number; metalness: number }> = {
        fridge: { colour: 0xc8ced4, roughness: 0.22, metalness: 0.85 },
        hood: { colour: 0xc8ced4, roughness: 0.25, metalness: 0.8 },
        washer: { colour: 0xf2f2f0, roughness: 0.35, metalness: 0.1 },
        cooker: { colour: 0x1b1b1d, roughness: 0.12, metalness: 0.2 },
      };
      const look = owner?.applianceKind ? APPLIANCE_LOOK[owner.applianceKind] : undefined;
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
        // A 3 mm bevel on every box: a highlight runs along a door edge instead of ending at nothing.
        // Walls, the floor and the ceiling take a plain box: a bevel is cut INTO the unit cube, so two wall
        // pieces that meet at an opening each came up a few millimetres short and left a vertical sliver of the
        // clear colour between them. That sliver was the bright white stripe down the wall beside the window.
        const geo = (b.kind === 'wall' || b.kind === 'ceiling' || b.kind === 'floor')
          ? new THREE.BoxGeometry(1, 1, 1)
          : (new RoundedBoxGeometry(1, 1, 1, 2, 0.003) as unknown as THREE.BoxGeometry);
        // A cabinet front is a material, not a colour: brushed aluminium is metal with a direction in it.
        // Brushed aluminium is a metal, so only an appliance gets the brushed map. On a lacquered panel it
        // read as a sheet of glass: he said not one base unit in his design is glass, and the brown run was
        // answering the light like one. A panel is matt lacquer with no map at all.
        const mat = isAppliance
          ? new THREE.MeshPhysicalMaterial({
              color: colour, roughness: 0.42, metalness: 0.25,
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
                  color: 0xffffff, roughness: 0.06, metalness: 0, transparent: true, opacity: 0.22,
                  side: THREE.DoubleSide, depthWrite: false,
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
        mesh.userData.tech = technicalSurface(b.kind, isAppliance);
        mesh.castShadow = b.kind === 'unit';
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
      // In the technical view this mesh is on the shared grey, so writing its finish colour here would repaint every
      // surface in the room: it is one material by design, and it is the reason the fronts came back cream.
      if (!technical && b.kind !== 'opening' && !Array.isArray(mesh.material)) mat.color.setHex(colour);
      // A body carries two materials: the ends answer to the sides channel, the rest to the carcass.
      if (!technical && Array.isArray(mesh.material)) {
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
        if (!technical && mesh.userData.sig !== sig) {
          const old = mesh.material as THREE.MeshStandardMaterial;
          const gloss = fin.gloss.wall === 'gloss' ? 0.14 : fin.gloss.wall === 'satin' ? 0.34 : 0.62;
          let mat: THREE.MeshStandardMaterial;
          if (bs.kind === 'tile') {
            const e = entryById(bs.catalogueId);
            mat = new THREE.MeshStandardMaterial({
              map: e ? boardTexture(ts.w, ts.h, e.look, jointOf(bs.jointMm), e.id) : tileTexture(ts.w, ts.h, bs.colour, jointOf(bs.jointMm)),
              roughness: gloss, metalness: 0.02,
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
        // The joint sits on the tile module, so the band is counted in tiles rather than one stretched photo.
        if (!technical) {
          const m = mesh.material as THREE.MeshStandardMaterial;
          const rep = splashTileRepeat(along1 - along0, height, bs);
          if (m.map) m.map.repeat.set(rep.x, rep.y);
        }
        const mid = (along0 + along1) / 2;
        const at = frameToWorld(f, mid, 3);
        mesh.scale.set(mm(along1 - along0), mm(height), 0.02);
        mesh.position.set(mm(at.x), mm(worktopTop + height / 2), planZ(at.y));
        mesh.rotation.set(0, Math.atan2(-f.u.y, f.u.x), 0);

        // The top edge of a tiled band is a cut tile, and every install he has seen covers it with an aluminium trim.
        // Without it the band ends in a raw line at the underside of the wall units. Only tiles get one: a painted
        // band and the bare wall have no edge to cap.
        let trim = meshes.current.get(trimKey);
        const wantsTrim = bs.kind === 'tile' && height >= 40;
        if (!wantsTrim) {
          if (trim) { s.remove(trim); trim.geometry.dispose(); disposeMaterial(trim.material as THREE.Material | THREE.Material[]); meshes.current.delete(trimKey); }
        } else {
          if (!trim) {
            trim = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.34, metalness: 0.72 }));
            trim.name = trimKey;
            trim.castShadow = false;
            trim.receiveShadow = false;
            s.add(trim);
            meshes.current.set(trimKey, trim);
          }
          const tm = trim.material as THREE.MeshStandardMaterial;
          if (!technical) tm.color.setHex(bs.trimColour === 'white' ? 0xF2F1EC : colourHex(fin.glassFrame.colour));
          const capH = trimOf(bs.trimMm);
          // 14 mm off the wall, not 3: at the band's own depth the trim sat inside the tile and was never seen.
          const atTrim = frameToWorld(f, mid, 14);
          trim.scale.set(mm(along1 - along0), mm(capH), 0.012);
          trim.position.set(mm(atTrim.x), mm(worktopTop + height - capH / 2), planZ(atTrim.y));
          trim.rotation.set(0, Math.atan2(-f.u.y, f.u.x), 0);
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
            if (!technical) cm.color.setHex(bs.trimColour === 'white' ? 0xF2F1EC : colourHex(fin.glassFrame.colour));
            const atCap = frameToWorld(f, want.along, 8);
            cap.scale.set(0.012, mm(height), 0.026);
            cap.position.set(mm(atCap.x), mm(worktopTop + height / 2), planZ(atCap.y));
            cap.rotation.set(0, Math.atan2(-f.u.y, f.u.x), 0);
          }
        }
      }
    }
    // corner units as extruded footprints
    const ledGeos: THREE.BufferGeometry[] = [];
    for (const poly of data.polygons) {
      // Every LED strip — under a wall unit, inside a glazed bay, at the top of a glass door — is drawn, but not
      // as its own mesh: they are collected here and merged into one emissive mesh after the loop. A strip is a
      // light source, so it carries its own colour and no light: a PointLight per strip would be real lighting in
      // every unit of the room, which is the frame rate on his phone spent on an 8 mm line.
      if ((poly.cue ?? '').includes('led')) {
        ledGeos.push(ledGeometry(poly));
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
      if (!mesh) {
        // The shape is drawn in a y-down plane, so it is mirrored in y to land on z = +plan y; reversing the
        // point order restores the winding the mirror would otherwise turn inside out.
        const shape = new THREE.Shape(poly.points.map((p) => new THREE.Vector2(mm(p.x), -mm(p.y))).reverse());
        for (const h of poly.holes ?? []) shape.holes.push(new THREE.Path(h.map(p => new THREE.Vector2(mm(p.x), -mm(p.y))).reverse()));
        const geo = new THREE.ExtrudeGeometry(shape, { depth: mm(poly.z1 - poly.z0), bevelEnabled: false });
        // Physical, not Standard: a lacquered door answers the room with a coat of its own, and that sheen along
        // the edge is most of what makes a door read as a door in a photograph.
        const isGlass = (poly.cue ?? '').includes('glass');
        // A glazed leaf is glass, not a white plate: a pale pane in front of a pale wall reads as a hole. It carries
        // its own tint, a low roughness and a strong reflection, and its colour is never overwritten by a finish.
        const mat = isGlass
          ? new THREE.MeshPhysicalMaterial({
              color: 0xb9c9d2, roughness: 0.04, metalness: 0.15, transparent: true, opacity: 0.62,
              envMapIntensity: 2.4, side: THREE.DoubleSide,
            })
          : new THREE.MeshPhysicalMaterial({ roughness: poly.metal ? .34 : .85, metalness: poly.metal ?? .05 });
        mesh = new THREE.Mesh(geo, mat);
        mesh.name = poly.id;
        mesh.castShadow = poly.unitId !== undefined;
        mesh.receiveShadow = true;
        mesh.rotation.x = -Math.PI / 2;
        mesh.position.set(0, mm(poly.z0), 0);
        mesh.userData.sig = sig;
        s.add(mesh);
        meshes.current.set(poly.id, mesh);
      }
      mesh.userData.unitId = poly.unitId ?? null;
      const material = mesh.material as THREE.MeshStandardMaterial;
      // The technical pass has swapped this mesh onto the shared grey material, so writing the finish colour here
      // would tint every grey surface in the room at once.
      const glassPoly = (poly.cue ?? '').includes('glass');
      if (!technical && !glassPoly) material.color.setHex(polygonColour(poly, fin));
      if (!glassPoly) {
        material.roughness = poly.metal ? 0.22 : (poly.layer === 'floor' ? 0.88 : 0.9);
        material.metalness = poly.metal ?? 0.02;
      }
      // A leaf is lacquer: matt, satin or gloss, with a clear coat that catches the window. The flat 0.9 above is
      // chalk, and chalk is what made every door in the view read as painted cardboard.
      if (!technical && ((poly.cue ?? '').includes('front') || (poly.id ?? '').includes('-front'))) {
        const pm = material as THREE.MeshPhysicalMaterial;
        pm.roughness = fin.gloss.fronts === 'gloss' ? 0.14 : fin.gloss.fronts === 'satin' ? 0.28 : 0.42;
        pm.metalness = 0;
        if ('clearcoat' in pm) {
          pm.clearcoat = fin.gloss.fronts === 'matt' ? 0.3 : 0.75;
          pm.clearcoatRoughness = fin.gloss.fronts === 'gloss' ? 0.06 : 0.22;
          pm.envMapIntensity = 1.35;
        }
        // The relief and the gloss variation of a real veneer, without its photograph: the colour stays his, the
        // surface stops being a flat fill. This is the difference between a painted board and a door.
        const leafSet = pbr.current?.leaf;
        if (leafSet) {
          pm.normalMap = leafSet[2] ?? null;
          pm.normalScale = new THREE.Vector2(0.18, 0.18);
          // No roughness map on the leaf: the veneer's map is dark, and multiplied into the base it turned a matt
          // front into a mirror that reflected the white room and read as grey. The relief is the veneer's; the
          // gloss is the setting he picked.
          // The map MULTIPLIES the roughness above, so a dark veneer map turned every leaf into a mirror and the
          // window's reflection washed the colour out to grey. The base roughness carries the setting; the map only
          // varies it.
          pm.roughness = fin.gloss.fronts === 'gloss' ? 0.55 : fin.gloss.fronts === 'satin' ? 0.8 : 0.95;
          // A matt lacquer that mirrors the room reads as brushed metal, and a warm brown went grey under it. The
          // coat is what the gloss setting buys; on a matt front it is almost nothing.
          pm.envMapIntensity = fin.gloss.fronts === 'gloss' ? 1.1 : fin.gloss.fronts === 'satin' ? 0.55 : 0.22;
          pm.clearcoat = fin.gloss.fronts === 'matt' ? 0.12 : 0.7;
          pm.needsUpdate = true;
        }
      }
      // The floor is a polygon, not a box, so the tile he picked is dressed here. It was one flat colour, and the
      // tile size in the materials tab changed a number and nothing on the floor. The extrusion's UVs are the plan
      // in metres, so the repeat is 1 / (2 x the tile in metres) rather than a count per slab.
      if (poly.kind === 'floor' && !technical) {
        const fsig = `${fin.floor.kind}|${fin.floor.colour}|${fin.floor.tileMm}|${fin.floor.jointMm}|${fin.floor.catalogueId ?? ''}`;
        if (mesh.userData.fsig !== fsig) {
          const old = mesh.material as THREE.MeshStandardMaterial;
          const tile = Math.max(0.05, (fin.floor.tileMm || 600) / 1000);
          mesh.material = new THREE.MeshStandardMaterial({
            map: fin.floor.kind === 'tile'
              ? (() => {
                const e = entryById(fin.floor.catalogueId);
                return e
                  ? boardTexture(fin.floor.tileMm, fin.floor.tileMm, e.look, jointOf(fin.floor.jointMm), e.id)
                  : tileTexture(fin.floor.tileMm, fin.floor.tileMm, fin.floor.colour, jointOf(fin.floor.jointMm));
              })()
              : null,
            color: colourHex(fin.floor.colour),
            roughness: fin.gloss.floor === 'gloss' ? 0.12 : fin.gloss.floor === 'satin' ? 0.3 : 0.6,
            metalness: 0.02,
            side: THREE.DoubleSide,
          });
          const fm = mesh.material as THREE.MeshStandardMaterial;
          if (fm.map) fm.map.repeat.set(1 / (2 * tile), 1 / (2 * tile));
          mesh.userData.fsig = fsig;
          if (old?.userData?.shared !== true) { old.map?.dispose(); old.dispose(); }
        }
      }

      // These write the material's colour, so they must never reach the technical view's shared grey: one sink body
      // and one LED strip multiplied onto it darkened every surface in the room until it rendered black.
      if (!technical && poly.cue?.startsWith('sink-body')) material.color.multiplyScalar(.72);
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
      if (technical) {
        ledGeo.dispose();
      } else {
        const ledMat = new THREE.MeshStandardMaterial({ color: 0xfff2b0, emissive: 0xfff2b0, emissiveIntensity: 0.85, roughness: 0.9, metalness: 0 });
        const ledMesh = new THREE.Mesh(ledGeo, ledMat);
        ledMesh.name = 'led-strips';
        ledMesh.castShadow = false;
        ledMesh.receiveShadow = false;
        s.add(ledMesh);
        meshes.current.set('led-strips', ledMesh);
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
        const geo = new THREE.ExtrudeGeometry(shape, { depth: mm(slab.z1 - slab.z0), bevelEnabled: false });
        mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0xcdbf9f, roughness: 0.3, metalness: 0.04, map: stone.current }));
        mesh.rotation.x = -Math.PI / 2;
        mesh.position.set(0, mm(slab.z0), 0);
        mesh.userData.sig = sig;
        s.add(mesh);
        meshes.current.set(key, mesh);
      }
      // The slab wears the stone he picked. It was built with one fixed cream and a stone map, so the worktop
      // colour in the materials tab never reached the 3D: a client could choose black granite and see cream.
      if (!technical) {
        const m = mesh.material as THREE.MeshStandardMaterial;
        m.color.setHex(colourHex(fin.worktop.colour));
        m.roughness = fin.gloss.worktop === 'gloss' ? 0.1 : fin.gloss.worktop === 'satin' ? 0.26 : 0.62;
        m.metalness = fin.gloss.worktop === 'gloss' ? 0.08 : 0.03;
        // A stone top is polished: the reflection of the window in it is what separates marble from a white board.
        if ('clearcoat' in m) {
          (m as THREE.MeshPhysicalMaterial).clearcoat = 1;
          (m as THREE.MeshPhysicalMaterial).clearcoatRoughness = fin.gloss.worktop === 'gloss' ? 0.04 : 0.2;
        }
        m.envMapIntensity = 1.6;
        // The stone's own relief and polish, from the CC0 marble set the view already loaded: veins you can see
        // because the light breaks on them, not because a colour was painted in.
        const stoneSet = pbr.current?.stone;
        if (stoneSet) {
          m.normalMap = stoneSet[2] ?? null;
          m.normalScale = new THREE.Vector2(0.45, 0.45);
          m.roughnessMap = stoneSet[1] ?? null;
          m.needsUpdate = true;
        }
      }
    }
    // The technical view is a display mode, not a second drawing: the same geometry and the same camera, with the
    // finish colour taken off every surface and the edges drawn instead. His reference drawing is grey on white,
    // not blue — near-white walls you can see through, light grey carcasses, thin grey lines — so the room reads as
    // a box cut open and every partition inside it. It runs over every mesh the build made (boxes, extruded
    // footprints, worktop slabs, the splashback) so no surface is left in its finish colour, and it is applied
    // once per mesh: the effect also re-runs for selection and presets, which must not stack outlines.
    // The last drawing's chains come out of the scene whatever this render is. This used to sit inside the technical
    // block, so switching the drawing off left its dimensions hanging over a coloured kitchen: a switch that lies
    // about what it switched. The numbers themselves are `elevationChain()` — the same function the printed
    // elevations use — so a width on the sheet and a width in this view cannot disagree.
    if (chain.current) {
      s.remove(chain.current);
      chain.current.traverse((ob) => {
        const sp = ob as THREE.Sprite;
        if (sp.isSprite) { sp.material.map?.dispose(); sp.material.dispose(); }
      });
      chain.current = null;
    }
    // Paper: the technical view is a sheet, so the room's cream background and its filmic tone curve come off while
    // it is on. ACES on a white background lands it on light grey, which is exactly the "dim render" look.
    {
      const rr = renderer.current;
      if (rr) {
        rr.toneMapping = technical ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
        rr.toneMappingExposure = technical ? 1 : 1.0;
      }
      const ss = scene.current;
      if (ss) ss.background = technical ? new THREE.Color(1, 1, 1) : new THREE.Color(1.55, 1.47, 1.33);
    }
    if (technical) {
      // One grey for every surface, walls included: his reference has solid grey walls, and a wall drawn as a
      // see-through plane shows its own back face through its front and reads as two planes instead of a room.
      if (!techMats.current) {
        // Lambert, not Standard: a standard material puts a broad specular highlight on the floor and it read as a
        // white pool of light in the middle of a drawing that has no lighting in it. A drawing is shaded, not lit.
        // Basic, not Lambert: a drawing has no light in it. White faces and black edges is the whole idea — the
        // Lambert version carried a grey wash that made the view read as a dim render of a kitchen rather than a
        // sheet, and he judges this view against a paper drawing.
        const mk = (o: THREE.MeshBasicMaterialParameters): THREE.MeshBasicMaterial => {
          const m = new THREE.MeshBasicMaterial(o);
          m.userData.shared = true;
          return m;
        };
        techMats.current = {
          solid: mk({ color: 0xffffff, side: THREE.DoubleSide }),
          // See-through carcasses: white at low opacity, so a shelf behind it still reads and the unit keeps its
          // shape. A front stays opaque: a glass door is the glass unit's job, not this switch.
          ghost: mk({ color: 0xffffff, side: THREE.DoubleSide, transparent: true, opacity: 0.18, depthWrite: false }),
          door: mk({ color: 0xffffff, side: THREE.DoubleSide }),
        };
      }
      const { solid, ghost, door } = techMats.current;
      const edge = new THREE.LineBasicMaterial({ color: 0x111111 });
      for (const [, m] of meshes.current) {
        const surface = (m.userData.tech ?? 'solid') as TechnicalSurface;
        if (surface === 'keep') continue;
        if (surface === 'hide') {
          // Open-topped, like the drawing he sent: no lid at all, not a lid in outline.
          m.visible = false;
          continue;
        }
        // The material is re-applied on every run rather than once: a mesh rebuilt by a later change comes back on
        // its own finish material, and a flag that says "already done" leaves it in colour. The outline is what has
        // to be added once, and it is found by name so a second pass cannot stack a second set of lines.
        const isFront = m.userData.unitId !== undefined && /-front\d+$/.test(m.name);
        m.material = isFront ? door : (transparent ? ghost : solid);
        // A drawing has no shading: the outlines carry the form, and a shadow under a unit only muddies the line.
        m.castShadow = false;
        m.receiveShadow = false;
        if (!m.getObjectByName(`${m.name}-edges`)) {
          const lines = new THREE.LineSegments(
            new THREE.EdgesGeometry(m.geometry as THREE.BufferGeometry, 25), edge,
          );
          lines.name = `${m.name}-edges`;
          m.add(lines);
        }
      }
      // The chains belong to the drawing. Built only in the technical view, and the block above has already taken
      // the last one out of the scene: turning the drawing off and finding its dimensions still hanging over a
      // coloured kitchen is a switch that lies about what it switched.
      if (technical) {
        const g = new THREE.Group();
        // A drawing puts the chains round the edge of the geometry: the first row just above the wall top, the rest
        // above it at one equal spacing, and the most detailed row nearest the drawing with the totals outward.
        const wallTop = mm(project.ceilingHeight);
        const ROW = 0.22;
        const rowY = (row: number): number => wallTop + 0.22 + row * ROW;
        const lineMat = new THREE.LineBasicMaterial({ color: 0x39434D, transparent: true, opacity: 0.85 });
        const frames3 = wallFrames(project.room);
        const centre = project.room.reduce((a, q) => ({ x: a.x + q.x / project.room.length, y: a.y + q.y / project.room.length }), { x: 0, y: 0 });
        for (const f of frames3) {
          const segs = elevationChain(project, f.index);
          if (!segs.length) continue;
          const wg = new THREE.Group();
          // The chain stands outside the room, on the far side of the wall from its own interior.
          const inward = Math.sign((centre.x - f.a.x) * f.n.x + (centre.y - f.a.y) * f.n.y) || 1;
          const out = -inward;
          const at = (along: number, y: number): THREE.Vector3 => {
            const p = frameToWorld(f, along, out * 120);
            return new THREE.Vector3(mm(p.x), y, planZ(p.y));
          };
          // One row per height band, nearest the drawing first — the base run, then the wall units at each height
          // they stand at — and the wall's own length as a single piece outermost. Three different subdivisions of
          // the same wall with nothing to tell them apart is a drawing that cannot be read; a total is one piece
          // that says what the rows above it add up to.
          const tiers = [...new Set(segs.map((q) => q.tier))].sort((a, b) => a - b);
          const rows: Array<{ own: Array<{ x0: number; x1: number }> }> = tiers.map((tier) => ({
            own: segs.filter((q) => q.tier === tier).sort((a, b) => a.x0 - b.x0),
          }));
          rows.push({ own: [{ x0: 0, x1: f.length }] });
          const breaks = new Set<number>();
          rows.forEach((row, i) => {
            const y = rowY(i);
            const pts: THREE.Vector3[] = [];
            for (const q of row.own) { pts.push(at(q.x0, y), at(q.x1, y)); breaks.add(q.x0); breaks.add(q.x1); }
            wg.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), lineMat));
            for (const q of row.own) {
              const w = q.x1 - q.x0;
              if (w < 40) continue;
              const mid = at((q.x0 + q.x1) / 2, y + 0.075);
              const cv = document.createElement('canvas');
              cv.width = 128; cv.height = 64;
              const c2 = cv.getContext('2d');
              if (!c2) continue;
              c2.fillStyle = '#39434D';
              c2.font = 'bold 40px "Roboto Mono",monospace';
              c2.textAlign = 'center';
              c2.textBaseline = 'middle';
              c2.fillText(fmtMm(w), 64, 34);
              const tex = new THREE.CanvasTexture(cv);
              tex.colorSpace = THREE.SRGBColorSpace;
              const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
              // One size for every number, as on a drawing: a chain whose figures grow with the piece they measure
              // reads as emphasis, and the width of a cabinet is not more important than the width beside it.
              sp.scale.set(0.34, 0.17, 1);
              sp.position.copy(mid);
              wg.add(sp);
            }
          });
          // Witness lines: one from every break down to the wall it measures, so the number is tied to the thing it
          // measures instead of floating over the drawing. One line per break, crossing every row above it — that is
          // how a multi-row chain is drawn.
          const topY = rowY(Math.max(0, rows.length - 1)) + 0.05;
          const wit: THREE.Vector3[] = [];
          for (const x of breaks) wit.push(at(x, wallTop + 0.02), at(x, topY));
          if (wit.length) wg.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(wit), lineMat));
          wg.userData.u = new THREE.Vector3(f.u.x, 0, planZ(f.u.y) - planZ(0)).normalize();
          g.add(wg);
        }
        g.name = 'chains';
        s.add(g);
        chain.current = g;
      }
      // A window keeps its glass, but glass on white paper is nothing: a light blue-grey tint is what makes the
      // pane read as a pane in his reference drawing instead of a blank panel in the wall.
      for (const [, m] of meshes.current) {
        if (m.userData.tech !== 'keep') continue;
        const mat = m.material as THREE.MeshPhysicalMaterial;
        if (mat.transparent === true && mat.opacity < 0.5) mat.color.setHex(0xC6D6DE);
      }
    }
    // Keep the sheet's own frame for the PDF. Captured here, after the drawing is complete, and only when the paper
    // view is the one on screen.
    if (technical) {
      const rr = renderer.current;
      // Once and a half a second, at print size: the sheet's engineering page used to be a copy of the screen frame
      // (720x946 on his phone) and printed softer than the plan beside it. The renderer is resized for one render,
      // the frame is read back, and the size he is looking at is restored — so the page in the PDF is 3200 px wide.
      const cam = camera.current;
      const now = Date.now();
      if (rr && cam && now - lastPaperAt > 1500) {
        lastPaperAt = now;
        const w = rr.domElement.clientWidth, h = rr.domElement.clientHeight;
        try {
          rr.setSize(PAPER_PX.w, PAPER_PX.h, false);
          cam.aspect = PAPER_PX.w / PAPER_PX.h;
          cam.updateProjectionMatrix();
          rr.render(s, cam);
          paperShot = { dataUrl: rr.domElement.toDataURL('image/jpeg', 0.94), width: rr.domElement.width, height: rr.domElement.height };
          rr.setSize(w, h, false);
          cam.aspect = w / h;
          cam.updateProjectionMatrix();
          rr.render(s, cam);
        } catch { /* a canvas that cannot be read back is not worth failing the frame for */ }
      }
    }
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
    onSize?.(sizeText);
    // The shadow map is not updated every frame (autoUpdate is off), so it has to be asked for once the room is
    // built. Without this the live view kept a map from before the meshes existed: everything sat in shadow and the
    // floor went near black, while the still - which forces its own update - came out light. That difference
    // between the phone's picture and the saved picture is this line.
    const rr = renderer.current;
    if (rr) rr.shadowMap.needsUpdate = true;
    draw();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, showCeiling, showWalls, selected, project, preset, technical, swing, transparent]);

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
    const fovH = (64 * Math.PI) / 180;
    const fovV = () => (((camera.current?.fov ?? 60) * Math.PI) / 180);
    const fill = (radius: number, targetY: number, topY: number): number => {
      // Distance at which a sphere holding the room sits inside both fields, with a small margin.
      const rx = mm(b.maxX - b.minX) / 2, rz = mm(b.maxY - b.minY) / 2;
      const rSphere = Math.hypot(rx, rz, Math.max(0.4, (topY - targetY) / 2));
      const halfMin = Math.min(fovH, fovV()) / 2;
      const need = rSphere / Math.sin(halfMin);
      return Math.max(need * 1.02, radius * 0.55);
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
    else if (preset === 'corner') {
      // Above the wall tops, looking down into the room: from eye height outside the walls the near wall
      // hides the whole kitchen, which is what made the corner view useless on a phone.
      const wallTop = mm(project.ceilingHeight) * 0.75;
      look(cx + ux * half * 2.2, Math.max(wallTop + 1.1, half * 2.2), cz + uz * half * 2.2, kc.x, 0.6, kc.z);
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
        const back = Math.max(1.2, Math.min(fitBack, depthToFar * 0.9));
        // f.n points INTO the room (the wall boxes are built from the boundary to boundary - n*t), so standing
        // back means moving along +n. Moving along -n put the camera outside the room: that is why the wall view
        // was a cropped, angled mess with the background showing through half the frame.
        // Centred on the wall's own middle height: aiming at the counter left the top of the wall out of frame and
        // the background showing above it.
        const midH = mm(project.ceilingHeight) / 2;
        look(mx + f.n.x * back, midH, mz + f.n.y * back, mx, midH, mz);
        // A wall view frames the wall, not the room: fit the wall's own length and height to the lens.
        const needW = (mm(f.length) / 2) / Math.tan(fovH / 2);
        const needH = (midH) / Math.tan(fovV() / 2);
        // Never so far back that the camera leaves the room: from outside, the near wall is culled and the frame
        // fills with the back of the wall instead of the kitchen.
        o.radius = Math.min(Math.max(needW, needH) * 1.06, Math.max(1.2, depthToFar * 0.9));
      }
    }
    // Only the views that stand outside the room may be re-framed by distance: the eye preset stands inside it,
    // and pushing it back moved the camera through the wall and turned the interior into a dollhouse.
    if (preset === 'top' || preset === 'corner') {
      o.radius = fill(o.radius, o.target.y, mm(project.ceilingHeight));
    }
    draw();
    (window as unknown as Record<string, unknown>).__three = {
      orbit: { ...o }, bounds: data.bounds, camera: camera.current?.position.toArray(), size: [host.current?.clientWidth, host.current?.clientHeight],
      /**
       * What the frame actually costs: draw calls and triangles for one render, and the frame rate the browser
       * manages over `ms`. Measured, not guessed — a feature that looks free in the code still costs a draw call
       * per surface on his phone.
       */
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
        if (preset === 'top' || preset === 'corner') {
          o.radius = fill(o.radius, o.target.y, mm(project.ceilingHeight));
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
        const blob = await readback();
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
    const down = (e: PointerEvent): void => {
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
        o.radius = Math.min(40, Math.max(1.2, (radiusStart * pinchStart) / Math.max(d, 1)));
        draw();
        return;
      }
      const dx = e.clientX - last.x;
      const dy = e.clientY - last.y;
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
      }
      draw();
    };
    const up = (e: PointerEvent): void => {
      pts.delete(e.pointerId);
      if (pts.size === 0) mode = null;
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
  return <div ref={host} data-testid="three-view" style={{ position: 'absolute', inset: 0, touchAction: 'none' }} />;
}
