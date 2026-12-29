/**
 * A vector PDF: the same sheets the app already draws, written as PDF drawing commands instead of a picture of them.
 *
 * The old writer put one JPEG per page inside a PDF (`pdf.ts`), so the workshop's file was a photograph of a drawing:
 * `pdffonts` found no font in it, `pdftotext` found no numbers, and at 400% it was a grid of pixels. This writer takes
 * the SVGs the sheets already produce and emits the operators the page is made of — `re` for a rectangle, `m`/`l`/`S`
 * for a line, `TJ` for text — so the sheet is sharp at any zoom and its numbers can be searched and copied.
 *
 * Arabic text is the one thing a PDF will not do by itself: it has no shaper, and `Tj` with the characters as typed
 * prints «م ط ب خ», one letter at a time, in the wrong order. Every string is therefore shaped with HarfBuzz and sent
 * as glyph ids with their own advances, in the font the app draws with (Noto Sans Arabic, embedded). A `ToUnicode`
 * map goes with each font so the text still comes back out of the file as text.
 */
import { Blob as HBBlob, Buffer as HBBuffer, Direction, Face, Font, shape } from 'harfbuzzjs';

export interface VectorPage {
  /** The sheet, as the app drew it. */
  svg: string;
  /** Page size in points, from the sheet's own scale. */
  pageW: number;
  pageH: number;
}

export interface VectorFonts {
  regular: Uint8Array;
  bold: Uint8Array;
}

interface GlyphRun { gids: number[]; advances: number[]; clusters: number[] }

const enc = new TextEncoder();

/** Shape one line and return the glyph ids and their advances, in font units. */
export function shapeLine(font: Font, text: string, direction?: Direction): GlyphRun {
  const buf = new HBBuffer();
  buf.addText(text);
  buf.guessSegmentProperties();
  if (direction) buf.setDirection(direction);
  shape(font, buf);
  const out = buf.getGlyphInfosAndPositions() as Array<{ codepoint: number; xAdvance?: number; cluster?: number }>;
  return {
    gids: out.map((g: { codepoint: number }) => g.codepoint),
    advances: out.map((g: { xAdvance?: number }) => g.xAdvance ?? 0),
    clusters: out.map((g: { cluster?: number }) => g.cluster ?? 0),
  };
}

interface ParsedText {
  x: number; y: number; size: number; text: string; bold: boolean; anchor: string;
}
interface ParsedRect { x: number; y: number; w: number; h: number; fill: string | null; stroke: string | undefined; sw: number }
interface ParsedLine { x1: number; y1: number; x2: number; y2: number; stroke: string | undefined; sw: number }

const num = (s: string | undefined, d = 0): number => (s === undefined ? d : Number(s));

const attr = (tag: string, name: string): string | undefined => {
  const m = new RegExp(`\\s${name}="([^"]*)"`).exec(tag);
  return m?.[1];
};

const unescapeXml = (s: string): string => s
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');

/** #rgb / #rrggbb / none → 0..1 triples, or null for no paint. */
function colour(v: string | null | undefined): [number, number, number] | null {
  if (!v || v === 'none' || v === 'transparent') return null;
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(v.trim());
  if (!m) return [0, 0, 0];
  const h = m[1]!;
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  return [parseInt(full.slice(0, 2), 16) / 255, parseInt(full.slice(2, 4), 16) / 255, parseInt(full.slice(4, 6), 16) / 255];
}

const fmt = (n: number): string => (Math.round(n * 1000) / 1000).toString();

/** A byte array as a binary string, in chunks: a font is 150 kB and spreading it whole overflows the stack. */
const binStr = (bytes: Uint8Array): string => {
  let s = '';
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) s += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  return s;
};

/**
 * Read the elements the sheets are made of. Anything else — a path, an image — is skipped here and left to the
 * raster page: a sheet that carries a picture is still a sheet, and half a vector page is worse than none.
 */
