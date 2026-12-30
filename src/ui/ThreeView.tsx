/** A mesh can carry a material array now (a unit body is a carcass with two side faces), and disposing an array as if
 * it were one material throws inside the render and takes the rest of the frame with it. */
function disposeMaterial(m: THREE.Material | THREE.Material[] | undefined): void {
  if (!m) return;
  if (Array.isArray(m)) { for (const x of m) if (x.userData?.shared !== true) x.dispose(); return; }
  if (m.userData?.shared !== true) m.dispose();
}

import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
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
import { worktopOf, WORKTOP_EDGE_ROUND_MM } from '../core/worktop';
import { framingKey, sceneKeepIds } from '../render3d/keys';
import { applianceKindOf } from '../core/applianceNames';
import { colourHex, finishesOf, floorTileRepeat, jointMm as jointOf, splashTileRepeat, TILE_CELLS, tileSize, trimMm as trimOf, type Finishes } from '../core/finish';
import { doorFinishById, entryById, leafCarriesGrain } from '../core/catalogue';
import { wallFrames } from '../core/room';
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

export type ViewPreset = 'corner' | 'top' | 'eye' | 'front0' | 'front1' | 'front2' | 'front3' | 'paper';

interface Props {
  project: Project;
  selected: string | null;
  onSelect: (id: string | null) => void;
  showCeiling: boolean;
  showWalls: boolean;
  /** The technical view: monochrome, walls you can see through, edges carrying the drawing instead of colour. */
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


/** Small procedural maps, made once: a brushed direction for aluminium, a grain for the worktop. Flat colours
 *  with a roughness number read as a render preview; a surface needs something in it to be a material. */
function brushedTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 128, 128);
  // Seeded: one kitchen must draw the same brushed direction on every load and in every export. `Math.random` gave
  // a different metal in every frame, which makes two renders of the same project impossible to compare.
  const rb = seeded(20241218);
  for (let y = 0; y < 128; y += 1) {
    const v = 226 + Math.round(rb() * 29);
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
  // 128 wide, not 16: a view is not only a gradient. A horizon and a few roofs behind it are what tell the eye the
  // window opens onto something, and a bare blue gradient reads as a blue board hung in the opening.
  c.width = 128; c.height = 256;
  const g = c.getContext('2d')!;
  const grad = g.createLinearGradient(0, 0, 0, 256);
  // A real sky, not a pale wash: deep at the top, opening toward the horizon, and the ground beyond the roofs darker
  // than the sky. Measured against the references, a window is the brightest thing in the frame - and a sky with no
  // range in it reads as a pale panel however bright it is.
  // A sunlit sky, not an evening one. The old stops topped out at 127 in the upper third, so the window measured
  // 149 while the splashback beside it measured 183: the window was darker than the wall around it, which no real
  // room does. Daylight through glass is the brightest thing in a kitchen photograph; the wall is the dark side.
  grad.addColorStop(0, '#3f7fb8');
  grad.addColorStop(0.38, '#7fb0d6');
  grad.addColorStop(0.6, '#c3dae8');
  grad.addColorStop(0.72, '#e8eef0');
  grad.addColorStop(0.76, '#b9b6ab');
  grad.addColorStop(1, '#8e8b80');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 256);
  // Two rows of roofs, the far one first: it is paler and bluer, which is what makes the near row read as nearer.
  // A single flat row of grey blocks is a board; distance is a colour, not a size.
  // The blocks, their roof lines, the shade under each roof and the windows all come from `cityRows`, so a window
  // can never land on the join between two buildings: the arithmetic that placed the block placed the window.
  const rows = cityRows();
  const row = (blocks: ReturnType<typeof cityRows>[number]['blocks'], colour: string, alpha: number): void => {
    for (const b of blocks) {
      g.fillStyle = colour;
      g.globalAlpha = alpha;
      g.fillRect(b.x, b.y, b.w, b.h + 70);
      // A roof line: two tones per block so a house is a solid, not a rectangle of paint.
      g.globalAlpha = Math.min(1, alpha + 0.12);
      g.fillRect(b.x, b.y, b.w, 3);
      // The wall in shade under its own roof. Without it every block ends in a hard edge and the row reads as a board.
      g.globalAlpha = Math.min(1, alpha + 0.2);
      g.fillStyle = 'rgba(40,44,50,1)';
      g.fillRect(b.shadow.x, b.shadow.y, b.shadow.w, b.shadow.h);
      // Windows: a building with none is a rectangle, and at this size two or three dots are all the detail it needs.
      g.globalAlpha = Math.min(1, alpha * 0.9);
      g.fillStyle = 'rgba(232,236,240,1)';
      for (const wdw of b.windows) g.fillRect(wdw.x, wdw.y, wdw.w, wdw.h);
      g.globalAlpha = 1;
    }
    g.globalAlpha = 1;
  };
  row(rows[0]!.blocks, 'rgba(150,168,182,0.85)', 0.55);  // far: pale and blue
  row(rows[1]!.blocks, 'rgba(108,112,116,0.95)', 0.85);  // near: darker, warmer
  const t = new THREE.CanvasTexture(c);
  // A canvas is authored in sRGB, and three reads a texture with no colour space as linear: the sky came out a
  // washed-out near-white instead of blue, and the same fault flattened the marble's veins into nothing.
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * The worktop's own stone, drawn from the finish he picked.
 *
 * `stone.current` was one generic marble painted on every worktop in the app, whatever the project said: the
 * `kind`, `veinColour` and `veinDensity` in the finish reached nothing, and a plain top carried veins it never had.
 * The slab wears what he chose - nothing on a plain top, and his own vein colour at his own density on a veined one.
 */
let worktopStoneTex: { key: string; tex: THREE.Texture | null } | null = null;
function worktopStone(wt: { colour: string; kind: 'plain' | 'veined'; veinColour: string; veinDensity: number; catalogueId?: string }): THREE.Texture | null {
  const key = `${wt.kind}|${wt.colour}|${wt.veinColour}|${wt.veinDensity}|${wt.catalogueId ?? ''}`;
  if (worktopStoneTex && worktopStoneTex.key === key) return worktopStoneTex.tex;
  let tex: THREE.Texture | null = null;
  if (wt.kind === 'veined') {
    const e = entryById(wt.catalogueId);
    tex = e
      ? boardTexture(600, 600, e.look, 0, e.id)
      : boardTexture(600, 600, { base: wt.colour, vein: wt.veinColour, veins: Math.max(0.04, Math.min(1, wt.veinDensity)) }, 0, `${wt.colour}|${wt.veinColour}|${wt.veinDensity}`);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  }
  worktopStoneTex = { key, tex };
  return tex;
}

