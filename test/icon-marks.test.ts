import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { inflateSync } from 'node:zlib';

/**
 * The launcher icon is the one picture every client sees first, and the name was chosen against it. `scripts/icon.py`
 * draws it, and these tests read the pictures it wrote - the bytes in `public/`, the files the site and the APK ship.
 *
 * They hold the picture to what a launcher does to it: it masks the icon into a circle or a squircle, an adaptive or
 * maskable icon only guarantees its middle two thirds, and a mark that runs off that edge is cut. They do not care how
 * the mark is painted, so a redraw tomorrow still has to land inside the safe zone.
 *
 * They read the committed files and never run the script, because the build runs `npm test` before it installs Pillow:
 * a test that needs the drawing library would fail the whole build for a reason that has nothing to do with the app.
 */

type Png = { width: number; height: number; at: (x: number, y: number) => [number, number, number, number] };

/** Decode the 8-bit RGBA PNGs Pillow writes: IHDR, one IDAT, the five filter types. */
function readPng(path: string): Png {
  const buf = readFileSync(path);
  assert.equal(buf.readUInt32BE(0), 0x89504e47, `${path} is a PNG`);
  let pos = 8;
  let width = 0;
  let height = 0;
  const idat: Buffer[] = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const kind = buf.toString('latin1', pos + 4, pos + 8);
    const body = buf.subarray(pos + 8, pos + 8 + len);
    if (kind === 'IHDR') {
      width = body.readUInt32BE(0);
      height = body.readUInt32BE(4);
      assert.equal(body[8], 8, 'eight bits a channel');
      assert.equal(body[9], 6, 'RGBA, not palette');
    } else if (kind === 'IDAT') idat.push(body);
    else if (kind === 'IEND') break;
    pos += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const stride = width * 4;
  const out = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (stride + 1)] ?? 0;
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let i = 0; i < stride; i += 1) {
      const a = i >= 4 ? (out[y * stride + i - 4] ?? 0) : 0;
      const b = y > 0 ? (out[(y - 1) * stride + i] ?? 0) : 0;
      const c = i >= 4 && y > 0 ? (out[(y - 1) * stride + i - 4] ?? 0) : 0;
      let v = line[i] ?? 0;
      if (filter === 1) v += a;
      else if (filter === 2) v += b;
      else if (filter === 3) v += (a + b) >> 1;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      out[y * stride + i] = v & 0xff;
    }
  }
  return {
    width,
    height,
    at: (x, y) => {
      const i = y * stride + x * 4;
      return [out[i] ?? 0, out[i + 1] ?? 0, out[i + 2] ?? 0, out[i + 3] ?? 0];
    },
  };
}

const here = new URL('..', import.meta.url).pathname;
const icon = (name: string): Png => readPng(join(here, 'public', name));

/** Ink is anything painted over the shell: the mark, whatever colour it is drawn in. */
function inkShare(png: Png): number {
  const shell = png.at(2, Math.floor(png.height / 2));
  let ink = 0;
  for (let y = 0; y < png.height; y += 1) {
    for (let x = 0; x < png.width; x += 1) {
      const px = png.at(x, y);
      if (px[3] > 128 && Math.abs(px[0] - shell[0]) + Math.abs(px[1] - shell[1]) + Math.abs(px[2] - shell[2]) > 60) ink += 1;
    }
  }
  return ink / (png.width * png.height);
}

test('every size the manifest offers exists at that size', () => {
  const manifest = JSON.parse(readFileSync(join(here, 'public/manifest.webmanifest'), 'utf8'));
  for (const entry of manifest.icons as Array<{ src: string; sizes: string }>) {
    const [w, h] = entry.sizes.split('x').map(Number);
    const png = icon(entry.src);
    assert.equal(png.width, w, `${entry.src} is ${entry.sizes}`);
    assert.equal(png.height, h, `${entry.src} is ${entry.sizes}`);
    assert.ok(statSync(join(here, 'public', entry.src)).size > 0, `${entry.src} has bytes`);
  }
  for (const size of [48, 72, 96, 144, 192, 512]) {
    assert.ok(statSync(join(here, 'public', `icon-${size}.png`)).size > 0, `icon-${size}.png ships`);
  }
});

test('the maskable icon is full bleed and its mark sits inside the safe zone', () => {
  // A maskable icon is cut to a circle, a squircle or a teardrop depending on the phone. Only the middle 66% of the
  // canvas is guaranteed to survive, and the shell has to reach the edges so nothing shows through the mask.
  for (const name of ['icon-maskable-512.png', 'icon-maskable-192.png']) {
    const png = icon(name);
    assert.equal(png.at(0, 0)[3], 255, `${name} has no rounded corner to lose`);
    assert.equal(png.at(png.width - 1, png.height - 1)[3], 255, `${name} reaches its far corner`);
    const lo = Math.floor(png.width * 0.17);
    const hi = Math.ceil(png.width * 0.83);
    const shell = png.at(2, Math.floor(png.height / 2));
    for (let y = 0; y < png.height; y += 1) {
      for (let x = 0; x < png.width; x += 1) {
        const px = png.at(x, y);
        const isInk = Math.abs(px[0] - shell[0]) + Math.abs(px[1] - shell[1]) + Math.abs(px[2] - shell[2]) > 60;
        if (!isInk) continue;
        assert.ok(x >= lo && x < hi && y >= lo && y < hi, `${name} has ink at ${x},${y}, outside the safe zone`);
      }
    }
  }
});

test('the adaptive foreground is transparent around the mark, so the launcher never crops it', () => {
  const fg = icon('icon-foreground-512.png');
  assert.equal(fg.at(0, 0)[3], 0, 'the foreground layer is transparent at its edge');
  const lo = Math.floor(fg.width * 0.17);
  const hi = Math.ceil(fg.width * 0.83);
  let ink = 0;
  for (let y = 0; y < fg.height; y += 1) {
    for (let x = 0; x < fg.width; x += 1) {
      if (fg.at(x, y)[3] < 16) continue;
      ink += 1;
      assert.ok(x >= lo && x < hi && y >= lo && y < hi, `the foreground has ink at ${x},${y}, outside the safe zone`);
    }
  }
  assert.ok(ink > fg.width * fg.height * 0.02, 'the foreground carries a mark at all');
});

test('the plain icons are one readable picture with air around it', () => {
  for (const size of [48, 72, 96, 144, 192, 512]) {
    const png = icon(`icon-${size}.png`);
    assert.equal(png.at(0, 0)[3], 0, `icon-${size} has a rounded corner, not a square block`);
    const share = inkShare(png);
    assert.ok(share > 0.03, `icon-${size} covers ${(share * 100).toFixed(1)}% - too little to read`);
    assert.ok(share < 0.45, `icon-${size} covers ${(share * 100).toFixed(1)}% - the shell is gone`);
  }
});

test('the logo tile is the mark cropped tight, for the brand strip at 20 px', () => {
  const logo = icon('logo-64.png');
  assert.equal(logo.width, 64);
  const share = inkShare(logo);
  assert.ok(share > 0.15, `the tile gives the mark the frame (${(share * 100).toFixed(1)}%)`);
  assert.ok(share < 0.6, `the tile still has a shell around the mark (${(share * 100).toFixed(1)}%)`);
});