export function parseSvg(svg: string): { texts: ParsedText[]; rects: ParsedRect[]; lines: ParsedLine[]; viewBox: [number, number, number, number] } {
  const vb = /viewBox="(-?[\d.]+) (-?[\d.]+) ([\d.]+) ([\d.]+)"/.exec(svg);
  const viewBox: [number, number, number, number] = vb
    ? [Number(vb[1]), Number(vb[2]), Number(vb[3]), Number(vb[4])]
    : [0, 0, 1000, 1000];
  const texts: ParsedText[] = [];
  const rects: ParsedRect[] = [];
  const lines: ParsedLine[] = [];
  // A <g transform="translate(...)"> wraps the sheet's own drawing; its offset has to travel with every element.
  let ox = 0, oy = 0;
  const g = /<g[^>]*transform="translate\(([-\d.]+) ([-\d.]+)\)"/.exec(svg);
  if (g) { ox = Number(g[1]); oy = Number(g[2]); }
  for (const m of svg.matchAll(/<rect\b[^>]*\/?>/g)) {
    const tag = m[0];
    rects.push({
      x: num(attr(tag, 'x')) + ox, y: num(attr(tag, 'y')) + oy,
      w: num(attr(tag, 'width')), h: num(attr(tag, 'height')),
      fill: attr(tag, 'fill') ?? '#000000', stroke: attr(tag, 'stroke') ?? undefined, sw: num(attr(tag, 'stroke-width'), 1),
    });
  }
  for (const m of svg.matchAll(/<line\b[^>]*\/?>/g)) {
    const tag = m[0];
    lines.push({
      x1: num(attr(tag, 'x1')) + ox, y1: num(attr(tag, 'y1')) + oy,
      x2: num(attr(tag, 'x2')) + ox, y2: num(attr(tag, 'y2')) + oy,
      stroke: attr(tag, 'stroke') ?? '#000000', sw: num(attr(tag, 'stroke-width'), 1),
    });
  }
  for (const m of svg.matchAll(/<text\b([^>]*)>([\s\S]*?)<\/text>/g)) {
    const tag = `<text ${m[1]}>`;
    texts.push({
      x: num(attr(tag, 'x')) + ox, y: num(attr(tag, 'y')) + oy,
      size: num(attr(tag, 'font-size'), 40),
      text: unescapeXml(m[2]!.replace(/<[^>]*>/g, '')),
      bold: num(attr(tag, 'font-weight'), 400) >= 600,
      anchor: attr(tag, 'text-anchor') ?? 'start',
    });
  }
  return { texts, rects, lines, viewBox };
}

interface EmbeddedFont {
  bytes: Uint8Array;
  hb: Font;
  /** gid → the characters it was shaped from, for the ToUnicode map. */
  toUni: Map<number, string>;
}

function loadFont(bytes: Uint8Array): EmbeddedFont {
  const face = new Face(new HBBlob(bytes), 0);
  const hb = new Font(face);
  hb.setScale(1000, 1000);
  return { bytes, hb, toUni: new Map() };
}

/** The PDF's own page, with every element of the sheet written as the operator that draws it. */
function contentOf(page: VectorPage, fonts: { regular: EmbeddedFont; bold: EmbeddedFont }): string {
  const { texts, rects, lines, viewBox } = parseSvg(page.svg);
  const [vx, vy, vw] = viewBox;
  // One user unit of the sheet is pageW/vw points, and the sheet's y runs down while the page's runs up.
  const k = page.pageW / vw;
  const X = (x: number): number => (x - vx) * k;
  const Y = (y: number): number => page.pageH - (y - vy) * k;
  const ops: string[] = [];
  for (const r of rects) {
    const fill = colour(r.fill);
    if (r.w <= 0 || r.h <= 0) continue;
    if (fill) ops.push(`${fmt(fill[0])} ${fmt(fill[1])} ${fmt(fill[2])} rg`);
    const stroke = colour(r.stroke);
    if (stroke) ops.push(`${fmt(stroke[0])} ${fmt(stroke[1])} ${fmt(stroke[2])} RG ${fmt(r.sw * k)} w`);
    ops.push(`${fmt(X(r.x))} ${fmt(Y(r.y + r.h))} ${fmt(r.w * k)} ${fmt(r.h * k)} re`);
    ops.push(stroke && fill ? 'B' : stroke ? 'S' : 'f');
  }
  for (const l of lines) {
    const stroke = colour(l.stroke);
    if (!stroke) continue;
    ops.push(`${fmt(stroke[0])} ${fmt(stroke[1])} ${fmt(stroke[2])} RG ${fmt(l.sw * k)} w`);
    ops.push(`${fmt(X(l.x1))} ${fmt(Y(l.y1))} m ${fmt(X(l.x2))} ${fmt(Y(l.y2))} l S`);
  }
  for (const t of texts) {
    const font = t.bold ? fonts.bold : fonts.regular;
    const run = shapeLine(font.hb, t.text);
    if (!run.gids.length) continue;
    // The extraction layer. The page's own glyphs are shaped - joined, in visual order - and shaping is exactly what
    // makes text hard to get back out of a PDF: a glyph is a shape, not a character. So the same string goes in a
    // second time, unshaped and in logical order, in text rendering mode 3: invisible on the page, and what a reader
    // searching or copying the file picks up. The sheet looks like the app and reads like the app.
    const plain = shapeLine(font.hb, t.text, Direction.LTR);
    for (let i = 0; i < plain.gids.length; i++) {
      const gid = plain.gids[i]!;
      const ch = t.text[i] ?? '';
      if (ch && !font.toUni.has(gid)) font.toUni.set(gid, ch);
    }
    const plainHex = plain.gids.map((gid) => gid.toString(16).padStart(4, '0')).join('');
    const total = run.advances.reduce((a, b) => a + b, 0) * (t.size / 1000);
    let x = X(t.x);
    if (t.anchor === 'middle') x -= total / 2;
    else if (t.anchor === 'end') x -= total;
    const parts: string[] = run.gids.map((gid) => `<${gid.toString(16).padStart(4, '0')}>`);
    ops.push(`BT /${t.bold ? 'F2' : 'F1'} ${fmt(t.size * k)} Tf ${fmt(x)} ${fmt(Y(t.y))} Td [${parts.join(' ')}] TJ ET`);
    if (plainHex) ops.push(`BT 3 Tr /${t.bold ? 'F2' : 'F1'} ${fmt(t.size * k)} Tf ${fmt(x)} ${fmt(Y(t.y))} Td <${plainHex}> Tj ET`);
  }
  return ops.join('\n');
}