function stoneTexture(): THREE.Texture {
  // Seeded, like the brushed map: the same project draws the same marble every time it is opened or exported.
  const rs = seeded(90210);
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i += 1) {
    const x = rs() * 256, y = rs() * 256, r = 0.4 + rs() * 2.4;
    const v = 196 + Math.round(rs() * 59);
    g.fillStyle = `rgba(${v},${v},${v},0.5)`;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  // Veins with weight in them. Five hairlines at a fifth of an alpha read as nothing on a 40 mm top, which is what
  // he saw: the stone was there and the eye could not find it. One wide soft vein carries the pattern, the thin
  // ones give it company, and a pale halo either side of the wide one is what marble actually looks like.
  for (let i = 0; i < 9; i += 1) {
    const wide = i === 0;
    g.strokeStyle = wide ? 'rgba(88,88,90,0.46)' : 'rgba(104,104,108,0.32)';
    g.lineWidth = wide ? 4.0 : 0.8 + rs() * 1.4;
    g.beginPath();
    let x = rs() * 256, y = -10;
    g.moveTo(x, y);
    while (y < 266) { x += (rs() - 0.5) * (wide ? 26 : 46); y += 10 + rs() * 18; g.lineTo(x, y); }
    g.stroke();
    if (wide) {
      g.strokeStyle = 'rgba(255,255,255,0.30)';
      g.lineWidth = 11;
      g.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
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
  // The repeat maths divides by `TILE_CELLS` (4) because the tile texture draws four tiles across. This one drew
  // two, so every catalogue tile printed at double its module on the wall.
  c.width = cellPx * TILE_CELLS;
  c.height = Math.max(16, Math.round((cellPx * TILE_CELLS * hMm) / wMm));
  const g = c.getContext('2d')!;
  let seed = 0;
  for (let i = 0; i < seedKey.length; i += 1) seed = (seed * 31 + seedKey.charCodeAt(i)) % 2147483647;
  const rnd = seeded(seed);
  const joint = Math.max(1.5, (jointWanted * cellPx) / wMm);
  const cw = c.width / TILE_CELLS, ch = c.height / TILE_CELLS;
  g.fillStyle = look.base;
  g.fillRect(0, 0, c.width, c.height);
  // The stone: a few veins that wander, and a speckle for a granite.
  if (look.veins > 0) {
    const count = Math.round(2 + look.veins * 10);
    for (let i = 0; i < count; i += 1) {
      g.strokeStyle = look.vein;
      g.globalAlpha = 0.12 + look.veins * 0.5;
      // A vein under a pixel wide aliases into speckle on a 12 mm upstand seen edge-on - the zigzag he saw over the
      // worktop. A marble's vein is a band, not a hairline.
      g.lineWidth = 1.4 + rnd() * (1.6 + look.veins * 3);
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
  for (let i = 0; i < TILE_CELLS; i += 1) {
    for (let j = 0; j < TILE_CELLS; j += 1) {
      g.fillRect(i * cw, j * ch, joint / 2, ch);
      g.fillRect(i * cw, j * ch, cw, joint / 2);
    }
  }
  // The joint is a chamfered edge, not a drawn line: the light catches the top of the edge and the tile's own
  // shoulder drops a shadow beside it. Without the pair a tiled wall is a flat grid of rectangles.
  {
    const bw = Math.max(2, joint * 1.4);
    for (let i = 0; i < 2; i += 1) {
      for (let j = 0; j < 2; j += 1) {
        const x0 = i * cw + joint / 2, y0 = j * ch + joint / 2;
        g.fillStyle = 'rgba(255,255,255,0.45)';
        g.fillRect(x0, y0, cw - joint / 2, bw);
        g.fillRect(x0, y0, bw, ch - joint / 2);
        g.fillStyle = 'rgba(0,0,0,0.18)';
        g.fillRect(x0, y0 + ch - joint - bw, cw - joint / 2, bw);
        g.fillRect(x0 + cw - joint - bw, y0, bw, ch - joint / 2);
      }
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  // Anisotropy is what keeps a thin line alive at a shallow angle: the mip chain averages the joint away long
  // before the floor is at grazing angle, which is most of a floor in a corner shot.
  t.anisotropy = 8;
  return t;
}

/** One canvas of the walnut veneer's grain, made once, compressed toward white.
 *
 * The veneer's photograph used as the leaf's colour map turned every front near black: it is a dark walnut, and a
 * map MULTIPLIES the colour he picked. Used as a modulation it is the opposite — his colour stays, and the grain is
 * what the light breaks on. The photo is CC0 (Poly Haven), and it is the grain that is borrowed, not the wood.
 */
let grainTex: THREE.Texture | null = null;
let bowTex: THREE.Texture | null = null;
/**
 * A door face is not flat, and a flat face cannot show a reflection that changes across it: every pixel answers the
 * room the same way, so the door comes out one value (std 2.4 of 255 measured) however the light or the environment
 * is set. A real leaf is bowed by a millimetre or two across its width, and that bow is what makes the highlight
 * travel across the door. This bakes the bow as a normal gradient - about 3 degrees of tilt at each edge - which is
 * the cheapest possible fix: one texture, no geometry, no extra draw.
 */
function doorBow(): THREE.Texture {
  if (bowTex) return bowTex;
  const w = 256, h = 4;
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const g = cv.getContext('2d');
  if (g) {
    const img = g.createImageData(w, h);
    for (let x = 0; x < w; x += 1) {
      // -1 at the left edge, +1 at the right: the normal leans out at one stile and in at the other.
      const t = (x / (w - 1)) * 2 - 1;
      const nx = Math.round(128 + t * 7); // 7/127 of a unit vector is about 3 degrees
      for (let y = 0; y < h; y += 1) {
        const i = (y * w + x) * 4;
        img.data[i] = nx; img.data[i + 1] = 128; img.data[i + 2] = 255; img.data[i + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
  }
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  bowTex = t;
  return t;
}

/**
 * What is outside the window.
 *
 * The opening was a grey rectangle with nothing behind it: no sky, no daylight, and no bright source for the floor
 * to reflect. A kitchen photographed with a window in it has a sky in that window, and every reference the ruler was
 * built on has one. This is a card behind the opening, not a world: a gradient sky with a soft sun, drawn once, and
 * `toneMapped: false` so the exposure does not turn it grey.
 */
let skyTex: THREE.Texture | null = null;
function skyCard(): THREE.Texture {
  if (skyTex) return skyTex;
  const w = 256, h = 256;
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const g = cv.getContext('2d');
  if (g) {
    const grd = g.createLinearGradient(0, 0, 0, h);
    grd.addColorStop(0, '#5d8fc4');
    grd.addColorStop(0.45, '#9fc0dd');
    grd.addColorStop(0.78, '#d8e3ea');
    grd.addColorStop(1, '#eef0ec');
    g.fillStyle = grd;
    g.fillRect(0, 0, w, h);
    // One soft sun, low and to the left: a hard disc reads as a graphic, a wide warm bloom reads as daylight.
    const sun = g.createRadialGradient(w * 0.32, h * 0.34, 2, w * 0.32, h * 0.34, w * 0.3);
    sun.addColorStop(0, 'rgba(255,252,240,1)');
    sun.addColorStop(0.18, 'rgba(255,246,222,0.85)');
    sun.addColorStop(1, 'rgba(255,240,210,0)');
    g.fillStyle = sun;
    g.fillRect(0, 0, w, h);
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  skyTex = t;
  return t;
}

function leafGrain(): THREE.Texture {
  if (grainTex) return grainTex;
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 256;
  const g = cv.getContext('2d');
  if (g) {
    // Drawn, not photographed: the veneer's own photograph is a dark walnut, and multiplied into his colour it turned
    // every front olive. These are the grain's lines at a veneer's pitch — dark, thin, wandering, and low enough in
    // contrast to modulate his colour instead of replacing it. It is also synchronous, so a frame can never catch a
    // half-loaded map and show a door with no grain at all.
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, 256, 256);
    let seed = 7;
    const rnd = (): number => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    // Lines at a veneer's pitch, and deliberately uneven: equal, unbroken strokes are what made the first pass read as
    // zebra. Each line has its own length, its own drift and its own weight, and some of them stop.
    // Main, on the frame: the grain read as lines, not fibres, and the upper cabinets read as bamboo while the base
    // read as wood. Both faults are the same one - lines a third of a pixel wide at phone scale alias into stripes.
    // Fewer, wider, softer lines, plus a broad low-frequency figure, is what a veneer has at this size.
    for (let i = 0; i < 70; i += 1) {
      const x0 = rnd() * 256;
      const w = 8 + rnd() * 26;
      const a = 0.008 + rnd() * 0.018;
      g.strokeStyle = `rgba(96,68,40,${a.toFixed(4)})`;
      g.lineWidth = w;
      g.beginPath();
      g.moveTo(x0, -20);
      let yy = -20;
      let xx0 = x0;
      while (yy < 280) { yy += 30 + rnd() * 70; xx0 += (rnd() - 0.5) * 6; g.lineTo(xx0, yy); }
      g.stroke();
    }
    for (let i = 0; i < 90; i += 1) {
      const x0 = rnd() * 256;
      const w = 1.2 + rnd() * 3.3;
      const a = 0.015 + rnd() * 0.035;
      g.strokeStyle = `rgba(96,68,40,${a.toFixed(3)})`;
      g.lineWidth = w;
      let y = -10 - rnd() * 40;
      let xx = x0;
      const stop = 60 + rnd() * 220;
      g.beginPath();
      g.moveTo(xx, y);
      while (y < stop) {
        y += 8 + rnd() * 40;
        xx += (rnd() - 0.5) * 9;
        g.lineTo(xx, y);
      }
      g.stroke();
      // A short second pass beside it: grain splits and fades, it does not run as one ruled line.
      if (rnd() > 0.55) {
        const off = (rnd() - 0.5) * 3;
        g.strokeStyle = `rgba(96,68,40,${(a * 0.6).toFixed(3)})`;
        g.lineWidth = w * 0.6;
        g.beginPath();
        let y2 = stop - 30 - rnd() * 60, x2 = xx + off;
        g.moveTo(x2, y2);
        while (y2 < stop + 40 + rnd() * 80) { y2 += 6 + rnd() * 22; x2 += (rnd() - 0.5) * 7; g.lineTo(x2, y2); }
        g.stroke();
      }
    }
    // A few lighter bands: a veneer's grain is not only dark lines.
    for (let i = 0; i < 34; i += 1) {
      const x0 = rnd() * 256;
      g.strokeStyle = `rgba(255,250,240,${(0.04 + rnd() * 0.10).toFixed(3)})`;
      g.lineWidth = 1 + rnd() * 5;
      g.beginPath();
      let y = -10, xx = x0;
      const stop = 80 + rnd() * 200;
      g.moveTo(xx, y);
      while (y < stop) { y += 14 + rnd() * 52; xx += (rnd() - 0.5) * 5; g.lineTo(xx, y); }
      g.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  grainTex = tex;
  return tex;
}

function tileTexture(wMm: number, hMm: number, colour: string, jointWanted = 3, jointColour = '#B4AFA5', jointMinPx = 1.5, cellPx = 192): THREE.Texture {
  const c = document.createElement('canvas');
  // Four tiles across, not two: a 2x2 canvas repeats its four values over the whole wall and the eye finds the
  // repeat in one glance. Sixteen tiles with a hash of their own reads as a wall.
  c.width = cellPx * 4;
  c.height = Math.max(16, Math.round((cellPx * 4 * hMm) / wMm));
  const g = c.getContext('2d')!;
  const joint = Math.max(jointMinPx, (jointWanted * cellPx) / wMm); // the joint he picked, at this canvas's scale
  const cw = c.width / 4, ch = c.height / 4;
  g.fillStyle = jointColour;
  g.fillRect(0, 0, c.width, c.height);
  for (let i = 0; i < 4; i += 1) {
    for (let j = 0; j < 4; j += 1) {
      const k = 0.94 + ((i * 7 + j * 13 + i * j * 3) % 11) / 100;
      g.fillStyle = shadeHex(colour, k);
      g.fillRect(i * cw + joint / 2, j * ch + joint / 2, cw - joint, ch - joint);
      // A tile's edge is a chamfer, not a cut: the light catches one side of it and the other side drops a shadow
      // into the joint. Without it a tiled wall is a grid of flat rectangles, which is exactly what it looked like.
      {
        const x0 = i * cw + joint / 2, y0 = j * ch + joint / 2, w0 = cw - joint, h0 = ch - joint;
        // Main, on the frame: a diagonal zigzag over the splashback. It was this bevel - a 0.42 white edge and a
        // 0.20 black one on every tile, plus a corner-to-corner wash inside it. At the size a 100 mm tile is on a
        // phone the bevel is most of the tile, and sixteen of them read as one repeating chevron. A chamfer is a
        // millimetre and a half of light, not a frame.
        const bw = Math.max(1, Math.min(2, joint * 0.9));
        g.fillStyle = 'rgba(255,255,255,0.16)';
        g.fillRect(x0, y0, w0, bw);
        g.fillRect(x0, y0, bw, h0);
        g.fillStyle = 'rgba(0,0,0,0.10)';
        g.fillRect(x0, y0 + h0 - bw, w0, bw);
        g.fillRect(x0 + w0 - bw, y0, bw, h0);
      }
      // A glazed tile is not one flat value inside its own edges either: a faint wash from one corner.
      const grd = g.createLinearGradient(i * cw, j * ch, i * cw + cw, j * ch + ch);
      grd.addColorStop(0, 'rgba(255,255,255,0.02)');
      grd.addColorStop(0.55, 'rgba(255,255,255,0)');
      grd.addColorStop(1, 'rgba(0,0,0,0.02)');
      g.fillStyle = grd;
      g.fillRect(i * cw + joint / 2, j * ch + joint / 2, cw - joint, ch - joint);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  // 4 was not enough for a splash band seen at this angle: the joints alias into a diagonal zigzag across the tile,
  // which is what he saw over the worktop. 16 is what the hardware allows and what a tiled wall needs.
  t.anisotropy = 16;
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
 * A polygon pulled in by `d` along its own edges: the offset of a door's outline, so the chamfer below can grow
 * back out to the size the model says and not a millimetre more. Each corner is the meeting point of the two
 * offset edge lines; the winding comes from the signed area, so a shape mirrored into the y-up plane still
 * insets inward instead of outward.
 */
function insetPolygon(pts: THREE.Vector2[], d: number): THREE.Vector2[] {
  const n = pts.length;
  if (n < 3 || d <= 0) return pts;
  let area = 0;
  for (let i = 0; i < n; i++) { const a = pts[i]!, b = pts[(i + 1) % n]!; area += a.x * b.y - b.x * a.y; }
  const s = area > 0 ? 1 : -1;
  const lines = pts.map((a, i) => {
    const b = pts[(i + 1) % n]!;
    const ex = b.x - a.x, ey = b.y - a.y, len = Math.hypot(ex, ey) || 1;
    return { p: new THREE.Vector2(a.x - (ey / len) * s * d, a.y + (ex / len) * s * d), d: new THREE.Vector2(ex, ey) };
  });
  return pts.map((_, i) => {
    const l1 = lines[(i - 1 + n) % n]!, l2 = lines[i]!;
    const den = l1.d.x * l2.d.y - l1.d.y * l2.d.x;
    if (Math.abs(den) < 1e-9) return l2.p.clone();
    const t = ((l2.p.x - l1.p.x) * l2.d.y - (l2.p.y - l1.p.y) * l2.d.x) / den;
    return new THREE.Vector2(l1.p.x + l1.d.x * t, l1.p.y + l1.d.y * t);
  });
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
  ceiling: 0xd8d2c6,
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

const PAPER_PX = { w: 1600, h: 1200 };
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


export function zoomBounds(
  room: { w: number; d: number; h: number },
  fovDeg: number,
  aspect: number,
): { fit: number; min: number; max: number } {
  const box = Math.hypot(room.w / 2, room.d / 2, room.h * 0.55);
  const fovV = (fovDeg * Math.PI) / 180;
  const fovH = 2 * Math.atan(Math.tan(fovV / 2) * Math.max(0.2, aspect));
  const fit = (box / Math.sin(Math.min(fovH, fovV) / 2)) * 1.06;
  return { fit, min: fit, max: fit * 3 };
}


/**
 * Flat colour: the same geometry in its own colours, drawn with no light at all.
 *
 * «عندي بس الرسم الهندسي، والرسم الهندسي بس ملوّن» - a second mode on the same screen, and the lit render leaves the
 * phone. `MeshBasicMaterial` ignores every light in the scene, so a mode that has to be cheap on a weak phone is
 * cheap for the right reason: there is nothing to light, nothing to shadow and nothing to tone-map. The lit materials
 * are kept on each mesh and put back, so switching modes costs one pass over the meshes and no rebuild.
 */
export function applyFlat(map: Map<string, THREE.Object3D>, flat: boolean): void {
  // One material per finish, not one per mesh. A new material is a shader compile and a garbage-collect the first
  // time it is drawn, and the first pass over a kitchen made one per mesh — hundreds of them in one tap, which is the
  // jank he feels on the switch rather than in the picture. The cache belongs to the scene it was built for: a rebuild
  // hands in a new map, and the old cache goes with the old meshes instead of growing for the life of the app.
  let cache = flatCache.get(map);
  if (!cache) { cache = new Map(); flatCache.set(map, cache); }
  for (const [, m] of map) {
    const mesh = m as THREE.Mesh;
    if (!mesh.isMesh || Array.isArray(mesh.material)) continue;
    const cur = mesh.material as THREE.MeshStandardMaterial;
    const isFlat = (cur.userData as { flat?: boolean })?.flat === true;
    if (flat && !isFlat) {
      // The map stays. `MeshBasicMaterial` takes a `map` and still lights nothing: the grain and the marble's veins are
      // the finish he picked, and dropping them turned «ألوان مسطحة» into a bag of flat swatches. It costs no light,
      // no shadow and no tone mapping — one texture that was already uploaded for the lit material.
      const key = [cur.color?.getHexString() ?? 'cccccc', cur.map?.uuid ?? 'none', cur.transparent ? 1 : 0, cur.opacity, cur.side, cur.depthWrite ? 1 : 0].join('|');
      let f = cache.get(key);
      if (!f) {
        f = new THREE.MeshBasicMaterial({
          color: cur.color?.clone() ?? new THREE.Color(0xcccccc),
          map: cur.map ?? null,
          transparent: cur.transparent,
          opacity: cur.opacity,
          side: cur.side,
          depthWrite: cur.depthWrite,
        });
        f.userData = { flat: true };
        cache.set(key, f);
      }
      mesh.userData.litMaterial = cur;
      mesh.material = f;
    } else if (!flat && isFlat) {
      const lit = mesh.userData.litMaterial as THREE.Material | undefined;
      if (lit) mesh.material = lit;
    }
  }
}

/** The flat materials of one scene, keyed by the finish they stand for. */
const flatCache = new WeakMap<Map<string, THREE.Object3D>, Map<string, THREE.MeshBasicMaterial>>();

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
/**
 * Where the key light stands, from the room's own size and nothing else.
 *
 * The direction is FIXED (55 degrees of elevation, the same bearing he approved): it used to be `cx + reach, 6.5,
 * cz + reach`, so the angle changed with the room — a 3.6 m room was lit at 59 degrees and a 10 m room at 37, and
 * the same kitchen came out lit differently in two rooms. Only the distance grows, along the same ray.
 *
 * The reach covers the far corner for ANY shape: half the diagonal plus a metre. Half the longer side plus one
 * falls short of a square room's corner once the side passes 5.9 m.
 */
/**
 * The ceiling's lamps, from the room's own size. Six fixed spots were measured on his 2400x2100 room; a 4100x3600
 * room would get the same six and the middle of it would go dark. The count follows the floor it has to light — one
 * lamp per 1.2 m of span, at least one each way — and the intensity follows the area each lamp carries, so the same
 * kitchen at two sizes is lit the same way.
 */
export function ceilingLightGrid(bounds: { minX: number; maxX: number; minY: number; maxY: number }): {
  cols: number; rows: number; points: Array<{ x: number; y: number; z: number }>; intensity: number; angle: number;
} {
  const spanX = Math.max(mm(bounds.maxX - bounds.minX), 1.2);
  const spanZ = Math.max(mm(bounds.maxY - bounds.minY), 1.2);
  // A 4x4 grid on a 4 m room is a light box, not lighting: sixteen lamps at 1.2 m apart fill the floor evenly and
  // leave no pool and no shadow between them, which is why the floor measured 80% of its own colour everywhere.
  // Two metres apart is what a room has, and it is what puts a pool of light on a floor.
  const cols = Math.min(3, Math.max(1, Math.round(spanX / 2.0)));
  const rows = Math.min(3, Math.max(1, Math.round(spanZ / 2.0)));
  const area = spanX * spanZ;
  // Candela per lamp: a 2.4 x 2.1 room takes 4.5 at six lamps, and the share of the floor a lamp covers is what the
  // number follows, so a bigger room gets more lamps at the same brightness rather than a brighter room.
  // A third of the light it carried: at 1.2 m apart the grid was a light box that filled the floor to 80% of its own
  // colour. The floor measured 185.6 there and 154.4 at two metres with this share.
  // Main's rule: the ceiling lamps put small pools on the floor and the wall, they do not distribute the light. The
  // room's light comes through the window. At 2.7 the grid was what drew the gradient, and it drew it away from the
  // window: the splashback measured 133 under the opening and 154 at the far end. 22% of that, and the floor clamp
  // came down with it - it held the number at 1.5 whatever the share said, so the edit never reached a lamp.
  const intensity = Math.min(5.4, Math.max(0.35, (0.6 * (cols * rows)) / 6));
  const x0 = mm(bounds.minX), z0 = planZ(bounds.minY);
  const points: Array<{ x: number; y: number; z: number }> = [];
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      points.push({ x: x0 + (spanX * (c + 0.5)) / cols, y: 0, z: z0 + (spanZ * (r + 0.5)) / rows });
    }
  }
  return { cols, rows, points, intensity, angle: area > 12 ? 0.72 : 0.7 };
}

export function keyLightPlacement(
  bounds: { minX: number; maxX: number; minY: number; maxY: number },
  /** The window the light comes through, in plan mm. Without one the light keeps the bearing he approved. */
  opening?: { minX: number; maxX: number; minY: number; maxY: number; head?: number },
): {
  cx: number; cz: number; x: number; y: number; z: number; reach: number; diagonal: number;
} {
  const cx = mm((bounds.minX + bounds.maxX) / 2);
  const cz = planZ((bounds.minY + bounds.maxY) / 2);
  const spanX = Math.max(mm(bounds.maxX - bounds.minX), 1.5);
  const spanZ = Math.max(mm(bounds.maxY - bounds.minY), 1.5);
  const diagonal = Math.hypot(spanX, spanZ);
  const reach = diagonal / 2 + 1.2;
  // The bearing and the height he approved, as one unit vector: the light stood at (cx + reach, 6.5, cz + reach),
  // which is 45 degrees of bearing and about 50 of elevation. Only the distance grows with the room now, along the
  // same ray, so two rooms of different size are lit the same way.
  const elev = (50 * Math.PI) / 180;
  let ux = Math.SQRT1_2, uz = Math.SQRT1_2;
  let dist = diagonal * 1.75;
  // A room with a window is lit THROUGH it: the key stands outside that opening, on the line from the room's centre
  // out through the opening's own centre, so the light enters where the room actually lets light in. The bearing is
  // the room's, computed from the model; a room with no opening keeps the bearing he approved and invents nothing.
  if (opening) {
    const ox = mm((opening.minX + opening.maxX) / 2) - cx;
    const oz = planZ((opening.minY + opening.maxY) / 2) - cz;
    const len = Math.hypot(ox, oz);
    if (len > 1e-3) {
      ux = ox / len; uz = oz / len;
      dist = len + diagonal * 0.9;
    }
  }
  return {
    cx, cz, reach, diagonal,
    x: cx + ux * Math.cos(elev) * dist,
    y: Math.sin(elev) * dist,
    z: cz + uz * Math.cos(elev) * dist,
  };
}

export function makeCutaway(
  data: { bounds: { minX: number; maxX: number; minY: number; maxY: number } },
  preset: ViewPreset,
  cam: { x: number; z: number } | undefined,
  /** A straight elevation stands outside the room, so the wall it looks through has to go as well as the corner's. */
  throughNearWall = false,
): (xMm: number, yMm: number) => boolean {
  const mid = { x: mm((data.bounds.minX + data.bounds.maxX) / 2), y: planZ((data.bounds.minY + data.bounds.maxY) / 2) };
  // The corner preset is no longer in this list. It used to cut every wall behind the camera by plan position, and
  // standing 0.35 m off the corner it cut the two walls beside the lens: the room lost its own enclosure and the
  // background showed through a third of the default frame. A wall is cut by `wallCull`, which asks whether the
  // camera is actually outside it — inside the room, none of them is.
  return (xMm, yMm) => (preset === 'paper' || throughNearWall) && !!cam
    && isNearWall({ x: mm(xMm), y: planZ(yMm) }, mid, cam);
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
  // The plate behind the leaves, seen through the slots between them: it is a shadow, not a finish, so it carries
  // no colour of its own and never answers to a unit's colour.
  // Charcoal, not black. The plate stands in for a slot in shadow, and a shadow is a dark grey: at 0x161616 it
  // rendered at 16 against a 133 face, a hard black bar across the unit instead of a slot.
  // Main, on the frame: the band under the base run was a black void. The plate behind the fronts is what shows in
  // that band, and 0x2b2b2b is a printed black, not a shadow: a recess still catches the floor's bounce.
  if ((poly.cue ?? '').includes('shadow-plate')) return 0x3a352f;
  if (poly.colour) return colourHex(poly.colour);
  if (poly.kind === 'floor') return COLOURS.floor!;
  // A leaf is a leaf on a base cabinet and on a wall cabinet alike: one door channel, not one per layer. Everything
  // else keeps the finish it had, so a file written before the channels existed draws exactly as it did.
  // The upstand is STONE: it was painted with the cabinet's own finish, so a black granite top stood on a brown
  // skirt. It belongs to the worktop's material, like the slab it stands on.
  if ((poly.cue ?? '').includes('upstand') || (poly.cue ?? '').includes('stone-splash')) return colourHex(fin.worktop.colour);
  // A window frame is its own fitting, not the cabinet beside it: it was falling through to `fin.base` and a grey
  // kitchen got a grey frame on a white pane, which reads as no frame at all.
  // A window frame is aluminium he picks off the chart, not the glass leaf's own frame: it was drawing in
  // `fin.glassFrame` and a dark glass door made every window frame dark with it.
  if (poly.kind === 'frame') return colourHex(fin.aluminium.colour);
  if (poly.kind === 'sill') return colourHex(fin.worktop.colour);
  // «كل الضلف لازم تاخد نفس الخامة المختارة»: a drawer front is the same panel to the eye as a door, and the ones the
  // old test missed fell through to the carcass colour — a run of fronts printed wood, white, wood, white.
  const face = `${poly.cue ?? ''} ${poly.id ?? ''}`;
  const isLeaf = /front|door|drawer|leaf/.test(face) && !/interior|box|niche|shelf/.test(face);
  if (isLeaf) return colourHex(fin.door.colour);
  // «البطانة مربوطة بالوحدة، بلون جسمها»: the plinth is the cabinet's own foot, not a piece of the run's finish —
  // painted with the base colour it read as a separate grey skirt standing under a grey cabinet.
  // The plinth is a dark recess, not a panel in the body colour. Measured on the KitchenDraw render he sent and said
  // to copy exactly: the plinth reads 0-3 of 255 against a 90-100 door, four points across two runs. In the body
  // colour it came out 180 against a 134 door — brighter than the door above it, which no kitchen does and which is
  // what made the base runs read as floating. 0x1a1a1a rather than pure black: black dies in PBR.
  // Main, on the frame: the band under the base run was a black void, the worst thing in the picture. A recess is
  // darker than a door, not an absence of light: it still catches the floor's bounce. 0x1a1a1a read 8 of 255 at its
  // darkest. 0x332e29 is warm and dark, and reads about 30 - a shadow with a floor in it.
  if ((poly.cue ?? '').includes('plinth')) return 0x332e29;
  return colourHex((poly.layer === 'wall' ? fin.wall : fin.base).colour);
}

/**
 * The band's shape is built 0..1 tall from the worktop and the mesh is placed by its centre, so the geometry is
 * shifted down by half its height before it goes on. Without it the band stood 285 mm above the worktop.
 */
export const SPLASH_GEO_Y_SHIFT = -0.5;

/**
 * The same half for the band's length. The extruded shape starts at its own corner, so the mesh is placed at the
 * wall's midpoint and the geometry is shifted back by half its length: without it the band started at the middle of
 * the wall and ran a whole wall past its end, and the hole for the window landed 1.8 m away from the window.
 */
export const SPLASH_GEO_X_SHIFT = -0.5;

/**
 * The aluminium trim on the band's top edge, cut into the pieces between the openings. It was one bar the length of
 * the wall, so it ran straight across the window and read as a bar of its own in the glass — the "horizontal line"
 * he saw in the window.
 */
/**
 * The band's outline, in the shape's own 0..1 space. An opening whose head is above the band does not leave a hole:
 * it takes the top edge off, as a notch in the outline. A hole that ended exactly on the edge left a zero-width slit
 * across the window, and the extruded side wall of that slit drew as a bright line through the glass.
 *
 * Exported so a test can read the OUTLINE POINTS: an opening at the very start of the wall has x0 = 0, and stepping
 * back up to (0, 1) there makes the outline visit the corner twice — a spike whose side wall draws the same line.
 */
export function splashBandShape(
  along0: number, along1: number, worktopTop: number, height: number,
  holes: ReadonlyArray<{ a: number; b: number; from: number; to: number }>,
): THREE.Shape {
  const W = Math.max(1, along1 - along0);
  const yOf = (v: number): number => Math.max(0, (v - worktopTop) / height);
  const reachesTop = holes.filter((h) => yOf(h.to) >= 0.999);
  const inner = holes.filter((h) => yOf(h.to) < 0.999);
  const notches = reachesTop
    .map((h) => ({ x0: (h.a - along0) / W, x1: (h.b - along0) / W, y0: yOf(h.from) }))
    .sort((q, r) => r.x1 - q.x1);
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(1, 0);
  shape.lineTo(1, 1);
  for (const n of notches) {
    shape.lineTo(Math.min(1, n.x1), 1);
    shape.lineTo(n.x1, n.y0);
    shape.lineTo(n.x0, n.y0);
    if (n.x0 > 0) shape.lineTo(n.x0, 1);
  }
  // The leftmost notch may already sit on x = 0: going up to (0, 1) and back down to (0, 0) then walks the same
  // edge twice, and the two runs cancel into a zero-width wall 400 mm long.
  const leftmost = notches[notches.length - 1];
  if (!leftmost || leftmost.x0 > 0) shape.lineTo(0, 1);
  shape.lineTo(0, 0);
  for (const h of inner) {
    const x0 = (h.a - along0) / W;
    const x1 = (h.b - along0) / W;
    const y0 = yOf(h.from);
    const y1 = yOf(h.to);
    if (y1 - y0 < 0.001) continue;
    const hole = new THREE.Path();
    hole.moveTo(x0, y0); hole.lineTo(x1, y0); hole.lineTo(x1, y1); hole.lineTo(x0, y1); hole.lineTo(x0, y0);
    shape.holes.push(hole);
  }
  return shape;
}

export function trimSegments(
  along0: number, along1: number, holes: ReadonlyArray<{ a: number; b: number }>, leastMm = 20,
): Array<{ from: number; to: number }> {
  const out: Array<{ from: number; to: number }> = [];
  let at = along0;
  for (const h of [...holes].sort((x, y) => x.a - y.a)) {
    if (h.a - at >= leastMm) out.push({ from: at, to: h.a });
    at = Math.max(at, h.b);
  }
  if (along1 - at >= leastMm) out.push({ from: at, to: along1 });
  return out;
}

/** A point in the band's shape space (0..1 along the wall) back in millimetres along the wall. */
export function splashAlongFromShape(x: number, along0: number, along1: number): number {
  // The mesh stands at the wall's midpoint and the shape is shifted back by half, so shape 0..1 is the wall itself.
  return (along0 + along1) / 2 + (x + SPLASH_GEO_X_SHIFT) * (along1 - along0);
}

/** A hole in the splash band: `a`..`b` along the wall, `from`..`to` above the floor. */
export interface SplashHole { a: number; b: number; from: number; to: number }

/**
 * «السيراميك بيعدّي قدام فتحة الشباك»: the splash band is the wall's own band, so it is cut like the wall — one shape
 * with a hole for every opening on that wall. The hole starts at the SILL, not at the bottom of the band: an opening
 * whose sill sits above the worktop keeps its tiles underneath, and cutting from the worktop up took 970 mm out of a
 * 400 mm window. An opening that starts above the band never reaches it and leaves no hole.
 */
export function splashHoles(
  openings: ReadonlyArray<Pick<Opening, 'wall' | 'along' | 'width' | 'sill' | 'head'>>,
  wall: number,
  along0: number,
  along1: number,
  bandTop: number,
): SplashHole[] {
  const out: SplashHole[] = [];
  for (const o of openings) {
    if (o.wall !== wall) continue;
    if (o.sill >= bandTop) continue;
    const a = Math.max(along0, Math.min(along1, o.along));
    const b = Math.max(along0, Math.min(along1, o.along + o.width));
    if (b - a > 1) out.push({ a, b, from: o.sill, to: o.head });
  }
  return out;
}

/**
 * The catalogue's texture sets, freed. Six finishes are loaded as three maps each; `three` never frees a texture the
 * renderer uploaded, so every mount left 18 images on the card and the export path mounts and unmounts repeatedly.
 */
export function disposeTextureSets(sets: ReadonlyArray<ReadonlyArray<{ dispose(): void }> | undefined>): number {
  let n = 0;
  for (const set of sets) {
    for (const tex of set ?? []) { tex.dispose(); n += 1; }
  }
  return n;
}

/**
 * The point that decides whether a fitting's wall is cut away. A window frame stands 22 mm INSIDE its wall and the
 * tile band 3 mm, so testing the fitting itself asks the room's middle which side it is on and the answer comes from
 * its place ALONG the wall, not from the wall: on wall 0 the frame's centre is 100 mm off the middle, and the corner
 * camera stood on the other side of that 100 mm. The wall's own slab is tested 300 mm out, so a fitting is tested
 * where its wall is — pushed straight out from the room's middle.
 */
export function outwardPoint(xMm: number, yMm: number, midX: number, midY: number, byMm = 300): { x: number; y: number } {
  const vx = xMm - midX, vy = yMm - midY;
  const len = Math.hypot(vx, vy) || 1;
  return { x: xMm + (vx / len) * byMm, y: yMm + (vy / len) * byMm };
}

/**
 * Polygons that belong to a WALL, not to a unit: a window frame, its sill, the wall's own cladding. The cutaway was
 * written against boxes and unit ids, so these left it and stayed standing — with the wall gone, the frame hung in
 * the air in the corner view, and so did the tile band. Anything wall-bound is tested at its own plan centre.
 */
export function wallBoundPoly(poly: { kind: string; layer?: 'floor' | 'wall'; unitId?: string }): boolean {
  if (poly.unitId) return false;
  // By KIND, never by layer: an appliance's own parts are pushed as `kind: 'unit'` and they inherit the layer of the
  // unit they belong to, so a hood on the wall layer was read as part of the wall and cut away with it — the canopy,
  // its lip and the chimney all vanished and the hood came back as a plain box.
  if (poly.kind === 'unit' || poly.kind === 'floor') return false;
  return poly.kind === 'wall' || poly.kind === 'frame' || poly.kind === 'sill' || poly.kind === 'opening';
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

/**
 * Where a person can stand in this room: the floor point farthest from every unit, at least 250 mm off the walls.
 * The corner camera stood outside the room, and every wall is one-sided and drawn for the inside — from outside you
 * see the back of all of them, they are not drawn at all, and the cream background shows through the frame where the
 * walls should be. It stood outside because from inside the near wall hides the kitchen; the answer is to stand in
 * the one place in the room that no unit occupies, not to leave the room.
 */
export function standingPoint(
  boxes: Array<{ kind: string; min: { x: number; y: number }; max: { x: number; y: number } }>,
  b: { minX: number; maxX: number; minY: number; maxY: number },
): { x: number; y: number } {
  const step = 50, margin = 250;
  const solid = boxes.filter((q) => q.kind === 'unit' || q.kind === 'corner');
  let best = { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 };
  let bestD = -1;
  for (let x = b.minX + margin; x <= b.maxX - margin; x += step) {
    for (let y = b.minY + margin; y <= b.maxY - margin; y += step) {
      let d = Infinity;
      for (const u of solid) {
        const dx = Math.max(u.min.x - x, 0, x - u.max.x);
        const dy = Math.max(u.min.y - y, 0, y - u.max.y);
        d = Math.min(d, Math.hypot(dx, dy));
      }
      if (d > bestD) { bestD = d; best = { x, y }; }
    }
  }
  return best;
}

/**
 * Whether the ceiling is in the picture. It is a surface you stand under, and every ceiling spot is set into it: with
 * the slab hidden, all of them are hidden with it and the room is lit by a ceiling nobody can see. It comes off only
 * for a camera that stands at or above the ceiling plane, where the slab covers the room the view exists to show.
 */
export function ceilingVisible(o: {
  showCeiling: boolean;
  preset: ViewPreset;
  cameraY?: number | null;
  ceilingHeight?: number | null;
}): boolean {
  if (!o.showCeiling) return false;
  if (o.preset === 'top') return false;
  if (o.cameraY != null && o.ceilingHeight != null && o.cameraY >= o.ceilingHeight) return false;
  return true;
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

export function ThreeView({
  project, selected, onSelect, showCeiling, showWalls, technical = false, capturePaper = false, flat = false, swing = 'closed', transparent = false,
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
  // Everything standing on a wall goes with the wall: the cabinets are what he was seeing from behind, and the
  // back of a carcase reads worse than nothing at all.
  const boxCull = useRef(new Map<string, { centre: THREE.Vector3; outward: THREE.Vector3 }>());
  /**
   * Where each unit stands, by unit id, for the cutaway. A unit is drawn from several meshes — its body, its leaf,
   * its drawers, its appliance — and hiding the body alone left the leaf standing in the air over the cut edge.
   * The whole unit goes with the wall it is on, so the test is per unit, not per mesh.
   */
  const unitCull = useRef(new Map<string, { centre: THREE.Vector3; outward: THREE.Vector3 }>());
  // The corner view may not swing round to the back of the kitchen: from there the units stand on the wall the
  // camera is behind, so the cutaway takes them with it and the room reads as an empty white box. The arc is
  // read from where the units actually are — the widest stretch of the plan with no unit in it is where the
  // camera may stand — so a one-wall kitchen and an L have different limits, and a project with no units has
  // no limit at all.
  const azClamp = useRef<{ min: number; max: number; mid: number } | null>(null);
  /** Which display mode the meshes in the scene were built in; a change rebuilds them. */
  const techMode = useRef<boolean | null>(null);
  /** Which material mode the meshes are currently wearing: null until the first frame. */
  const flatApplied = useRef<boolean | null>(null);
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
  const skyNear = useRef(new Map<string, boolean>());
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
    let r: THREE.WebGLRenderer;
    // Antialiasing is off on a 2x screen. MSAA on 780x1688 of fragments costs more than the edges it smooths, and at
    // DPR 2 the display already resolves them; the phone keeps the sharpness and loses the per-frame fill.
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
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
      const spAngle = Math.atan((halfW * 1.6) / 2.5);
      const sp = new THREE.SpotLight(0xfff0dc, 60 * gainRef.current, 8, spAngle, 0.7, 2.0);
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
    const fill = new THREE.DirectionalLight(0xdce7ff, dirWanted() ? 0.25 * gainRef.current : 0);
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
      for (const sp of wallLabels.current.values()) {
        scene.current?.remove(sp);
        sp.material.map?.dispose();
        sp.material.dispose();
      }
      wallLabels.current.clear();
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
    const cutPlanes: Array<{ centre: THREE.Vector3; outward: THREE.Vector3 }> = [];
    for (const [id, w] of wallCull.current) {
      const m = meshes.current.get(id);
      const outside = w.outward.dot(new THREE.Vector3().subVectors(c.position, w.centre)) > 0.15;
      if (outside) cutPlanes.push(w);
      if (!m) continue;
      m.visible = !outside;
    }
    // Everything standing against a wall goes with it. The splashback and the run behind the cut wall were still
    // drawn from behind and filled half the default frame: they carry their own ids, so the wall's own test never
    // reached them. A mesh within a run's depth of a cut wall's plane, on the room side of it, is part of that wall.
    if (cutPlanes.length) {
      const centreOf = new THREE.Vector3();
      for (const [id, m] of meshes.current) {
        if (wallCull.current.has(id) || !m.visible) continue;
        if (m.userData.kind === 'wall' || m.userData.kind === 'floor' || m.userData.kind === 'ceiling') continue;
        new THREE.Box3().setFromObject(m).getCenter(centreOf);
        for (const w of cutPlanes) {
          const d = w.outward.dot(new THREE.Vector3().subVectors(centreOf, w.centre));
          if (d > -0.75 && d < 0.15) { m.visible = false; break; }
        }
      }
    }
    for (const [id, w] of boxCull.current) {
      const m = meshes.current.get(id);
      if (!m) continue;
      // The same 0.15 as the walls: at 0.05 a unit at a grazing angle outlived the wall it stands on and read
      // as a box floating in the air over the cut edge.
      const outside = w.outward.dot(new THREE.Vector3().subVectors(c.position, w.centre)) > 0.15;
      m.visible = !outside;
    }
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
    if (!insideRoom) {
      for (const [, m] of meshes.current) {
        const uid = m.userData.unitId as string | undefined;
        if (!uid) continue;
        const u = unitCull.current.get(uid);
        if (!u) continue;
        if (u.outward.dot(new THREE.Vector3().subVectors(c.position, u.centre)) > 0.15) m.visible = false;
      }
    }
    // A sky card is only seen from inside the room, through its own opening. From outside it is a pane of sky
    // standing where the wall was cut away, which is what read as a pale slab lying across the floor.
    for (const [id, m] of sky.current) {
      const out = skyOut.current.get(id);
      if (!out) continue;
      const dot = (c.position.x - m.position.x) * out.x + (c.position.z - m.position.z) * out.y;
      m.visible = !skyNear.current.get(id) && dot < 0;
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
    if (paperCaptureWanted || capturePaper) {
      if (ceilGrad.current) {
        hiddenForPaper.push(ceilGrad.current);
        ceilGrad.current.visible = false;
      }
    }
    if (flat || flatApplied.current !== null) {
      if (flatApplied.current !== flat) { applyFlat(meshes.current, flat); flatApplied.current = flat; }
    }
    // One render per update. This used to render here AND schedule a second identical render on the next
    // animation frame, which doubled every frame's cost for a picture that was already on screen.
    // `?perf=1` records the draw's own duration into `window.__renderMs` so a change can be costed in milliseconds
    // instead of argued about. Instrumentation only: it changes nothing that is drawn.
    if (perfWanted()) {
      const t0 = performance.now();
      r.render(s, c);
      const dt = performance.now() - t0;
      const w = window as unknown as { __renderMs?: number[] };
      (w.__renderMs ??= []).push(dt);
    } else {
      r.render(s, c);
    }
    // The sheet's engineering frame is read back HERE, after the frame is drawn and before this tick ends.
    //
    // It used to be read inside the effect that builds the scene, which runs once when the geometry changes — at
    // that moment the camera had not been placed by the preset yet, so the page came out white and stayed white:
    // the effect never ran again to correct it. The drawing buffer is only readable in the same tick as the render
    // (`preserveDrawingBuffer` keeps it, but the camera has to be right first), so this is the one place it works.
    if (technical || capturePaper || paperCaptureWanted) {
      const rr = renderer.current;
      const now = Date.now();
      if (rr && now - lastPaperAt > 1500) {
        lastPaperAt = now;
        const w = rr.domElement.clientWidth, h = rr.domElement.clientHeight;
        try {
          rr.setSize(PAPER_PX.w, PAPER_PX.h, false);
          const pageW = PAPER_PX.w, pageH = PAPER_PX.h;
          c.aspect = pageW / pageH;
          c.updateProjectionMatrix();
          c.updateMatrixWorld(true);
          rr.render(s, c);
          // A lost context still hands back a canvas, and it does so before the browser announces the loss:
          // `isContextLost()` answered no while the frame was solid black. So the question is asked of the PICTURE.
          // A blank frame is not retried at another size and not printed: the sheet says the page did not happen.
          if (isBlankCanvas(rr.domElement)) {
            paperShot = null;
            throw new Error('the paper frame came back blank');
          }
          lastListing = listingOf(meshes.current as unknown as Map<string, THREE.Object3D>);
          paperShot = { dataUrl: rr.domElement.toDataURL('image/jpeg', 0.94), width: rr.domElement.width, height: rr.domElement.height };
          // Which kitchen this frame is a picture of. The sheet falls back to a stored frame on a device with no
          // usable WebGL, and without this the fallback prints a kitchen the client has already changed.
          paperShotSig = sceneSig(project);
          paperFrames += 1;
          // The ceiling goes back on for the screen: he is designing a room, and the page is the only view without it.
          for (const m of hiddenForPaper) m.visible = true;
          rr.setSize(w, h, false);
          c.aspect = w / h;
          c.updateProjectionMatrix();
          rr.render(s, c);
        } catch { /* a canvas that cannot be read back is not worth failing the frame for */ }
      }
    }
  };

  // scene contents: added, updated and disposed by id, never rebuilt wholesale
  useEffect(() => {
    const s = scene.current;
    if (!s) return;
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
    const cutaway = makeCutaway(data, preset, camera.current?.position, technical);
    /** Units standing on a wall the camera is behind: nothing of them is drawn. */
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
        const nearOpening = cutaway((o.min.x + o.max.x) / 2, (o.min.y + o.max.y) / 2);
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
          color: skyTest ? new THREE.Color(0xff00ff) : new THREE.Color(2.45, 2.45, 2.45),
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
          skyNear.current.set(o.id, nearOpening);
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
          new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: technical ? 0 : 1 }),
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
      m.visible = !technical;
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
      if (b.kind === 'wall' && cutaway((b.min.x + b.max.x) / 2, (b.min.y + b.max.y) / 2)) continue;
      if (b.unitId && cutUnits.has(b.unitId)) continue;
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
      if (!technical && showCeiling && rb && ceilWanted()) {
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
          glow.current.visible = gPos.length > 0 && !technical;
        }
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
      // The meshes are new, so they are wearing lit materials again: the flat pass has to run on them.
      flatApplied.current = null;
    }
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
        mesh.userData.tech = technicalSurface(b.kind, isAppliance);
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
        if (!technical && mesh.userData.sig !== sig) {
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
        if (!technical && bs.kind === 'tile') {
          (mesh.material as THREE.MeshStandardMaterial).envMapIntensity = 0.28;
        }
        // The joint sits on the tile module, so the band is counted in tiles rather than one stretched photo.
        if (!technical) {
          const m = mesh.material as THREE.MeshStandardMaterial;
          const rep = splashTileRepeat(along1 - along0, height, bs);
          if (m.map) m.map.repeat.set(rep.x, rep.y);
        }
        if (!technical && (mesh.userData.geoSig !== splashGeoSig || !mesh.userData.geoBuilt)) {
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
        mesh.visible = !bandCut;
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
          if (!technical) tm.color.setHex(bs.trimColour === 'white' ? 0xF2F1EC : colourHex(fin.glassFrame.colour));
          const capH = trimOf(bs.trimMm);
          // 14 mm off the wall, not 3: at the band's own depth the trim sat inside the tile and was never seen.
          const atTrim = frameToWorld(f, (piece.from + piece.to) / 2, 14);
          trim.scale.set(mm(piece.to - piece.from), mm(capH), 0.012);
          trim.position.set(mm(atTrim.x), mm(worktopTop + height - capH / 2), planZ(atTrim.y));
          trim.rotation.set(0, Math.atan2(-f.u.y, f.u.x), 0);
          trim.visible = !bandCut;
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
      if (poly.unitId && cutUnits.has(poly.unitId)) {
        if (mesh) { s.remove(mesh); meshes.current.delete(poly.id); }
        continue;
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
        if (cutaway(out.x, out.y)) {
          if (mesh) { s.remove(mesh); meshes.current.delete(poly.id); }
          continue;
        }
      }
      // A mesh that was hidden once stayed hidden for good: the technical pass hides what it does not draw and
      // nothing ever brought it back, which is how the hood's canopy, lip and chimney vanished and the hood came
      // back as a plain box.
      if (mesh) mesh.visible = true;
      if (!mesh) {
        // The shape is drawn in a y-down plane, so it is mirrored in y to land on z = +plan y; reversing the
        // point order restores the winding the mirror would otherwise turn inside out.
        const isLeafPlate = (poly.cue ?? '').includes('front') || (poly.id ?? '').includes('-front');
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
      // The technical pass has swapped this mesh onto the shared grey material, so writing the finish colour here
      // would tint every grey surface in the room at once.
      const glassPoly = (poly.cue ?? '').includes('glass');
      if (!technical && !glassPoly) material.color.setHex(polygonColour(poly, fin));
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
      if (!technical && (poly.id ?? '').includes('hob-plate')) {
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
      if (!technical && stonePoly && !glassPoly) {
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
      if (!technical && !glassPoly && ((poly.cue ?? '').includes('front') || (poly.id ?? '').includes('-front'))) {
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
        const woodLeaf = leafCarriesGrain(fin.door.finishId) || (() => {
          // «عايز الشغل ده يتطبق على أي مطبخ أعمله»: his own project carries no catalogue product, so every leaf was
          // lacquer and the kitchen he designs had no material at all. A door colour that is a wood tone gets grain;
          // a grey, a white or a blue does not - the earlier fault was a matt grey front drawn as wood.
          const hex = (fin.door.colour ?? '').replace('#', '');
          if (hex.length !== 6) return false;
          const r = parseInt(hex.slice(0, 2), 16), g2 = parseInt(hex.slice(2, 4), 16), b = parseInt(hex.slice(4, 6), 16);
          return r > 70 && r > g2 && g2 > b && r - b > 22;
        })();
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
        // The bow is the door's, not the veneer's, so it does not wait for a PBR set to load: with the leaf block
        // guarded on `leafSet` this line never ran in a scene with no product loaded, and the door stayed flat.
        pm.normalMap = doorBow();
        pm.normalScale = new THREE.Vector2(1, 1);
        pm.needsUpdate = true;
      }
      // A glazed leaf is glass, not lacquer: this branch wrote the leaf's roughness and its reflection over the
      // pane's own material, so a glass door answered the light like a painted panel.
      if (!technical && !glassPoly && ((poly.cue ?? '').includes('front') || (poly.id ?? '').includes('-front'))) {
        reflect.current.push({ mesh, kind: 'front' });
      }
      // The floor is a polygon, not a box, so the tile he picked is dressed here. It was one flat colour, and the
      // tile size in the materials tab changed a number and nothing on the floor. The extrusion's UVs are the plan
      // in metres, so the repeat is 1 / (2 x the tile in metres) rather than a count per slab.
      if (poly.kind === 'floor' && !technical) {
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
                // A strip is a line of light, not a lamp: at 0.85 it clipped to white and stopped dead against the tile, a
        // cut edge where a real strip fades down the wall. The fade is the under-cabinet area light below; the strip
        // itself only has to be bright enough to read as the source.
        const ledMat = new THREE.MeshStandardMaterial({ color: 0xcbb079, emissive: 0xffe6b0, emissiveIntensity: 0.55, roughness: 0.9, metalness: 0 });
        const ledMesh = new THREE.Mesh(ledGeo, ledMat);
        ledMesh.name = 'led-strips';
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
    if (!technical) {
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
      if (!technical) {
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
    // The technical view is a display mode, not a second drawing: the same geometry and the same camera, with the
    // finish colour taken off every surface and the edges drawn instead. His reference drawing is grey on white,
    // not blue — near-white walls you can see through, light grey carcasses, thin grey lines — so the room reads as
    // a box cut open and every partition inside it. It runs over every mesh the build made (boxes, extruded
    // footprints, worktop slabs, the splashback) so no surface is left in its finish colour, and it is applied
    // once per mesh: the effect also re-runs for selection and presets, which must not stack outlines.
    // Paper: the technical view is a sheet, so the room's cream background and its filmic tone curve come off while
    // it is on. ACES on a white background lands it on light grey, which is exactly the "dim render" look.
    {
      const rr = renderer.current;
      if (rr) {
        rr.toneMapping = technical ? THREE.NoToneMapping : THREE.AgXToneMapping;
        rr.toneMappingExposure = technical ? 1 : 0.5;
      }
      const ss = scene.current;
      // The room's cream, held below 1: at 1.55 every opening looked out on pure white and the frame read as a
      // burnt hole. A background is a colour, not a light.
      if (ss) ss.background = technical ? new THREE.Color(1, 1, 1) : new THREE.Color(0.93, 0.90, 0.84);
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
    const fovV = () => (((camera.current?.fov ?? 60) * Math.PI) / 180);
    // The horizontal field is the VERTICAL one and the screen's own aspect, not a 64-degree constant typed beside it.
    // On his phone (390x467, fov 60) the real horizontal field is 51.4 degrees; the presets framed the room for 64 and
    // stood too close, which is a kitchen overflowing the frame and a corner filling the screen. A number used by both
    // the check and the drawing has to be one number, and it has to come from the view.
    const fovH = 2 * Math.atan(Math.tan(fovV() / 2) * Math.max(0.2, camera.current?.aspect ?? 1));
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
      const elev = (35 * Math.PI) / 180;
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
      o.radius = fill(o.radius, o.target.y, mm(project.ceilingHeight));
    }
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
        };
      },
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
      skies: () => [...sky.current.entries()].map(([id, m]) => ({
        id, visible: m.visible, type: (m.material as THREE.Material)?.type ?? null,
        pos: m.position.toArray().map((n) => +n.toFixed(2)),
        scale: m.scale.toArray().map((n) => +n.toFixed(2)),
        rot: [+m.rotation.x.toFixed(2), +m.rotation.y.toFixed(2), +m.rotation.z.toFixed(2)],
        inScene: m.parent === scene.current,
      })),
      mats: () => [...meshes.current.entries()].map(([id, m]) => {
        const mat = m.material as THREE.MeshStandardMaterial;
        return {
          id, visible: m.visible,
          mat: mat?.name ?? null, type: mat?.type ?? null,
          colour: mat?.color ? mat.color.getHexString() : null,
          roughness: mat?.roughness ?? null, metalness: mat?.metalness ?? null,
          env: mat?.envMapIntensity ?? null,
          hasMap: !!mat?.map, hasNormal: !!mat?.normalMap,
        };
      }),
      /** What is actually under a point of the canvas: the mesh ids and colours, nearest first. A dark patch in a
       *  frame is guessed at from a colour and hunted for by elimination otherwise; this answers it in one call. */
      pick: (nx: number, ny: number) => {
        const cam = camera.current;
        if (!cam) return [];
        const rc = new THREE.Raycaster();
        rc.setFromCamera(new THREE.Vector2(nx, ny), cam);
        // Only what is actually drawn: the cull hides a mesh with `visible = false`, and a raycast does not look at
        // that flag. Without this the near wall was reported as 67% of the frame while it was hidden, and the
        // picture was read through a wall that was never in it.
        const shown = (o: THREE.Object3D | null): boolean => { for (let n = o; n; n = n.parent) if (!n.visible) return false; return true; };
        return rc.intersectObjects([...meshes.current.values()], false).filter((h) => shown(h.object)).slice(0, 4).map((h) => {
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
