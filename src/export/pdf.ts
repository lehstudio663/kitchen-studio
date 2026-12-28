/**
 * Minimal PDF writer (no dependency): one page per raster page, JPEG inside, A4 landscape.
 * Pure bytes in, pure bytes out, so it runs in tests without a DOM.
 */
export interface PdfImagePage {
  /** JPEG bytes (baseline, 8-bit, RGB or greyscale). */
  jpeg: Uint8Array;
  width: number;
  height: number;
  /** Page size in points, for a sheet that must print at its stated scale. Left out, the page is A4 landscape. */
  pageW?: number;
  pageH?: number;
}

const PAGE_W = 842; // A4 landscape, points
const PAGE_H = 595;
/**
 * The printer's margin, in points, kept clear on a page the sheet does not size for itself.
 *
 * A page the sheet DOES size is a measured sheet: its own width is the drawing's width divided by the printed
 * scale, so any margin taken off it shrinks the drawing and the scale printed on it becomes a lie. On his own
 * kitchen 1:50 printed as 1:53. Those pages are fitted edge to edge and get no margin at all.
 */
const MARGIN = 22;
/** A4 landscape, the default page, in millimetres: what a sheet prints on when it does not state a scale. */
export const MM_PER_POINT = 25.4 / 72;

const ascii = (s: string): Uint8Array => new TextEncoder().encode(s);

/**
 * Place a width x height image inside the page box, keeping its aspect ratio, centred.
 *
 * `margin` is the clear band left on every side. A scaled sheet passes 0: its page was derived from the drawing and
 * the scale it prints, so the drawing must reach the page edge or the print measures short.
 */
export function fit(w: number, h: number, pw = PAGE_W, ph = PAGE_H, margin = MARGIN): { x: number; y: number; w: number; h: number } {
  const boxW = Math.max(1, pw - margin * 2);
  const boxH = Math.max(1, ph - margin * 2);
  const k = Math.min(boxW / w, boxH / h);
  const fw = w * k;
  const fh = h * k;
  // Centre on the page this image was fitted to. Centring on PAGE_W/PAGE_H put every elevation of a page
  // that is not A4 landscape outside its own page, and what got cut was the title and the dimension lines.
  return { x: (pw - fw) / 2, y: (ph - fh) / 2, w: fw, h: fh };
}

export function buildPdf(pages: PdfImagePage[], title = 'Kitchen sheet'): Uint8Array {
  if (!pages.length) throw new Error('buildPdf needs at least one page');
  const chunks: Uint8Array[] = [];
  let length = 0;
  const push = (b: Uint8Array): void => { chunks.push(b); length += b.length; };
  const offsets: number[] = [];
  const obj = (body: string | Uint8Array, head: string): void => {
    offsets.push(length);
    push(ascii(head + '\n'));
    push(typeof body === 'string' ? ascii(body) : body);
    push(ascii('\nendobj\n'));
  };

  // 1 catalog, 2 pages, then per page: page / contents / image
  const kids: string[] = [];
  pages.forEach((_, i) => kids.push(`${3 + i * 3} 0 R`));

  push(ascii('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n'));
  obj(`<< /Type /Catalog /Pages 2 0 R /ViewerPreferences << /DisplayDocTitle true >> >>`, '1 0 obj');
  obj(`<< /Type /Pages /Kids [${kids.join(' ')}] /Count ${pages.length} >>`, '2 0 obj');

  pages.forEach((p, i) => {
    const pageNo = 3 + i * 3;
    const pw = p.pageW ?? PAGE_W, ph = p.pageH ?? PAGE_H;
    // A page the sheet sized for itself is printed at its stated scale, so it is fitted edge to edge.
    const box = fit(p.width, p.height, pw, ph, p.pageW !== undefined && p.pageH !== undefined ? 0 : MARGIN);
    const content = `q ${box.w.toFixed(2)} 0 0 ${box.h.toFixed(2)} ${box.x.toFixed(2)} ${box.y.toFixed(2)} cm /Im0 Do Q`;
    obj(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw.toFixed(2)} ${ph.toFixed(2)}] ` +
        `/Resources << /XObject << /Im0 ${pageNo + 2} 0 R >> /ProcSet [/PDF /ImageC] >> ` +
        `/Contents ${pageNo + 1} 0 R >>`,
      `${pageNo} 0 obj`,
    );
    obj(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`, `${pageNo + 1} 0 obj`);
    const head = ascii(
      `${pageNo + 2} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${p.width} /Height ${p.height} ` +
        `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.length} >>\nstream\n`,
    );
    offsets.push(length);
    push(head);
    push(p.jpeg);
    push(ascii('\nendstream\nendobj\n'));
  });

  const xrefAt = length;
  const total = 3 + pages.length * 3;
  let xref = `xref\n0 ${total}\n0000000000 65535 f \n`;
  for (const off of offsets) xref += `${String(off).padStart(10, '0')} 00000 n \n`;
  push(ascii(xref));
  push(ascii(`trailer\n<< /Size ${total} /Root 1 0 R /Info << /Title (${title.replace(/[()\\]/g, ' ')}) >> >>\nstartxref\n${xrefAt}\n%%EOF\n`));
  const out = new Uint8Array(length);
  let at = 0;
  for (const c of chunks) { out.set(c, at); at += c.length; }
  return out;
}