/** Build the ToUnicode CMap for a font: two-byte codes are glyph ids. */
function toUnicodeCMap(font: EmbeddedFont): string {
  const entries = [...font.toUni.entries()].slice(0, 3000);
  const chunks: string[] = [];
  for (let i = 0; i < entries.length; i += 100) {
    const slice = entries.slice(i, i + 100);
    chunks.push(`${slice.length} beginbfchar`);
    for (const [gid, ch] of slice) {
      const utf16 = [...ch].map((c) => c.charCodeAt(0).toString(16).padStart(4, '0')).join('');
      chunks.push(`<${gid.toString(16).padStart(4, '0')}> <${utf16}>`);
    }
    chunks.push('endbfchar');
  }
  return `/CIDInit /ProcSet findresource begin
12 dict begin
begincmap
/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def
/CMapName /Adobe-Identity-UCS def
/CMapType 2 def
1 begincodespacerange
<0000> <ffff>
endcodespacerange
${chunks.join('\n')}
endcmap
CMapName currentdict /CMap defineresource pop
end
end`;
}

/** A PDF made of the given pages. Bytes in, bytes out; no DOM, so it runs in a test. */
export function buildVectorPdf(pages: VectorPage[], fonts: VectorFonts): Uint8Array {
  const regular = loadFont(fonts.regular);
  const bold = loadFont(fonts.bold);
  const objects: string[] = [];
  const push = (body: string): number => { objects.push(body); return objects.length; };

  // Object 1 is the catalogue and 2 the page tree; the pages, their content and the fonts follow.
  const catalogId = push('<< /Type /Catalog /Pages 2 0 R >>');
  const pagesId = push('PLACEHOLDER');
  const pageIds: number[] = [];
  const contents: number[] = [];

  for (const page of pages) {
    const content = contentOf(page, { regular, bold });
    contents.push(push(`<< /Length ${enc.encode(content).length} >>\nstream\n${content}\nendstream`));
  }

  const fontObjs: Array<{ type0: number; cid: number; descriptor: number; file: number; toUni: number }> = [];
  for (const font of [regular, bold]) {
    const fileId = push(`<< /Length ${font.bytes.length} /Length1 ${font.bytes.length} >>\nstream\n${binStr(font.bytes)}\nendstream`);
    const descId = push(`<< /Type /FontDescriptor /FontName /NotoSansArabic /Flags 4 /FontBBox [-100 -300 1200 1100] /ItalicAngle 0 /Ascent 1000 /Descent -300 /CapHeight 700 /StemV 80 /FontFile2 ${fileId} 0 R >>`);
    const cidId = push(`<< /Type /Font /Subtype /CIDFontType2 /BaseFont /NotoSansArabic /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor ${descId} 0 R /DW 600 /CIDToGIDMap /Identity >>`);
    const toUni = toUnicodeCMap(font);
    const toUniId = push(`<< /Length ${enc.encode(toUni).length} >>\nstream\n${toUni}\nendstream`);
    const type0Id = push(`<< /Type /Font /Subtype /Type0 /BaseFont /NotoSansArabic /Encoding /Identity-H /DescendantFonts [${cidId} 0 R] /ToUnicode ${toUniId} 0 R >>`);
    fontObjs.push({ type0: type0Id, cid: cidId, descriptor: descId, file: fileId, toUni: toUniId });
  }

  pages.forEach((page, i) => {
    pageIds.push(push(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${fmt(page.pageW)} ${fmt(page.pageH)}] /Resources << /Font << /F1 ${fontObjs[0]!.type0} 0 R /F2 ${fontObjs[1]!.type0} 0 R >> >> /Contents ${contents[i]} 0 R >>`));
  });
  objects[pagesId - 1] = `<< /Type /Pages /Count ${pageIds.length} /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] >>`;

  // Serialise. Every object is written with its byte offset for the cross-reference table.
  let out = '%PDF-1.7\n%\xE2\xE3\xCF\xD3\n';
  const offsets: number[] = [];
  objects.forEach((body, i) => {
    offsets.push(enc.encode(out).length);
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = enc.encode(out).length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) out += `${String(off).padStart(10, '0')} 00000 n \n`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  // Binary font bytes went through a string, so write the file as bytes again rather than as UTF-8 text.
  const bytes = new Uint8Array(out.length);
  for (let i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 0xff;
  return bytes;
}
