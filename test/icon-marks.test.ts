import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { inflateSync } from 'node:zlib';
import { test } from 'node:test';

/**
 * The launcher icon is the one picture every client sees first, and the name is chosen against the picture. The
 * mark is drawn by `scripts/icon.py`, so the mark that ships in the APK is whatever that script draws for the mark
 * the build asks for. These tests hold the picture to what a launcher does to it: it is masked into a circle or a
 * squircle, an adaptive icon only guarantees its middle two thirds, and a mark that runs off that edge is cut.
 *
 * They read the pixels instead of trusting the script's own word, and they do not care how a mark is painted: a mark
 * redrawn tomorrow with other shapes still has to land inside the safe zone, still has to be one readable picture,
 * and still must not be another mark's picture.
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

const MARKS = ['forma', 'kadro', 'misatra'] as const;

const built = new Map<string, { dir: string; icon: Png; fg: Png }>();
for (const mark of MARKS) {
  const dir = mkdtempSync(join(tmpdir(), `icon-${mark}-`));
  execFileSync('python3', ['scripts/icon.py', dir], {
    cwd: new URL('..', import.meta.url).pathname,
    env: { ...process.env, ICON_MARK: mark },
    stdio: 'pipe',
  });
  built.set(mark, {
    dir,
    icon: readPng(join(dir, 'icon-512.png')),
    fg: readPng(join(dir, 'icon-foreground-512.png')),
  });
}

test('every mark the pipeline can draw produces the whole set of icons', () => {
  for (const [mark, { dir }] of built) {
    for (const name of ['icon-512.png', 'icon-192.png', 'icon-round-512.png', 'icon-foreground-512.png']) {
      assert.ok(existsSync(join(dir, name)), `${mark} writes ${name}`);
    }
  }
});

test('the adaptive foreground keeps every mark inside the safe zone Android guarantees', () => {
  // Only the middle 66% of an adaptive icon is certain to survive the launcher's mask.
  for (const [mark, { fg }] of built) {
    const lo = Math.floor(fg.width * 0.17);
    const hi = Math.ceil(fg.width * 0.83);
    let ink = 0;
    for (let y = 0; y < fg.height; y += 1) {
      for (let x = 0; x < fg.width; x += 1) {
        const alpha = fg.at(x, y)[3];
        if (alpha < 16) continue;
        ink += 1;
        assert.ok(x >= lo && x < hi && y >= lo && y < hi, `${mark} has ink at ${x},${y}, outside the safe zone`);
      }
    }
    assert.ok(ink > fg.width * fg.height * 0.02, `${mark} has a mark at all, not an empty layer`);
  }
});

test('no two marks ship the same picture', () => {
  const seen = new Map<string, string>();
  for (const [mark, { icon }] of built) {
    const signature = `${icon.width}x${icon.height}:` + [...Array(64)].map((_, i) => {
      const x = Math.floor((i % 8) * (icon.width / 8) + icon.width / 16);
      const y = Math.floor(Math.floor(i / 8) * (icon.height / 8) + icon.height / 16);
      return icon.at(x, y).join(',');
    }).join('|');
    const other = seen.get(signature);
    assert.equal(other, undefined, `${mark} is ${other} again`);
    seen.set(signature, mark);
  }
});

test('each mark is one picture with air around it, not a full block and not a speck', () => {
  for (const [mark, { icon }] of built) {
    const shell = icon.at(2, Math.floor(icon.height / 2));
    let ink = 0;
    for (let y = 0; y < icon.height; y += 1) {
      for (let x = 0; x < icon.width; x += 1) {
        const px = icon.at(x, y);
        if (px[3] > 128 && (Math.abs(px[0] - shell[0]) + Math.abs(px[1] - shell[1]) + Math.abs(px[2] - shell[2]) > 60)) ink += 1;
      }
    }
    const share = ink / (icon.width * icon.height);
    assert.ok(share > 0.03, `${mark} covers ${(share * 100).toFixed(1)}% - too little to read at 48 px`);
    assert.ok(share < 0.45, `${mark} covers ${(share * 100).toFixed(1)}% - the shell is gone`);
  }
});

test('the launcher mask still finds a shell at the corner and at the rim', () => {
  for (const [mark, { icon }] of built) {
    assert.equal(icon.at(0, 0)[3], 0, `${mark} has a rounded corner, not a square block`);
    const mid = Math.floor(icon.height / 2);
    assert.ok(icon.at(2, mid)[3] > 200, `${mark} has its shell at the rim`);
  }
});
