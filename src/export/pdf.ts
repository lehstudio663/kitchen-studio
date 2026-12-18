/**
 * Minimal PDF writer (no dependency): one page per raster page, JPEG inside, A4 landscape.
 * Pure bytes in, pure bytes out, so it runs in tests without a DOM.
 */
export interface PdfImagePage {
  /** JPEG bytes (baseline, 8-bit, RGB or greyscale). */
  jpeg: Uint8Array;
  width: number;
  height: number;
}

const PAGE_W = 842; // A4 landscape, points
const PAGE_H = 595;
const MARGIN = 22;

const ascii = (s: string): Uint8Array => new TextEncoder().encode(s);

/** Place a width x height image inside the page box, keeping its aspect ratio, centred. */
function fit(w: number, h: number): { x: number; y: number; w: number; h: number } {
  const boxW = PAGE_W - MARGIN * 2;
  const boxH = PAGE_H - MARGIN * 2;
  const k = Math.min(boxW / w, boxH / h);
  const fw = w * k;
  const fh = h * k;
  return { x: (PAGE_W - fw) / 2, y: (PAGE_H - fh) / 2, w: fw, h: fh };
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
    const box = fit(p.width, p.height);
    const content = `q ${box.w.toFixed(2)} 0 0 ${box.h.toFixed(2)} ${box.x.toFixed(2)} ${box.y.toFixed(2)} cm /Im0 Do Q`;
    obj(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] ` +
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
