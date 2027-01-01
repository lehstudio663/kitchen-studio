// A small PNG reader, so a picture can be compared in Node instead of in the browser.
//
// The first version of the flat-view guard decoded the two screenshots inside the page with `new Image()` and a data
// URL. It worked on this machine and failed in CI with `the in-page comparison failed: Event` - an image decode error,
// thrown before anything was compared. The renderer there is the same SwiftShader at the same size, so the browser was
// never the thing being tested; taking it out of the comparison removes a moving part that has nothing to do with the
// drawing.
//
// Only what puppeteer's screenshots are: 8-bit, non-interlaced, RGB or RGBA, no palette, no 16-bit.
import { inflateSync } from 'node:zlib';

const paeth = (a, b, c) => {
  const p = a + b - c;
  const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
};

/** @returns {{width:number,height:number,data:Uint8Array}} data is RGB or RGBA, 8 bits per channel. */
export function decodePng(input) {
  // Puppeteer returns a Uint8Array on some Node versions and a Buffer on others; both have the bytes, only one has
  // readUInt32BE. CI runs Node 20 and this box runs Node 22, which is exactly how this was found.
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(input);
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error('not a PNG');
  let pos = 8;
  let width = 0, height = 0, depth = 0, colour = 0, interlace = 0;
  const idat = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString('ascii', pos + 4, pos + 8);
    const body = buf.subarray(pos + 8, pos + 8 + len);
    if (type === 'IHDR') {
      width = body.readUInt32BE(0);
      height = body.readUInt32BE(4);
      depth = body[8];
      colour = body[9];
      interlace = body[12];
    } else if (type === 'IDAT') idat.push(body);
    else if (type === 'IEND') break;
    pos += 12 + len;
  }
  if (depth !== 8) throw new Error(`PNG bit depth ${depth} is not supported`);
  if (interlace !== 0) throw new Error('interlaced PNG is not supported');
  const channels = colour === 6 ? 4 : colour === 2 ? 3 : 0;
  if (!channels) throw new Error(`PNG colour type ${colour} is not supported`);
  const raw = inflateSync(Buffer.concat(idat));
  const stride = width * channels;
  const out = new Uint8Array(width * height * channels);
  let prev = new Uint8Array(stride);
  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (stride + 1)];
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    const cur = new Uint8Array(stride);
    for (let x = 0; x < stride; x += 1) {
      const a = x >= channels ? cur[x - channels] : 0;
      const b = prev[x];
      const c = x >= channels ? prev[x - channels] : 0;
      const v = line[x];
      cur[x] = (filter === 0 ? v
        : filter === 1 ? v + a
          : filter === 2 ? v + b
            : filter === 3 ? v + ((a + b) >> 1)
              : filter === 4 ? v + paeth(a, b, c)
                : (() => { throw new Error(`PNG filter ${filter} is not supported`); })()) & 0xff;
    }
    out.set(cur, y * stride);
    prev = cur;
  }
  return { width, height, channels, data: out };
}

/**
 * Compare two decoded pictures.
 *
 * The renderer can place an antialiased contour a fraction of a pixel differently between two captures. Find edges in
 * both pictures, then exclude a two-pixel radius around either edge. The colour comparison still runs everywhere else;
 * broad changes to a surface or a filled shape remain visible rather than being masked as a whole region.
 */
export function comparePng(a, b, { delta = 8, edgeDelta = 24, edgeRadius = 2, masks = [] } = {}) {
  if (a.width !== b.width || a.height !== b.height) {
    return { error: `size ${a.width}x${a.height} vs ${b.width}x${b.height}` };
  }
  const { width: W, height: H } = a;
  const ca = a.channels, cb = b.channels;
  const lum = (img, i) => 0.299 * img.data[i] + 0.587 * img.data[i + 1] + 0.114 * img.data[i + 2];
  const edge = new Uint8Array(W * H);
  const masked = new Uint8Array(W * H);
  for (const r of masks) {
    const x0 = Math.max(0, Math.floor(r.x));
    const y0 = Math.max(0, Math.floor(r.y));
    const x1 = Math.min(W, Math.ceil(r.x + r.width));
    const y1 = Math.min(H, Math.ceil(r.y + r.height));
    for (let y = y0; y < y1; y += 1) masked.fill(1, y * W + x0, y * W + x1);
  }
  for (const image of [a, b]) {
    const channels = image.channels;
    const rawEdge = new Uint8Array(W * H);
    for (let y = 0; y < H; y += 1) {
      for (let x = 0; x < W; x += 1) {
        const i = (y * W + x) * channels;
        const l = lum(image, i);
        if ((x + 1 < W && Math.abs(lum(image, i + channels) - l) > edgeDelta)
          || (y + 1 < H && Math.abs(lum(image, i + W * channels) - l) > edgeDelta)) rawEdge[y * W + x] = 1;
      }
    }
    for (let p = 0; p < rawEdge.length; p += 1) {
      if (!rawEdge[p]) continue;
      const x = p % W, y = Math.floor(p / W);
      for (let dy = -edgeRadius; dy <= edgeRadius; dy += 1) {
        for (let dx = -edgeRadius; dx <= edgeRadius; dx += 1) {
          if (dx * dx + dy * dy > edgeRadius * edgeRadius) continue;
          const nx = x + dx, ny = y + dy;
          if (nx >= 0 && nx < W && ny >= 0 && ny < H) edge[ny * W + nx] = 1;
        }
      }
    }
  }
  const seen = new Set();
  let differ = 0, maxDelta = 0, edgeCount = 0, maskedCount = 0;
  for (let p = 0; p < W * H; p += 1) {
    const ia = p * ca, ib = p * cb;
    seen.add(`${a.data[ia]},${a.data[ia + 1]},${a.data[ia + 2]}`);
    if (masked[p]) { maskedCount += 1; continue; }
    if (edge[p]) { edgeCount += 1; continue; }
    const d = Math.max(
      Math.abs(a.data[ia] - b.data[ib]),
      Math.abs(a.data[ia + 1] - b.data[ib + 1]),
      Math.abs(a.data[ia + 2] - b.data[ib + 2]),
    );
    if (d > maxDelta) maxDelta = d;
    if (d > delta) differ += 1;
  }
  return { w: W, h: H, differ, maxDelta, colours: seen.size, total: W * H, counted: W * H - edgeCount - maskedCount, edgeCount, maskedCount };
}
