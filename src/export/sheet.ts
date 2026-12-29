/**
 * Browser side of the sheet export: rasterise the same SVG the app draws, then hand the pages to
 * the PDF writer. Nothing here invents geometry — every page is a picture of the real renderer.
 */
import type { Project } from '../core/types';
import { wallFrames } from '../core/room';
import { bidi } from '../core/format';
import { planSvg } from '../render2d/planSvg';
import { cutListPages, cutListRows } from '../render2d/cutListSvg';
import { elevationSvg, pickScale } from '../render2d/elevationSvg';
import { freeUnitsSvg } from '../render2d/freeUnitsSvg';
import { unitDetailSvg } from '../render2d/unitDetailSvg';
import { doorScheduleSvg, doorRows } from '../render2d/doorScheduleSvg';
import { pointsScheduleSvg, pointRows } from '../render2d/pointsScheduleSvg';
import { unitPositionsSvg, unitPositionRows } from '../render2d/unitPositionsSvg';
import { separatorsSvg, separatorRows } from '../render2d/separatorsSvg';
import { buildPdf, type PdfImagePage } from './pdf';
import { DEFAULT_FINISHES, finishesOf } from '../core/finish';
import { entryById, sizeLabel } from '../core/catalogue';

const b64 = (s: string): Uint8Array => {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
};

/**
 * The page a sheet declares for itself, in points.
 *
 * A scaled sheet states its scale and its own width in millimetres; the PDF page is sized to that, so printing it
 * at 100% gives the scale printed on the drawing. A sheet with no scale keeps the A4 page.
 */
export function pageOf(svg: string): { pageW: number; pageH: number } | undefined {
  const m = /viewBox="([-\d.]+) ([-\d.]+) ([\d.]+) ([\d.]+)"/.exec(svg);
  const sc = /data-scale="(\d+)"/.exec(svg);
  if (!m || !sc) return undefined;
  const mmPerPoint = 25.4 / 72;
  const scale = Number(sc[1]);
  return { pageW: Number(m[3]) / scale / mmPerPoint, pageH: Number(m[4]) / scale / mmPerPoint };
}

function viewBoxOf(svg: string): { w: number; h: number } {
  const m = /viewBox="([-\d.]+) ([-\d.]+) ([\d.]+) ([\d.]+)"/.exec(svg);
  if (!m) throw new Error('svg has no viewBox');
  return { w: Number(m[3]), h: Number(m[4]) };
}

