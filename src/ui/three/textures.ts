/* Procedural maps and the finishes they stand for: brushed aluminium, worktop stone, wood grain, a bowed door
 * face, the sky card outside a window, a tiled wall. Moved out of `ThreeView.tsx` unchanged: the file was 274 KB in
 * one blob, and this environment zeroed the first 128 KiB of it in the object store five times. */
import { entryById } from '../../core/catalogue';
import { TILE_CELLS, colourHex } from '../../core/finish';
import { cityRows } from '../../render3d/city';
import { mm } from '../../render3d/units';
import * as THREE from 'three';


/** Small procedural maps, made once: a brushed direction for aluminium, a grain for the worktop. Flat colours
 *  with a roughness number read as a render preview; a surface needs something in it to be a material. */
export function brushedTexture(): THREE.Texture {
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

export function skyTexture(): THREE.Texture {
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
export let worktopStoneTex: { key: string; tex: THREE.Texture | null } | null = null;
export function worktopStone(wt: { colour: string; kind: 'plain' | 'veined'; veinColour: string; veinDensity: number; catalogueId?: string }): THREE.Texture | null {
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

export function stoneTexture(): THREE.Texture {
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
export function seeded(seed: number): () => number {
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
export function boardTexture(wMm: number, hMm: number, look: { base: string; vein: string; veins: number; speckle?: number; bands?: number }, jointWanted: number, seedKey: string): THREE.Texture {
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
export let grainTex: THREE.Texture | null = null;
export let bowTex: THREE.Texture | null = null;
/**
 * A door face is not flat, and a flat face cannot show a reflection that changes across it: every pixel answers the
 * room the same way, so the door comes out one value (std 2.4 of 255 measured) however the light or the environment
 * is set. A real leaf is bowed by a millimetre or two across its width, and that bow is what makes the highlight
 * travel across the door. This bakes the bow as a normal gradient - about 3 degrees of tilt at each edge - which is
 * the cheapest possible fix: one texture, no geometry, no extra draw.
 */
export function doorBow(): THREE.Texture {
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
export let skyTex: THREE.Texture | null = null;
export function skyCard(): THREE.Texture {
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

export function leafGrain(): THREE.Texture {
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
      // «الخشب بلوك مسطح»: at 0.008-0.026 the grain was invisible at phone scale - a door is 60 px wide in a
      // 360-px frame, and a 2% modulation of the colour is under one step of 8-bit. 0.02-0.07 is a veneer's own
      // contrast against a lacquer, and it still multiplies his colour rather than replacing it.
      const a = 0.02 + rnd() * 0.05;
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

export function tileTexture(wMm: number, hMm: number, colour: string, jointWanted = 3, jointColour = '#B4AFA5', jointMinPx = 1.5, cellPx = 192): THREE.Texture {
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
export function shadeHex(hex: string, k: number): string {
  const n = colourHex(hex);
  const r = Math.min(255, Math.round(((n >> 16) & 255) * k));
  const g = Math.min(255, Math.round(((n >> 8) & 255) * k));
  const b = Math.min(255, Math.round((n & 255) * k));
  return `rgb(${r},${g},${b})`;
}