/** Put a heading inside the drawing's own coordinates, so it scales with the page. */
function withHeading(svg: string, text: string): string {
  const m = /viewBox="([-\d.]+) ([-\d.]+) ([\d.]+) ([\d.]+)"/.exec(svg);
  if (!m) return svg;
  const x = Number(m[1]), y = Number(m[2]), w = Number(m[3]);
  const fs = w / 38;
  // The heading is the one string on the sheet that never went through the isolate: «مطبخ تجربة AA0A6» came out with
  // the id torn off and the «#» at the start of the line. bidi() pins every Latin and digit run where it was written.
  const safe = bidi(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const node = `<text x="${(x + fs * 0.5).toFixed(1)}" y="${(y + fs * 1.4).toFixed(1)}" font-size="${fs.toFixed(1)}" font-family="Cairo, 'Noto Naskh Arabic', 'DejaVu Sans', sans-serif" fill="#111">${safe}</text>`;
  // Appended last: the plan paints a white sheet first, so anything before it would be covered.
  return svg.replace(/<\/svg>\s*$/, node + '</svg>');
}

async function raster(svg: string, targetWidthPx: number, type: 'image/jpeg' | 'image/png'): Promise<{ bytes: Uint8Array; width: number; height: number }> {
  const { w, h } = viewBoxOf(svg);
  const k = targetWidthPx / w;
  const canvas = document.createElement('canvas');
  // Round the pixel size DOWN. Rounding up makes the image's aspect a hair taller than the page it prints on, the fit
  // then binds on the height and the drawing shrinks: 1:50 came back as 1:50.06 on paper. Rounded down, the image is a
  // fraction of a pixel wider than the page, the fit binds on the width, and the printed scale is exact.
  canvas.width = Math.max(1, Math.floor(w * k));
  canvas.height = Math.max(1, Math.floor(h * k));
  const img = new Image();
  await new Promise<void>((res, rej) => {
    img.onload = () => res();
    img.onerror = () => rej(new Error('svg could not be rendered'));
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  });
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('no 2d context');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const url = canvas.toDataURL(type, 0.92);
  return { bytes: b64(url.slice(url.indexOf(',') + 1)), width: canvas.width, height: canvas.height };
}

/**
 * The ink pass for the engineering page.
 *
 * The 3D capture is white faces and one-pixel black edges. At 3200 px across an A4 sheet one pixel is 0.09 mm, so the
 * whole drawing is a set of hairlines: printed, or read at fit-page zoom, page 4 is a blank sheet with a faint smudge
 * on it — which is how it came back («صفحة ٤ A4 فاضية»). Thickening the drawing's own lines to a printable weight is
 * the fix; the same pass measures how much ink the frame carries, so a capture that really did come back white is
 * never printed as an empty page.
 *
 * It only touches the line work: a surface that is not a line keeps the colour it was drawn in, so the window's
 * blue-grey pane and the soft shading on the floor stay as they are.
 */
export function thickenInk(px: Uint8ClampedArray, w: number, h: number, radius = 1, dark = 128): number {
  const mask = new Uint8Array(w * h);
  let ink = 0;
  for (let i = 0, p = 0; i < w * h; i++, p += 4) {
    // Luma, not the average of three channels: the pane is blue-grey and a channel average calls it ink.
    const l = 0.299 * px[p]! + 0.587 * px[p + 1]! + 0.114 * px[p + 2]!;
    if (l < dark) { mask[i] = 1; ink += 1; }
  }
  if (!ink) return 0;
  // Separable dilation, so the cost is two passes over the frame and not (2r+1)^2 of them.
  const wide = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      if (!mask[row + x]) continue;
      const a = Math.max(0, x - radius), b = Math.min(w - 1, x + radius);
      for (let k = a; k <= b; k++) wide[row + k] = 1;
    }
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!wide[y * w + x]) continue;
      const a = Math.max(0, y - radius), b = Math.min(h - 1, y + radius);
      for (let k = a; k <= b; k++) mask[k * w + x] = 1;
    }
  }
  for (let i = 0, p = 0; i < w * h; i++, p += 4) {
    if (!mask[i]) continue;
    px[p] = 0; px[p + 1] = 0; px[p + 2] = 0; px[p + 3] = 255;
  }
  return ink / (w * h);
}

/** The engineering frame, thickened so it prints, or null when the capture carries no drawing at all. */
async function inkPage(dataUrl: string): Promise<{ bytes: Uint8Array; width: number; height: number } | null> {
  const img = new Image();
  await new Promise<void>((res, rej) => {
    img.onload = () => res();
    img.onerror = () => rej(new Error('the engineering frame could not be read'));
    img.src = dataUrl;
  });
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx || !canvas.width || !canvas.height) return null;
  ctx.drawImage(img, 0, 0);
  const frame = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const ink = thickenInk(frame.data, canvas.width, canvas.height);
  // A white frame is not a page: an empty A4 on a client's sheet reads as a fault, and no page at all is honest.
  if (ink < 0.0005) return null;
  ctx.putImageData(frame, 0, 0);
  const url = canvas.toDataURL('image/jpeg', 0.95);
  return { bytes: b64(url.slice(url.indexOf(',') + 1)), width: canvas.width, height: canvas.height };
}

/** Plan PNG: the same drawing, one image. */
export async function planPng(p: Project): Promise<{ bytes: Uint8Array; width: number; height: number }> {
  return raster(planSvg(p, { fontScale: 2, legend: true }), 2400, 'image/png');
}

/** Sheet PDF: page 1 the plan with its dimensions, then one page per wall with that wall's elevation. */
/**
 * The surfaces he sold, named on the sheet: a plan that says «بورسلين ستاتواريو 60.5×121» on the floor is a drawing a
 * client can be quoted from. Only the surfaces that carry a catalogue entry are named.
 */
function surfacesLine(p: Project): string {
  const f = finishesOf(p);
  const names: string[] = [];
  const floor = entryById(f.floor.catalogueId);
  if (floor) names.push(`أرضية: ${floor.nameAr}${floor.sizeMm ? ` ${sizeLabel(floor.sizeMm)}` : ''}`);
  const wall = entryById(f.backsplash.catalogueId);
  if (wall) names.push(`سيراميك: ${wall.nameAr}${wall.sizeMm ? ` ${sizeLabel(wall.sizeMm)}` : ''}`);
  const top = entryById(f.worktop.catalogueId);
  if (top) names.push(`رخامة: ${top.nameAr}`);
  // The three channels he sets by hand, named on the sheet: a workshop that receives «الضلفة بنّي والعلبة أبيض»
  // cannot build the kitchen from a drawing that does not say it.
  const hex = (c: string) => c.toUpperCase();
  const changed = f.door.colour !== DEFAULT_FINISHES.door.colour
    || f.carcass.colour !== DEFAULT_FINISHES.carcass.colour
    || f.sides.colour !== DEFAULT_FINISHES.sides.colour;
  if (changed) names.push(`ضلفة ${hex(f.door.colour)} · علبة ${hex(f.carcass.colour)} · أجناب ${hex(f.sides.colour)}`);
  return names.join('  ·  ');
}

export async function sheetPdf(p: Project, technicalShot?: { dataUrl: string; width: number; height: number } | null): Promise<Uint8Array> {
  const pages: PdfImagePage[] = [];
  // The index is written from THIS list, not from a second hand-written one: the two drifted apart, and the sheet
  // told a reader that the positions table was page 8 when the thirty detail pages in front of it had already taken
  // it to page 40. A label goes on with every page, so the number on the index is the page's own number.
  const labels: string[] = [];
  const addPage = (page: PdfImagePage, label: string): void => {
    pages.push(page);
    labels.push(label);
  };
  const surfaces = surfacesLine(p);
  // The plan is a drawing, not a picture: it declares a standard scale, prints it, and the PDF page is sized to it,
  // so a 100% print measures what the dimensions say. The scale is picked from the drawing's own size, the same
  // ladder and the same A3 box every elevation uses.
  const planBox = viewBoxOf(planSvg(p, { fontScale: 2, legend: true }));
  const planScale = pickScale(planBox.w, planBox.h);
  const planPage = withHeading(planSvg(p, { fontScale: 2, legend: true, scale: planScale }), surfaces ? `${p.name} — ${surfaces}` : p.name);
  const plan = await raster(planPage, 2400, 'image/jpeg');
  addPage({ jpeg: plan.bytes, width: plan.width, height: plan.height, ...pageOf(planPage) }, 'المسقط العام');
  // The free units get a sheet of their own: a trolley belongs to no wall, so no wall elevation shows it, and a
  // workshop with pieces on the cut list and no drawing is a workshop guessing.
  const freePage = freeUnitsSvg(p);
  if (freePage) {
    const free = await raster(freePage, 2400, 'image/jpeg');
    addPage({ jpeg: free.bytes, width: free.width, height: free.height, ...pageOf(freePage) }, 'الوحدات الحرة');
  }
  // The engineering view, when the app has one in hand: the sheet is a set of drawings, and the technical 3D is the
  // one drawing the other pages cannot be. It is optional because the renderer only exists while the 3D tab is open.
  if (technicalShot) {
    // Thickened, and skipped when the capture came back white: the page is a drawing of the kitchen or it is not a
    // page. The index is written from this list, so a dropped page takes its own number with it.
    const ink = await inkPage(technicalShot.dataUrl);
    if (ink) addPage({ jpeg: ink.bytes, width: ink.width, height: ink.height }, 'المنظور');
  }
  for (const f of wallFrames(p.room)) {
    const svg = withHeading(elevationSvg(p, f.index, { fontScale: 2 }), `حيطة ${f.index}`);
    const el = await raster(svg, 2400, 'image/jpeg');
    addPage({ jpeg: el.bytes, width: el.width, height: el.height, ...pageOf(svg) }, `واجهة حيطة ${f.index}`);
  }
  // One page per cabinet: the wall elevation says where the cabinet stands, this says how the cabinet itself is made.
  // A separator has no page of its own — it is a 20 mm board, and the separators have one page together below.
  for (const u of p.units) {
    const svg = unitDetailSvg(p, u.id);
    if (!svg) continue;
    const det = await raster(svg, 2400, 'image/jpeg');
    addPage({ jpeg: det.bytes, width: det.width, height: det.height, ...pageOf(svg) }, 'تفصيل وحدة');
  }
  // The door schedule: which leaf each bar belongs to, with its size, face, hinge side and handle.
  const doors = doorScheduleSvg(p);
  if (doors) {
    const d = await raster(doors, 2400, 'image/jpeg');
    addPage({ jpeg: d.bytes, width: d.width, height: d.height, ...pageOf(doors) }, `جدول الضلف (${doorRows(p).length} ضلفة)`);
  }
  // Where every unit stands: the wall, the offset from each end, the width and the height off the floor, one page.
  // A reader who has to find one cabinet otherwise walks three pages to do it.
  const positions = unitPositionsSvg(p);
  if (positions) {
    const pos = await raster(positions, 2400, 'image/jpeg');
    addPage({ jpeg: pos.bytes, width: pos.width, height: pos.height, ...pageOf(positions) }, `موقع كل وحدة (${unitPositionRows(p).length} صف)`);
  }
  // The separators, together on one page: seven 20 mm boards do not need seven sheets.
  const seps = separatorsSvg(p);
  if (seps) {
    const sp = await raster(seps, 2400, 'image/jpeg');
    addPage({ jpeg: sp.bytes, width: sp.width, height: sp.height, ...pageOf(seps) }, `الفواصل (${separatorRows(p).length} فاصل)`);
  }
  // The points schedule: water, gas and electric, one page for the trades that need it.
  const points = pointsScheduleSvg(p);
  if (points) {
    const pt = await raster(points, 2400, 'image/jpeg');
    addPage({ jpeg: pt.bytes, width: pt.width, height: pt.height, ...pageOf(points) }, `جدول النقاط (${pointRows(p).length} نقطة)`);
  }
  // The cut list gets a page of its own: it stood under each elevation for one build and cost the drawing a scale
  // step (1:50 → 1:75 on his own kitchen), and a workshop measures on the drawing and reads the bars at the bench.
  // One page per section of the list: a workshop cuts the uprights, then the rails, and carries only that page.
  if (cutListRows(p).length) {
    for (const svg of cutListPages(p)) {
      const cut = await raster(svg, 2400, 'image/jpeg');
      addPage({ jpeg: cut.bytes, width: cut.width, height: cut.height }, 'قايمة القص');
    }
  }
  // The index, at the front: it is page 1, so every other page is its own position in this list plus one.
  const indexPage = indexSvg(p, indexEntries(labels));
  const index = await raster(indexPage, 2400, 'image/jpeg');
  // The index declares its scale like every other page: without `pageOf` the PDF gave it a default A4 sheet and cut
  // its second line off the right-hand edge.
  pages.unshift({ jpeg: index.bytes, width: index.width, height: index.height, ...pageOf(indexPage) });
  return buildPdf(pages, p.name);
}

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const ar = (n: number): string => String(n).replace(/\d/g, (d) => AR_DIGITS[Number(d)]!);

/**
 * The contents list, built from the pages that exist.
 *
 * Consecutive pages with the same label are printed as a range, so thirty unit details are one line «٧–٣٦» and five
 * cut-list pages are one line, and the numbers are the pages' own numbers because they come from the same list.
 */
export function indexEntries(labels: string[]): string[] {
  const out: string[] = [];
  let i = 0;
  while (i < labels.length) {
    let j = i;
    while (j + 1 < labels.length && labels[j + 1] === labels[i]) j += 1;
    // +1 for the page numbering, +1 for the index page itself, which is put in front of them all.
    const from = i + 2;
    const to = j + 2;
    if (j > i) out.push(`${ar(from)}–${ar(to)} · ${labels[i]} (${ar(j - i + 1)})`);
    else out.push(`${ar(from)} · ${labels[i]}`);
    i = j + 1;
  }
  return out;
}

/** The contents page: the sheet's own index, written from the pages that were actually made. */
function indexSvg(p: Project, entries: string[]): string {
  const W = 2400;
  const rowH = 170;
  const H = 520 + entries.length * rowH + 220;
  const rows = entries.map((e, i) => `<text x="${W - 220}" y="${420 + i * rowH}" text-anchor="start" direction="rtl" font-size="86" fill="#24303a">${e.replace(/&/g, '&amp;')}</text>`).join('');
  // The index declares its own scale too: without it the page fell back to a default size and the whole contents
  // list printed cut off at the right-hand edge — an index nobody can read is worse than no index.
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${(W / 20).toFixed(1)}mm" height="${(H / 20).toFixed(1)}mm" data-scale="20" data-kind="sheet-index">`
    + `<rect width="${W}" height="${H}" fill="#ffffff"/>`
    + `<text x="${W - 220}" y="240" text-anchor="start" direction="rtl" font-size="120" font-weight="700" fill="#24303a">الفهرس</text>`
    + `<text x="${W - 220}" y="320" text-anchor="start" direction="rtl" font-size="64" fill="#3b4652">${bidi(p.name)}</text>`
    + rows
    + `</svg>`;
}
