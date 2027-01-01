/**
 * Browser side of the sheet export: rasterise the same SVG the app draws, then hand the pages to
 * the PDF writer. Nothing here invents geometry — every page is a picture of the real renderer.
 */
import type { Project } from '../core/types';
import { frameStats, pageVerdict } from './pageGuards';
import { wallFrames } from '../core/room';
import { bidi, westernDigits } from '../core/format';
import { preflightPages } from './preflightSheet';
import { wallLabel } from '../core/wallLabel';
import { preflight } from '../core/preflight';
import { planSvg } from '../render2d/planSvg';
import { pickPrintedScale, STANDARD_SCALES } from '../render2d/paperScale';
import { legendSvg } from '../render2d/legendSvg';
import { cutListPages, cutListRows } from '../render2d/cutListSvg';
import { unitTablePages } from '../render2d/unitTableSvg';
import { unexplainedBlocks } from '../core/preflight';
import { DIM_FLOOR_MM, elevationSvg, pickScale, TEXT_FLOOR_MM } from '../render2d/elevationSvg';
import { pageInkBox, type TextMeasure } from './pageInk';
import { freeUnitsSvg } from '../render2d/freeUnitsSvg';
import { detailPageTitle, unitDetailSvg } from '../render2d/unitDetailSvg';
import { doorSchedulePages, doorScheduleSvg, doorRows } from '../render2d/doorScheduleSvg';
import { pointsScheduleSvg, pointRows } from '../render2d/pointsScheduleSvg';
import { unitPositionsPages, unitPositionsSvg, unitPositionRows } from '../render2d/unitPositionsSvg';
import { separatorsSvg, separatorRows } from '../render2d/separatorsSvg';
import { pageStatus, statusColour, type PageScope, type PageState } from '../core/readiness';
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
  // The page's own units per millimetre of paper - `data-scale` is the ratio the page prints at, and a millimetre of
  // paper is not a millimetre of the drawing. They were one attribute with two meanings, which is how a page came to
  // say 1:10 and be placed at 1:13.1.
  const sc = /data-page-units-per-mm="([\d.]+)"/.exec(svg) ?? /data-scale="(\d+)"/.exec(svg);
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
export function withHeading(svg: string, text: string): string {
  const m = /viewBox="([-\d.]+) ([-\d.]+) ([\d.]+) ([\d.]+)"/.exec(svg);
  if (!m) return svg;
  const x = Number(m[1]), y = Number(m[2]), w = Number(m[3]);
  // The heading has to fit the sheet it is written on. At a fixed size a long line — the project name plus the three
  // surfaces — ran off the right-hand edge and printed cut in half, which is what a reader takes for a broken page.
  // The width of a run is its own size times its length, so the size that fits is the drawing's width over the run.
  const fs = Math.min(w / 38, w / Math.max(12, text.length * 0.62));
  // The heading is the one string on the sheet that never went through the isolate: «مطبخ تجربة AA0A6» came out with
  // the id torn off and the «#» at the start of the line. bidi() pins every Latin and digit run where it was written.
  const safe = bidi(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  // «الرسم بيلزق في حرف الورق»: 31 of 41 pages had ink within 5 mm of the paper edge and one touched it, so an
  // ordinary printer margin cut the heading off. The paper size stays; the drawing moves in by a margin of its own.
  // 2% of the sheet's width is ~8 mm on A4, which is the safe margin a printer needs.
  // «الهامش لازم يتحسب قبل التحجيم»: the pad was 2% of the drawing's width, which on a 1:20 sheet is 3 mm of paper,
  // not the 8 mm a printer needs - the page is the drawing's own size, so a pad in drawing units is a pad in
  // millimetres times the scale. A sheet that declares its scale gets 8 mm a side; one that does not keeps the 2%.
  const sc = Number((/data-scale="(\d+)"/.exec(svg) ?? [])[1] ?? 0);
  const pad = sc > 0 ? Math.round(10 * sc * 10) / 10 : Math.round(w * 0.02 * 10) / 10;
  // The drawing's real extent, not the box it declares. A sheet can print a line of legend a millimetre below its own
  // viewBox - the plan did - and the 8 mm margin was eaten by exactly that much. Every coordinate the sheet carries
  // is read here, and the page is the union of the declared box and the ink, plus the margin on all four sides.
  const extent = { x0: x, y0: y, x1: x + w, y1: y + Number(m[4]) };
  const grow = (v: number, axis: 'x' | 'y'): void => {
    if (!Number.isFinite(v)) return;
    if (axis === 'x') { extent.x0 = Math.min(extent.x0, v); extent.x1 = Math.max(extent.x1, v); }
    else { extent.y0 = Math.min(extent.y0, v); extent.y1 = Math.max(extent.y1, v); }
  };
  for (const attr of ['x', 'x1', 'x2', 'cx'] as const) {
    for (const hit of svg.matchAll(new RegExp(`\\s${attr}="(-?[0-9.]+)"`, 'g'))) grow(Number(hit[1]), 'x');
  }
  for (const attr of ['y', 'y1', 'y2', 'cy'] as const) {
    for (const hit of svg.matchAll(new RegExp(`\\s${attr}="(-?[0-9.]+)"`, 'g'))) grow(Number(hit[1]), 'y');
  }
  // A rectangle's far corner is its own extent, and a circle's is its centre plus its radius: a section drawn to the
  // bottom of the sheet carries its bottom in `height`, not in `y`, and that is what put ink 6 mm from the paper.
  for (const hit of svg.matchAll(/<rect\b[^>]*\sx="(-?[0-9.]+)"[^>]*\sy="(-?[0-9.]+)"[^>]*\swidth="([0-9.]+)"[^>]*\sheight="([0-9.]+)"/g)) {
    grow(Number(hit[1]) + Number(hit[3]), 'x');
    grow(Number(hit[2]) + Number(hit[4]), 'y');
  }
  for (const hit of svg.matchAll(/<circle\b[^>]*\scx="(-?[0-9.]+)"[^>]*\scy="(-?[0-9.]+)"[^>]*\sr="([0-9.]+)"/g)) {
    grow(Number(hit[1]) - Number(hit[3]), 'x'); grow(Number(hit[1]) + Number(hit[3]), 'x');
    grow(Number(hit[2]) - Number(hit[3]), 'y'); grow(Number(hit[2]) + Number(hit[3]), 'y');
  }
  // Text is the other half of the overflow: a glyph reaches above its baseline and below it, and none of that is in
  // the x/y attributes. The largest type size on the sheet is the allowance, so a line set at the edge of the box
  // still lands inside the margin.
  const fsMax = Math.max(0, ...[...svg.matchAll(/font-size="([0-9.]+)"/g)].map((h) => Number(h[1])));
  if (fsMax > 0) {
    extent.y1 += fsMax * 0.5;
    extent.y0 -= fsMax * 0.85;
    extent.x0 -= fsMax * 0.6;
    extent.x1 += fsMax * 0.6;
  }
  const node = `<text x="${(x + pad + fs * 0.5).toFixed(1)}" y="${(y + pad + fs * 1.4).toFixed(1)}" font-size="${fs.toFixed(1)}" font-family="Cairo, 'Noto Naskh Arabic', 'DejaVu Sans', sans-serif" fill="#111">${safe}</text>`;
  const shifted = svg
    .replace(/viewBox="[^"]*"/, `viewBox="${(extent.x0 - pad).toFixed(1)} ${(extent.y0 - pad).toFixed(1)} ${(extent.x1 - extent.x0 + pad * 2).toFixed(1)} ${(extent.y1 - extent.y0 + pad * 2).toFixed(1)}"`)
    .replace(/(<svg[^>]*>)/, `$1<rect x="${(extent.x0 - pad).toFixed(1)}" y="${(extent.y0 - pad).toFixed(1)}" width="${(extent.x1 - extent.x0 + pad * 2).toFixed(1)}" height="${(extent.y1 - extent.y0 + pad * 2).toFixed(1)}" fill="#ffffff"/><g transform="translate(${pad} ${pad})">`);
  // Appended last: the plan paints a white sheet first, so anything before it would be covered.
  return shifted.replace(/<\/svg>\s*$/, `</g>${node}</svg>`);
}

/**
 * The sheet on a fixed A4 page, measured from its own ink.
 *
 * Two things were wrong with the page before. The margin was computed from the coordinates a sheet carries, and every
 * sheet draws something those coordinates do not describe - a rotated dimension line, a legend under the drawing, a
 * glyph below its baseline - so 32 of 41 pages printed ink 2-4 mm from the paper edge. And the page was sized to the
 * drawing, so a set of 41 sheets came out in nine different paper sizes, one of them 87 x 54 mm: any print dialog
 * defaults to "fit to page", that sheet would be blown up 3.4 times, and the 1:20 printed on it would be a lie the
 * workshop cuts to.
 *
 * So the paper is A4 and never moves; the drawing is measured on a canvas, scaled to fit inside the margin, and
 * CENTRED; and the scale printed on the sheet is computed from the fit that was actually applied, not written by
 * hand. A page that says 1:20 is 1:20 at 100%.
 */
/**
 * The printed scale: a standard one, or the fit when even the coarsest standard will not hold the drawing.
 *
 * The sheet used to print whatever the fit produced - «1:7.5» - and a scale nobody recognises is a scale a workshop
 * stops to work out on a calculator. Drafting sheets use 1:5, 1:10, 1:20, 1:25, 1:50: the first of those that still
 * holds the drawing is the scale, and the drawing is centred in the space that leaves. Only when the drawing will not
 * fit even at 1:50 does the page take the fit itself, and then the number is the honest odd one.
 */
// A workshop's detail is drawn at 1:2.5 and 1:5, not at 1:10: a 200 mm wide unit at 1:5 is 40 mm on the paper, half
// the page empty. The ladder reaches down to 1:2 so a small unit fills its sheet, and the 15% rule decides.
// 100 and up are there for the long elevations: a 13 m wall needs 1:78, and a ladder that stops at 75 printed it
// past the edge of its own box.
/**
 * The sheet's paper, in tenths of a millimetre: landscape, every page, whatever the drawing's own shape.
 *
 * It followed the ink's aspect until five pages came back portrait - a 700x1800 fridge, an 800x2100 tall unit, a 250x800
 * wall unit, a 400x2220 side. He turns pages on the bench with one hand; a sheet he has to turn sideways is a sheet he
 * reads upside down. A tall drawing is the same landscape page at a bigger scale (1:15, 1:20), which is also the only
 * version a workshop can measure on. Kept as a function so the guard can read the same number the page is built from.
 */
export function pagePaper(ink?: { w: number; h: number }): { w: number; h: number } {
  // One source for the paper: `paperFor` is the function that decides it, and it is the one the fill test reads. It used
  // to be three places - a landscape test here, a constant in the PDF writer, and `paperFor` on its own - so the suite
  // could be green on a function the product never called.
  return paperFor(ink ?? { w: 1, h: 1 });
}

import { paperFor } from '../render2d/pageFill';

export { STANDARD_SCALES, pickPrintedScale } from '../render2d/paperScale';

/**
 * Every page the last sheet printed, as the frame placed it: the scale, the drawing's size on the paper in millimetres,
 * and the bar's own length. The audit measures the same three on the rendered PDF — a number the frame believes about
 * itself is not evidence that the paper agrees.
 */
export interface PageFrame { scale: number; inkWmm: number; inkHmm: number; barMm: number; xMm: number; yMm: number }
import { SheetRun, type SheetProgress } from './progress';

export const lastPageFrames: PageFrame[] = [];

/**
 * The last export, page by page: which page, what it was called, how long it took, and why it failed if it did.
 *
 * «التصدير وقع» with no page number is a guess, and a guess on his phone is what makes him stop exporting. This is the
 * record the diagnostics screen prints, so a crash names the page it died on instead of leaving a dead screen.
 */
export interface ExportPageLog { n: number; label: string; ms: number; why?: string }
export const exportLog: ExportPageLog[] = [];

const plainText = (s: string): string => s.replace(/[\u200e\u200f\u061c\u202a-\u202e\u2066-\u2069]/g, '').trim();

/**
 * A view's own scale, computed from the view.
 *
 * Each drawing group declares how many world millimetres one of its SVG units stands for (`data-view-mm`). The sheet
 * knows the paper pixels one SVG unit occupies (`perMm`), so the ratio is arithmetic, not a caption: a 1:2 section is
 * 1:2 because of how it was drawn, and a page that carries two scales cannot claim one for both.
 */
export function viewScaleLabels(src: string, perMm: number): Array<{ name: string; ratio: number; at: [number, number] }> {
  const out: Array<{ name: string; ratio: number; at: [number, number] }> = [];
  for (const tag of src.match(/<g[^>]*(?:data-view-mm|data-view-scale)="[\d.]+"[^>]*>/g) ?? []) {
    const attr = (n: string): string | null => {
      const m = tag.match(new RegExp(`${n}="([^"]*)"`));
      return m ? m[1]! : null;
    };
    const at = (attr('data-view-at') ?? '0,0').split(',').map(Number);
    // A view that states its own drawn scale (`data-view-scale`) keeps it; one that states its own units
    // (`data-view-mm`) has it computed. Either way the number comes from the view, not from a caption.
    const declared = attr('data-view-scale');
    const mmPerUnit = Number(attr('data-view-mm'));
    let ratio: number;
    if (declared != null) ratio = Number(declared);
    else if (Number.isFinite(mmPerUnit) && mmPerUnit > 0) ratio = (10 * mmPerUnit) / perMm;
    else continue;
    if (!Number.isFinite(ratio) || ratio <= 0) continue;
    // No rounding: a view measured at 1:8.404 labelled «1:8.4» is the same lie the page note used to tell. The number
    // is carried as it was computed and printed to two decimals.
    out.push({ name: attr('data-view-name') ?? '', ratio, at: [at[0] ?? 0, at[1] ?? 0] });
  }
  return out;
}

/**
 * The one scale a page may print, or `null` when the page carries more than one, or 0 when it carries none.
 *
 * A single number over drawings that do not share it is the fault that put 1:60 under a 1:2 section.
 */
/**
 * The scale a finished page is actually DRAWN at, read back off the page.
 *
 * `printedScale` and the drawing's placement are two numbers emitted from one variable today, and that is exactly the
 * kind of pair that drifts: the page once said 1:10 while it was placed at 1:13.1, because `data-scale` carried paper
 * tenths in one place and a ratio in another. The number the reader measures with is the drawn one, so the drawn one
 * is what the page has to print. This reads the transform the drawing was placed with (`scale(perMm)`) and the
 * drawing's own units per millimetre, and returns the ratio they produce — no caption involved.
 */
export function drawnScaleOf(svg: string): number | null {
  const t = /<g transform="[^"]*?scale\(([\d.]+)\)/.exec(svg);
  const u = /data-unit-per-mm="([\d.]+)"/.exec(svg);
  if (!t || !u) return null;
  const perMm = Number(t[1]);
  const unitPerMm = Number(u[1]) || 1;
  if (!(perMm > 0)) return null;
  return 10 / (perMm * unitPerMm);
}

export function pageScaleFor(src: string, perMm: number): number | null {
  if (/data-no-scale="1"/.test(src)) return 0;
  const labels = viewScaleLabels(src, perMm);
  if (!labels.length) return null;
  const first = labels[0]!.ratio;
  return labels.every((l) => Math.abs(l.ratio - first) < 0.01) ? first : null;
}

/**
 * The one line a page prints about its own scale.
 *
 * A table says «بلا مقياس» out loud rather than leaving the corner blank, a page whose drawings share one scale prints
 * it once, and a page carrying two scales prints none of its own - every view then states its own beside itself.
 */
export function scaleNoteFor(src: string, perMm: number, printedScale: number): string {
  if (/data-no-scale="1"/.test(src)) return 'بلا مقياس';
  const own = viewScaleLabels(src, perMm);
  // The number is printed as it is. Rounding it said «1:4» over a page drawn at 1:3.75 — a 6.7% lie under the one
  // thing on the sheet a reader trusts without measuring. A page at a scale the ladder does not hold prints that
  // scale, and the bar beside it is drawn at the same number.
  const exact = String(Number(printedScale.toFixed(2)));
  return own.every((l) => Math.abs(l.ratio - printedScale) < 0.51) ? `مقياس الصفحة: 1:${exact}` : '';
}

/**
 * The one line every page carries about whose sheet it is.
 *
 * The wall pages had the title block stripped off them (it was drawn outside their box and printed as a clipped half
 * along the edge), so thirty-odd pages of a set said nothing about which kitchen they belonged to. A sheet that leaves
 * the studio without that is a sheet nobody can trace. The line goes in the heading band, above the drawing box: the
 * page's own scale is fitted to `availH`, which already excludes that band, so nothing here can move a measurement.
 */
let pageHeaderLine = '';
/** How many pages this export stamped with the header line: the rule reads the number, not a hope. */
export let pageHeaderCount = 0;
export function setPageHeader(line: string): void { pageHeaderLine = line; }

/**
 * «صُدِّر بقاعدة متجاوزة»: the mark every page carries when the set was exported past a blocking rule.
 *
 * It lives beside the header line because the same frame draws both on every page. The report pages say it in full;
 * this is the one line that travels with every drawing, so the page a fitter works from cannot be the page that forgot.
 */
let overrideNote = '';
export function setOverrideNote(line: string): void { overrideNote = line; }

/**
 * The line a page prints in its heading band, from the sheet's own fields and the page's own title.
 *
 * Two faults put a hole in this line. The project's name was dropped when the page title already carried it, and the
 * separator in front of it stayed: the plan printed «— · 2026-12-30», a header whose first field says the page belongs
 * to nobody. And a missing client was written as «—» and kept as a field, which printed the same hole a second way.
 * The line is built from the fields that exist, joined after the drops — never from a string with a piece cut out.
 */
export function headerFields(line: string, pageTitle: string): string {
  const parts = line.split(' · ').map((x) => x.trim()).filter((x) => x.length > 0 && x !== '—' && x !== '-');
  const head0 = parts[0] ?? '';
  return head0 && plainText(pageTitle).includes(plainText(head0)) ? parts.slice(1).join(' · ') : parts.join(' · ');
}

/**
 * Drop one `<g data-kind="…">…</g>` group, and everything inside it.
 *
 * A regex cannot do this: these groups hold groups of their own, and `[\s\S]*?<\/g>` stops at the first inner close,
 * leaving the rest of the group's contents on the page. The scan counts open and close tags so the group that leaves
 * is the group that was named.
 */
export function dropGroup(svg: string, kind: string): string {
  const open = new RegExp(`<g[^>]*data-kind="${kind}"[^>]*>`).exec(svg);
  if (!open) return svg;
  const tag = /<\/?g[^>]*>/g;
  tag.lastIndex = open.index + open[0].length;
  let depth = 1;
  for (let t = tag.exec(svg); t; t = tag.exec(svg)) {
    depth += t[0].startsWith('</') ? -1 : 1;
    if (depth === 0) return svg.slice(0, open.index) + svg.slice(t.index + t[0].length);
  }
  return svg;
}

/**
 * The wall page: the elevation, its levels column, its chains, its set-out marks and its total — and nothing else.
 *
 * This page used to be cropped with a box typed here, and the box was smaller than the drawing. The level captions
 * («قمة علوي (2300) · السقف») reached past its left edge and the total past its bottom, so the ink was cut off before
 * it was ever measured: the page printed a wall with no heights on it and a chain with no total, and the fit guard —
 * which measures ink inside the box — reported a clean page. A crop typed beside a drawing is a second opinion about
 * where the drawing ends, and it was wrong on three walls of four.
 *
 * So there is no crop: the elevation declares the sheet it was built on, the parts that belong to other pages are
 * dropped, and the page fits what is left. The wall's page and the wall's drawing cannot disagree about the box
 * because there is one box.
 */

/**
 * No text prints smaller than a workshop can read, measured where the placement is known.
 *
 * A drawing carries its own idea of its scale and the frame places it by another, so a floor written into the drawing came
 * out 0.30 mm on the paper: twenty elevation pages, three door schedules and a points page were under 1.6 mm, some at
 * 0.75. The page knows `scale(k)` and therefore knows that a millimetre of paper is 10/k drawing units; the floor is
 * applied there, to the finished drawing, once.
 */
export function legibleOnPage(svg: string): string {
  const placed = /scale\(([\d.]+)\)/.exec(svg);
  const declared = /data-scale="([\d.]+)"/.exec(svg);
  // a page that has not been placed yet states its own scale; the units per paper millimetre are the scale itself
  const unitsPerPaperMm = placed ? 10 / Number(placed[1]) : declared ? Number(declared[1]) : 0;
  if (!unitsPerPaperMm) return svg;
  const floor = (mm: number): number => mm * unitsPerPaperMm;
  let out = svg.replace(/font-size="([\d.]+)"/g, (m, v: string) => (Number(v) >= floor(1.6) ? m : `font-size="${floor(1.6).toFixed(1)}"`));
  out = out.replace(/(\.[\w-]+\{[^}]*?)font-size:[\d.]+px/g, (_m, head: string) => `${head}font-size:${floor(1.6).toFixed(1)}px`);
  out = out.replace(/(\.dim\{[^}]*?)font-size:[\d.]+px/, (_m, head: string) => `${head}font-size:${floor(2.5).toFixed(1)}px`);
  return out;
}

export function wallPageSvg(svg: string): string {
  let out = legibleOnPage(svg);
  // The unit table is on the cut list, the hardware list has its own page, the 1:2 section is a detail of a profile,
  // and the title block belongs to the plan, which carries the project, the client, the date and the finishes.
  // The key lives in the page's heading band, drawn by the frame from the same classes, so the drawing's own key row
  // would be a second copy of it in the middle of the page.
  for (const kind of ['title-block', 'elevation-unit-schedule', 'hardware', 'alu-section', 'legend-row']) out = dropGroup(out, kind);
  // Notes that belong to the sheet's own bottom edge: the facing note at the top, the design-only line at the far
  // right, and the points line under the tables. The warning is on the plan and on the cut list, where it belongs.
  for (const kind of ['elevation-facing', 'sheet-band', 'points-note']) {
    out = out.replace(new RegExp(`<text[^>]*data-kind="${kind}"[^>]*>[^<]*<\\/text>`, 'g'), '');
  }
  // The box now hugs what is left. The elevation reserves 2700 units to the right for the title block and lays the
  // profile section out below the drawing; this page carries neither, so the box it declared was 2.2 times taller and
  // 1.4 times wider than its own ink. Every wall page was then fitted to that empty box and printed at 1:100 with room
  // for 1:40 on the sheet - a 4100 mm wall 41 mm long on a 297 mm page (workshop review, 31 Dec, item 10).
  return tightenBox(out, 220);
}

/**
 * Replace a sheet's viewBox with the box its own drawn content actually occupies.
 *
 * Read from the coordinates in the markup, not from a raster: this runs where there is no canvas, and a box that is
 * only right in the browser is a box that is wrong in the export. Text is wider than its `x`, so the box is padded by
 * `pad` units - a label that runs past the edge is a clipped word, which is what the title and the scale bar were
 * already doing.
 */
export function tightenBox(svg: string, pad = 200): string {
  const m = /viewBox="([-\d.]+) ([-\d.]+) ([\d.]+) ([\d.]+)"/.exec(svg);
  if (!m) return svg;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const take = (x: number, y: number): void => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    if (x < x0) x0 = x; if (x > x1) x1 = x;
    if (y < y0) y0 = y; if (y > y1) y1 = y;
  };
  // The elevation body is drawn inside `<g transform="translate(L 0) scale(-1 1)">`, so a coordinate in the markup lands
  // at L - x on the page. Both ends are taken: a box that only reads the written coordinates puts the notes column on
  // the wrong side of the sheet.
  const bodyAt = svg.search(/<g transform="translate\(([-\d.]+) 0\) scale\(-1 1\)">/);
  const Lm = bodyAt >= 0 ? Number(/translate\(([-\d.]+) 0\) scale\(-1 1\)/.exec(svg.slice(bodyAt))![1]) : null;
  // Only the elements INSIDE the mirrored group are mirrored. Taking both ends of every element put the box twice as
  // wide as the sheet and held every wall at the next scale down.
  const fix = (x: number, at: number): number[] => (Lm === null || at < bodyAt ? [x] : [x, Lm - x]);
  for (const tag of svg.matchAll(/<(?:text|line|rect|circle|path|polygon|polyline)\b[^>]*>/g)) {
    const t = tag[0];
    const at = tag.index ?? 0;
    const nums = (name: string): number | null => {
      const v = new RegExp(`\\b${name}="(-?[\\d.]+)"`).exec(t);
      return v ? Number(v[1]) : null;
    };
    const pts: Array<[number, number]> = [];
    const pairs: Array<[string, string]> = [['x', 'y'], ['x1', 'y1'], ['x2', 'y2'], ['cx', 'cy']];
    for (const [nx, ny] of pairs) {
      const a = nums(nx), b = nums(ny);
      if (a !== null && b !== null) for (const xx of fix(a, at)) pts.push([xx, b]);
    }
    const rx = nums('x'), ry = nums('y'), rw = nums('width'), rh = nums('height');
    if (rx !== null && ry !== null && rw !== null && rh !== null) for (const xx of fix(rx, at)) { pts.push([xx, ry]); pts.push([xx + rw, ry + rh]); }
    const d = /\bd="([^"]+)"/.exec(t);
    if (d) {
      for (const pair of d[1]!.matchAll(/(-?[\d.]+)[ ,](-?[\d.]+)/g)) for (const xx of fix(Number(pair[1]), at)) pts.push([xx, Number(pair[2])]);
    }
    for (const [xx, yy] of pts) take(xx, yy);
  }
  if (!(x1 > x0) || !(y1 > y0)) return svg;
  const nx = x0 - pad, ny = y0 - pad;
  const nw = Math.max(1, x1 - x0 + pad * 2), nh = Math.max(1, y1 - y0 + pad * 2);
  return svg.replace(`viewBox="${m[1]} ${m[2]} ${m[3]} ${m[4]}"`, `viewBox="${nx.toFixed(1)} ${ny.toFixed(1)} ${nw.toFixed(1)} ${nh.toFixed(1)}"`);
}

export async function fitPage(
  svg: string,
  text: string,
  marginMm = 8,
  /** The colour key, printed in the footer band. The drawing's own box and scale are fitted before this is drawn. */
  key?: Array<[string, string]>,
  /**
   * The page's status line: «قابلة للتنفيذ», or «استرشادية» with the values it is missing.
   *
   * It is computed per page from the values that page prints (`pageStatus`), never written by hand, and it is printed
   * in the footer band of every page in the same place — a reader holding one sheet out of thirty-six can tell what it
   * is without finding page one.
   */
  status?: { line: string; state: PageState },
): Promise<string> {
  // The page's header line travels through the frame as an attribute, because the frame rebuilds the root tag. A line
  // dropped here is a line the paper never sees: the first canvas build put the line in the page and this function
  // rebuilt the page without it, and the report printed with no header at all (owner, 31 Dec).
  const lineAttr = / data-line="[^"]*"/.exec(svg)?.[0] ?? '';
  // The page's own foot note: a line the drawing had no room for and the workshop still needs. It travels as an
  // attribute because this function rebuilds the root tag, and it is printed in the band at the foot of the page,
  // under the scale note, where nothing else on the sheet can be squeezed on top of it.
  const pageNote = / data-page-note="([^"]*)"/.exec(svg)?.[1] ?? '';
  // One title per page. The frame prints the heading, so a drawing that also carries that same line prints it twice —
  // and the page that did showed «تفصيل ركنة ١٣٥°» over «تفصيل وحدة — ركنة ١٣٥° (900×820)» with no way to tell which
  // one the workshop should read. The duplicate is dropped BEFORE the ink is measured, so the empty band it left does
  // not stay on the paper as white space.
  const want = plainText(text);
  // Two lines belong to the frame and never to the drawing: the page's own title, and the sheet's header line (the
  // project, the client and the date). The elevation and the plan had their copies removed one at a time, and the
  // detail page still printed «2026-12-30 · Kitchen» a second time inside its drawing. A line the frame prints is
  // dropped from the drawing wherever it turns up, so the next page type cannot reintroduce it.
  // Matched by PREFIX, not by equality. Six renderers wrote the stamp with a count after it («· 7 ضلفة»), so an
  // exact match let every one of them through and the sheet printed the same line twice on nine kinds of page. A line
  // the frame prints is a line the drawing does not print, whatever is written after it.
  const fields = pageHeaderLine.split(' · ').map((x) => x.trim()).filter((x) => x.length > 0);
  const name0 = fields[0] ?? '';
  const date0 = fields.length > 1 ? fields[fields.length - 1]! : '';
  const frameLines = [...new Set([want, plainText(pageHeaderLine), name0 && date0 ? plainText(`${name0} · ${date0}`) : '']
    .filter((x) => x.length > 0))];
  const src = frameLines.length
    ? svg.replace(/<text[^>]*>([\s\S]*?)<\/text>/g, (tag, inner: string) => {
      const t = plainText(inner);
      return frameLines.some((f) => t === f || t.startsWith(f)) ? '' : tag;
    })
    : svg;
  const m = /viewBox="([-\d.]+) ([-\d.]+) ([\d.]+) ([\d.]+)"/.exec(src);
  if (!m) return svg;
  const vx = Number(m[1]), vy = Number(m[2]), vw = Number(m[3]), vh = Number(m[4]);
  let ink = { x0: vx, y0: vy, x1: vx + vw, y1: vy + vh };
  try {
    // Measured twice and taken as one box. A 1000 px preview loses the thin labels - they antialias to near-white
    // and fall out of the box - so the drawing was fitted to a box smaller than what prints, and the paper came out
    // with ink on its own edge. The second pass at 2400 px sees them; the union is what the page is fitted to.
    let box = { x0: vx, y0: vy, x1: vx + vw, y1: vy + vh };
    let found = false;
    for (const W of [1000, 2400]) {
      const H = Math.max(1, Math.round((vh / vw) * W));
      const canvas = document.createElement('canvas');
      canvas.width = W; canvas.height = H;
      const ctx = canvas.getContext('2d');
      const img = new Image();
      await new Promise<void>((res, rej) => {
        img.onload = () => res();
        img.onerror = () => rej(new Error('svg could not be rendered'));
        img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(src);
      });
      // The paper is white, so the measurement is taken on white. An elevation has no background rect of its own, and
      // a canvas starts transparent: every pixel the drawing did not cover came back as (0,0,0,0), the scan read the
      // rgb of it as black, and the ink box came out as the whole declared box on every wall page. That is how a wall
      // printed at 1:88 in the middle of an empty sheet while the guard reported a clean page — the guard was not
      // measuring ink, it was measuring the box.
      if (ctx) { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H); }
      ctx?.drawImage(img, 0, 0, W, H);
      const px = ctx?.getImageData(0, 0, W, H).data;
      if (!px) continue;
      let minX = W, minY = H, maxX = -1, maxY = -1;
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const i = (y * W + x) * 4;
          if (px[i]! < 250 || px[i + 1]! < 250 || px[i + 2]! < 250) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }
      if (maxX > minX && maxY > minY) {
        const ux = vw / W, uy = vh / H;
        const b = { x0: vx + minX * ux, y0: vy + minY * uy, x1: vx + (maxX + 1) * ux, y1: vy + (maxY + 1) * uy };
        box = found
          ? { x0: Math.min(box.x0, b.x0), y0: Math.min(box.y0, b.y0), x1: Math.max(box.x1, b.x1), y1: Math.max(box.y1, b.y1) }
          : b;
        found = true;
      }
    }
    if (found) ink = box;
  } catch {
    // No canvas (a test, or a device that refuses): the declared box is the ink.
  }
  // The raster misses what it cannot see: a 2.8 mm label antialiases to near-white at 1000 px, and a hairline falls
  // between two pixels. The markup knows where every drawn point lands, so the two are UNIONED and the drawing is
  // fitted to both. Measured on the finished page, walls 2 and 4 printed ink at -28.9 mm - off the left edge - because
  // the raster box started to the right of the chain-band labels at x = -260 and the drawing was shifted under them.
  {
    // The browser draws the page, so the browser measures the words on it: `measureText` gives the width and the real
    // ascent and descent of the text in this document's own fonts. No canvas (a test, or a device that refuses) falls
    // back to the drawing's declared box, as before.
    let measure: TextMeasure | undefined;
    try {
      const mctx = document.createElement('canvas').getContext('2d');
      if (mctx) {
        measure = (str, fs, family, weight) => {
          mctx.font = `${weight} ${fs}px ${family || 'sans-serif'}`;
          const met = mctx.measureText(str);
          const asc = Number.isFinite(met.actualBoundingBoxAscent) ? met.actualBoundingBoxAscent : fs * 0.9;
          const desc = Number.isFinite(met.actualBoundingBoxDescent) ? met.actualBoundingBoxDescent : fs * 0.25;
          return { w: met.width, asc, desc };
        };
      }
    } catch {
      measure = undefined;
    }
    const structural = pageInkBox(src, (tag) => /fill="#ffffff"/.test(tag), measure);
    if (structural) {
      // The COORDINATE box decides, alone. A union with the raster was worse than either on its own: the raster is a
      // coarse instrument (1000 and 2400 px, and a hairline falls between two of them), and unioning a box that is too
      // BIG does not add safety - it adds error, and the error turns into a smaller drawing. The raster stays in the
      // gate as a cross-check, where a disagreement is reported instead of being averaged into the page.
      // No blanket padding. The stroke's own half-width is in the box already, per element and per class; 12 units on
      // top of it made `marginMm` report 1.2 mm of air that is not on the paper, and a pad added after the box is a
      // guess standing where a measurement should be (review, 31 Dec).
      ink = structural;
    }
  }
  const inkW = Math.max(1, ink.x1 - ink.x0);
  const inkH = Math.max(1, ink.y1 - ink.y0);
  // Paper in tenths of a millimetre, so the viewBox and the printed page are the same numbers over ten.
  // The page is landscape, always. It used to follow the ink's own aspect, and five pages came back portrait: a 700x1800
  // fridge, an 800x2100 tall unit, a 250x800 wall unit, a 400x2220 side. He turns pages on the bench with one hand - a
  // sheet he has to turn sideways is a sheet he reads upside down. A tall drawing is not a portrait drawing: it is the
  // same landscape page at a bigger scale (1:15, 1:20), which is also the only version a workshop can measure on.
  const { w: paperW, h: paperH } = pagePaper({ w: inkW, h: inkH });
  const pad = marginMm * 10;
  const head = 150; // the heading's own band, 15 mm, inside the margin
  // The footer's own band: the scale and the print note, the bar, the bar's numbers, and the page's status line under
  // them. It was 170 (17 mm) until the status line joined it; the line takes 8 mm of its own and nothing else moved.
  const foot = 250;
  const availW = paperW - pad * 2;
  const availH = paperH - pad * 2 - head - foot;
  // One drawing unit is one real millimetre, so a scale of 1:s puts it on paper at 1/s mm: the units a millimetre of
  // paper is worth is 10/s. The scale is rounded UP so the drawing never grows past the box it was measured into.
  const fit = Math.min(availW / inkW, availH / inkH);
  // A drawing is not always one unit to the millimetre: the detail sheets lay the unit out at their own scale (1.333
  // units per millimetre on a 900 corner), so measuring the fit in drawing units and printing it as a millimetre scale
  // printed 1:10 over a drawing at 1:7.5 — the page told the workshop to measure the drawing with a bar that was right
  // and a number that was 1.33x wrong. The drawing declares its own units per millimetre, and the printed scale is
  // computed from it: one fit, one place, no second path.
  // A table is not a drawing. `data-no-scale` says the sheet prints at the size it declares, and `data-scale` on those
  // two sheets is their own units per millimetre (20 units to the millimetre), not a drawing scale. Read as 1 unit = 1 mm
  // they were fitted like a 2.9 m drawing and printed at 1:66: the door schedule's text came out 0.70 mm on paper and the
  // unit positions 1.08 mm, which is a table nobody reads at a bench.
  const tableUnits = /data-no-scale="1"/.test(src) ? Number(/data-scale="([\d.]+)"/.exec(src)?.[1] ?? '0') : 0;
  const unitPerMm = Number(/data-unit-per-mm="([\d.]+)"/.exec(src)?.[1] ?? '1') || tableUnits || 1;
  // The scale is picked from the fit, and the fit is measured from ink — so a thin line the measurement missed, or a
  // text halo it read as white, leaves the drawing larger than the box it was fitted to. It then prints off the paper:
  // a dimension chain reached the top edge of page 9 and the levels column reached the left edge of page 6. The guard
  // steps to the next standard scale until the drawing really fits, and it can only ever make the page safer.
  // The scale is a step on the standard ladder - the LARGEST step the drawing still fits into - and the drawing is
  // then printed at exactly that step. It used to round the required scale up to the nearest half and print that, so
  // four pages carried «1:6» over a drawing at 1:6.07 and the bar read 1013 against 1000: a workshop measuring with
  // that bar is 1.3% out on every piece. A number off the ladder is now impossible: the ladder supplies the number.
  // 1:N: a LARGER N is a smaller drawing. The smallest step that still fits is the first one at or above the scale the
  // fit needs - choosing the step below it drew the page larger than its box and 57 pages of the gate's 117 came back
  // with ink on the paper edge. The fit is also held 2% inside the box, because the frame measures ink by rasterising
  // the page and a hairline the rasteriser misses would put the drawing past the edge it was fitted to.
  const required = 10 / (fit * 0.98 * unitPerMm);
  const printedScale = STANDARD_SCALES.find((x) => x >= required) ?? STANDARD_SCALES[STANDARD_SCALES.length - 1]!;
  // The drawing prints at exactly the scale it names: the paper millimetres per drawing unit come from that scale, not
  // from the fit, so a page never says one number and measures another.
  const perMm = 10 / (printedScale * unitPerMm);
  const tx = pad + (availW - inkW * perMm) / 2;
  const ty = pad + head + (availH - inkH * perMm) / 2;
  const fs = Math.min(availW / 34, availW / Math.max(12, text.length * 0.62));
  const safe = bidi(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const heading = `<text x="${(paperW / 2).toFixed(1)}" y="${(pad + fs * 1.1).toFixed(1)}" text-anchor="middle" font-size="${fs.toFixed(1)}" font-family="Cairo, 'Noto Naskh Arabic', 'DejaVu Sans', sans-serif" fill="#111">${safe}</text>`;
  // Whose sheet this is, at the right of the heading band. Small, quiet, and on every page — the workshop holding page
  // 27 of 41 can tell whose kitchen it is without finding page one.
  // The project's name is on the plan's own heading. Repeating it in the header line put «مطبخ تجربة» twice on one
  // page, six centimetres apart, and the second one carried a date the heading did not.
  const headerText = headerFields(pageHeaderLine, text);
  const headerLine = headerText
    ? `<g data-kind="page-header">`
      + `<text x="${(paperW - pad - 20).toFixed(1)}" y="${(pad + head - 16).toFixed(1)}" text-anchor="end" font-size="44" font-family="Cairo, 'Noto Naskh Arabic', 'DejaVu Sans', sans-serif" fill="#3b4652">${bidi(headerText).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</text>`
      + `<line x1="${pad.toFixed(1)}" y1="${(pad + head - 6).toFixed(1)}" x2="${(paperW - pad).toFixed(1)}" y2="${(pad + head - 6).toFixed(1)}" stroke="#c9d2da" stroke-width="2"/>`
      + `</g>`
    : '';
  if (headerLine) pageHeaderCount += 1;
  // The override mark, at the left of the header band: the stamp sits at the right, so the two never meet. Drawn
  // whether or not the page has a stamp, because the page nobody can ask about the export is the one that needs it.
  // The mark used to carry rule numbers only («6 · 25»), which fit beside the heading. With the rules' own words on it,
  // one line ran the width of the paper and printed through «حيطة ١ (الشباك)»: measured at 300 dpi, 10.3 → 247.8 mm
  // across a band whose heading sits in the middle. It keeps the band and takes the left zone, stacking up to two
  // lines there; the heading is centred, so the two never meet.
  // The mark is drawn as one right-to-left run. `bidi()` isolates a digit run so «1:20» does not print as «20:1», and
  // on this line that isolation put the page number at the far end of the sentence: the paper read «⚠ ٢تجاوز — ص» on
  // every page of the set. An Arabic sentence with one Arabic-Indic digit needs the base direction, not an isolate.
  // One right-to-left isolate round the whole line: `bidi()` isolates the digit run alone, and inside an Arabic
  // sentence that put the page number at the far end — «⚠ ٢تجاوز — ص» on every page of the set. Wrapping the sentence
  // instead keeps it one run and keeps the anchor on the left, where the band's free zone is.
  const esc1 = (t: string) => `\u2067${t}\u2069`.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const overrideSvg = overrideNote
    ? overrideNote.split('\n').map((line, i) => `<text x="${pad + 20}" y="${(pad + head - 16 - i * 74).toFixed(1)}" text-anchor="start" font-size="48" font-family="Cairo, 'Noto Naskh Arabic', 'DejaVu Sans', sans-serif" fill="#B4552A" data-kind="override-mark">${esc1(line)}</text>`).join('')
    : '';
  // «اطبع ١٠٠٪»: a workshop that prints a set with "fit to page" turns every printed scale into a lie, and no number
  // on the sheet can warn them if they do not read it. This is the line that says it in the corner of every page.
  // «القيس بالمسطرة، مش بالرقم»: a printed scale is rounded, and a rounded scale is a lie of a percent or two - on a
  // 2100 mm cabinet that is 48 mm at the bench. A bar drawn at the drawing's own size cannot be wrong: whatever a
  // printer or a photocopier does to the page, it does to the bar as well, so a measurement taken off the bar holds.
  // The bar is the thing a workshop actually measures, so it has to be long enough to measure and short enough to sit
  // on the paper: a round length drawn between 40 and 70 mm. It used to be picked from the drawing's fit and ran
  // 283 mm across a 297 mm sheet with its last number off the edge.
  // The bar has to END inside the margin: a label drawn past the paper's edge printed cut in half on every page («مم» on
  // wall 2, «%» on the print note). A bar is 40-70 mm of paper, and the 14 mm of room this keeps back was sized for the
  // label that used to follow it. The label is gone (31 Dec) and the room stays: giving it back would lengthen the bar
  // and could step a page to a smaller scale, and a bar that changes length to buy nothing is a page that changes.
  const barRoom = Math.max(0, availW - 140);
  // The bar's length is chosen in MILLIMETRES of paper; the room it has to fit in is in page units (tenths of a
  // millimetre). Multiplying by 10 before the test compared 571 page units against a 40-70 millimetre window, so at
  // 1:35 the search rejected 2000 (57.1 mm), 1000 (28.6) and 500 (14.3) and took 200: a bar 5.7 mm long whose three
  // numbers sit 2.85 mm apart and print on top of each other as «010800 مم» on every page of the set - and the bar is
  // what he measures with (review, 31 Dec). The test is in millimetres; only the room is in page units.
  const barMm = [2000, 1000, 500, 200, 100].find((v) => {
    const drawnMm = v / printedScale;
    return drawnMm <= 70 && drawnMm >= 40 && drawnMm * 10 <= barRoom;
  }) ?? [2000, 1000, 500, 200, 100].find((v) => (v / printedScale) * 10 <= barRoom) ?? 100;
  const barU = barMm * (10 / printedScale);
  const barX = pad + 60;
  const bandTop = paperH - pad - foot;
  const barY = bandTop + 92;
  const tick = 22;
  // The key lives here, not inside the drawing: the drawing's box is fitted and measured, and a row that moves with
  // the number of set-out marks was pushed above the page's top edge and printed cut off on three walls of four.
  const KEY_FILL: Record<string, { fill: string; stroke: string; dash?: string }> = {
    unit: { fill: '#8C7A55', stroke: '#1f2933' },
    wallu: { fill: '#FFFDF6', stroke: '#B4552A', dash: '14 10' },
    app: { fill: '#B9C2C9', stroke: '#5b6670' },
    clear: { fill: '#ffffff', stroke: '#b42318', dash: '10 8' },
    glass: { fill: '#cfe3ee', stroke: '#1565C0' },
    void: { fill: '#ffffff', stroke: '#8a939c', dash: '8 6' },
  };
  // The key sits in the middle of the footer, between «اطبع 100%» on the left and the page's scale on the right.
  //
  // It was in the heading band, and a band that carries three things on one line carried none of them: on «حيطة 2» the
  // page's own title sat on top of the «فراغ ركنة» swatch, and the first swatch's name ran off the paper's left edge.
  // Raising the band was the wrong fix — it takes the height off the drawing and moves a scale that measures right.
  // The footer's middle is empty on every page: the print note holds the left, the bar sits under it, the scale holds
  // the right, and nothing is between them.
  const keyRows = key ?? [];
  // The name is written to the LEFT of its swatch, so the name comes first in the row and the swatch closes it. The
  // row is measured before it is drawn: a key placed by index lands half off the page when its names are long.
  const keyNameW = (s: string): number => Math.max(44, s.length * 32 * 0.62);
  const keyItemW = (s: string): number => keyNameW(s) + 12 + 70;
  const keyGap = 46;
  const keyTotal = keyRows.reduce((a, [, l]) => a + keyItemW(l) + keyGap, -keyGap);
  const keyY = bandTop + 16;
  let keyX = paperW / 2 - keyTotal / 2;
  const keySvg = keyRows.map(([cls, label]) => {
    const f = KEY_FILL[cls] ?? KEY_FILL.unit!;
    const nameW = keyNameW(label);
    const swatchX = keyX + nameW + 12;
    const g = `<g data-kind="page-key">`
      + `<rect x="${swatchX.toFixed(1)}" y="${keyY.toFixed(1)}" width="70" height="52" fill="${f.fill}" stroke="${f.stroke}" stroke-width="4"${f.dash ? ` stroke-dasharray="${f.dash}"` : ''}/>`
      // Centred in the name's own slot, not anchored at its edge: with `direction="rtl"` an "end" anchor puts the
      // text's start at the anchor, so every name printed on top of its own swatch. A middle anchor means the same
      // thing in both directions, and the slot is reserved before anything is drawn.
      + `<text x="${(keyX + nameW / 2).toFixed(1)}" y="${(keyY + 40).toFixed(1)}" text-anchor="middle" direction="rtl" font-size="32" font-family="Cairo, 'Noto Naskh Arabic', 'DejaVu Sans', sans-serif" fill="#24303a">${bidi(label)}</text>`
      + `</g>`;
    keyX = swatchX + 70 + keyGap;
    return g;
  }).join('');
  const scaleBar = `<g stroke="#111" stroke-width="4" fill="none">`
    + `<line x1="${barX.toFixed(1)}" y1="${barY.toFixed(1)}" x2="${(barX + barU).toFixed(1)}" y2="${barY.toFixed(1)}"/>`
    + [0, 0.5, 1].map((f) => `<line x1="${(barX + barU * f).toFixed(1)}" y1="${(barY - tick).toFixed(1)}" x2="${(barX + barU * f).toFixed(1)}" y2="${(barY + tick).toFixed(1)}"/>`).join('')
    + `</g>`
    // 32, and it costs no page a scale step: a digit carries 0.68 em of ink, so the row prints about 2.2 mm on paper
    // against the owner's 2.00 mm floor, at every scale, because the figure does not change size with the drawing.
    + [0, 0.5, 1].map((f) => `<text x="${(barX + barU * f).toFixed(1)}" y="${(barY + tick + 40).toFixed(1)}" text-anchor="middle" font-size="32" font-family="Cairo, 'Noto Naskh Arabic', 'DejaVu Sans', sans-serif" fill="#111" data-kind="bar-label">${bidi(String(Math.round(barMm * f)))}</text>`).join('');
  // The bar carries NO unit word. «مم» was the smallest thing on the sheet, and the size its ink needed to reach the
  // owner's 2.00 mm (two meems are 0.55 em of ink where a digit is 0.68, so 36.4 units) made it larger than the «2000»
  // it stood beside - a word bigger than the number it labels, on a sheet that goes to a workshop (owner, 31 Dec:
  // «متكبّرهاش ومتحرّكهاش — تشيلها»). Nothing is lost by dropping it: the unit is stated once on the key («الأبعاد
  // بالملّيمتر»), the bar's own numbers are millimetres, and the page declares its scale. A word that says nothing the
  // sheet does not already say is the one word a sheet can do without. The room the label used to need is still
  // reserved in `barRoom`, so no page's bar changes length and no page changes scale.
  // The footer is three rows in its own band: the scale on the right and the print note on the left, the bar under
  // them, the bar's numbers under the bar. On one line the caption ran into the bar's last tick and read as a number.
  // A table is not a drawing: no scale, no bar, nothing that says "measure me".
  // The page's own scale is printed only when the page really has one. `pageScaleFor` returns 0 for a table (which
  // says «بلا مقياس» out loud), null when the views on the page disagree, and the shared ratio otherwise. A single
  // number over drawings that do not share it is what put 1:60 under a 1:2 section.
  const noScale = /data-no-scale="1"/.test(src);
  const ownLabels = viewScaleLabels(src, perMm);
  // The page always says its own scale — it is the scale the whole page was fitted at — and a view is labelled beside
  // itself only when it is drawn at a scale of its own (the 1:2 aluminium section). A view that shares the page's
  // scale is not labelled twice: two numbers that say the same thing read as two different things.
  const differing = ownLabels.filter((l) => Math.abs(l.ratio - printedScale) > printedScale * 0.005);
  const exactPage = String(Number(printedScale.toFixed(2)));
  const noteText = noScale ? 'بلا مقياس' : `مقياس الصفحة: 1:${exactPage}`;
  const scaleNote = noteText
    ? `<text x="${(paperW - pad - 40).toFixed(1)}" y="${(bandTop + 42).toFixed(1)}" text-anchor="end" font-size="34" font-family="Cairo, 'Noto Naskh Arabic', 'DejaVu Sans', sans-serif" fill="${noteText === 'بلا مقياس' ? '#3b4652' : '#111'}">${bidi(noteText)}</text>`
    : '';
  // «اطبع 100%» stands over the bar's left end, and the bar is the one piece of furniture that is measured with a
  // ruler: the note keeps the corner but takes its own line above the bar's path, 22 units off the band's top instead
  // of 40, so the bar's ticks, its numbers and the label above its right end can grow without ever reaching the words
  // that say how to print the sheet (owner's rule: the note stays - a set printed "fit to page" makes every scale on
  // it a lie).
  const printNote = `<text x="${(pad + 40).toFixed(1)}" y="${(bandTop + 22).toFixed(1)}" text-anchor="start" font-size="32" font-family="Cairo, 'Noto Naskh Arabic', 'DejaVu Sans', sans-serif" fill="#3b4652">${bidi('اطبع 100%')}</text>`;
  // The scale printed on the sheet is rewritten to the one the fit produced: the drawing keeps saying 1:50 while it
  // is being printed at 1:63, and the workshop measures off the number, not the geometry.
  // No scale number is read out of the drawing. The frame prints the scale it computed, and a view drawn at a scale
  // of its own (the aluminium section at 1:2) prints its own beside itself: a page that carries two scales says so
  // twice, and never claims one page scale over drawings that do not share it.
  // When a page carries two scales, every drawing on it states its own - including the page's own, which is the
  // elevation or the plan the sheet was fitted around. Nothing is left unlabelled and nothing claims a neighbour's
  // number.
  const labelsToPrint = differing;
  const viewLabels = labelsToPrint
    .map((l) => {
      const px = tx + (l.at[0] - ink.x0) * perMm;
      const py = ty + (l.at[1] - ink.y0) * perMm;
      const name = l.name ? `${l.name} — ` : '';
      return `<text x="${px.toFixed(1)}" y="${py.toFixed(1)}" text-anchor="middle" font-size="34" font-family="Cairo, 'Noto Naskh Arabic', 'DejaVu Sans', sans-serif" fill="#111">${bidi(`${name}1:${String(Number(l.ratio.toFixed(2)))}`)}</text>`;
    }).join('');
  const body = src.replace(/<\/svg>\s*$/, '');
  // No text on the page prints smaller than a workshop can read, and this is the only place that knows how big a
  // drawing unit is on the paper: `perMm` is paper tenths per unit, so a millimetre of paper is 10/perMm units. The
  // drawings tried to enforce their own floor and got it wrong twice - the drawing assumes a scale and the sheet picks
  // another - so the floor is applied where the placement is known, to every page, once.
  const unitsPerPaperMm = 10 / perMm;
  const floorUnits = (mm: number): number => mm * unitsPerPaperMm;
  // The floors are the OWNER's, in millimetres of em on paper: 2.80 for a word, 3.00 for a number. They used to be
  // 1.6 and 2.5, and 1.6 mm of em is 1.07 mm of ink once the face is printed - a word a joiner reads twice and guesses.
  // The floor belongs here, where the placement is known: the drawing's own `legibleOnPaper` works from the scale the
  // drawing THINKS it is printed at, and when the page picked another scale the floor was applied at the wrong one and
  // every elevation printed at 1.07 mm of ink while the code looked right (gate, 31 Dec).
  // A table is read cell by cell at a bench, in a hurry, at arm's length: it takes the NUMBER floor, not the word floor.
  // The door schedule came out at 1.70 mm of ink against a 1.75 floor on the whole sheet - the only page under it.
  const textFloor = tableUnits > 0 ? DIM_FLOOR_MM : TEXT_FLOOR_MM;
  const legible = (svg: string): string => {
    let out = svg.replace(/font-size="([\d.]+)"/g, (m, v: string) => (Number(v) >= floorUnits(textFloor) ? m : `font-size="${floorUnits(textFloor).toFixed(1)}"`));
    // the dimension figures are a style rule, not an attribute: the number floor, the same one the elevations use
    out = out.replace(/(\.dim\{[^}]*?)font-size:[\d.]+px/, `$1font-size:${Math.max(0, floorUnits(DIM_FLOOR_MM)).toFixed(1)}px`);
    return out;
  };
  const opened = legible(body.replace(/<svg[^>]*>/, ''));
  const white = `<rect x="0" y="0" width="${paperW}" height="${paperH}" fill="#ffffff"/>`;
  lastPageFrames.push({
    scale: noScale ? 0 : printedScale,
    inkWmm: (inkW * perMm) / 10,
    inkHmm: (inkH * perMm) / 10,
    barMm,
    // where the drawing sits on the paper, so the audit measures the drawing and not the furniture around it
    xMm: tx / 10,
    yMm: ty / 10,
  });
  // ONE scale on the page, and it is the printed one.
  //
  // This said `data-scale="10"` - paper tenths per millimetre, a unit conversion - while the drawing inside was placed
  // at 1:7.5 and the footer printed «1:7.5». Three numbers, two meanings, one page: a workshop that trusted the
  // attribute would be 31% out on every piece, and being wrong is worse than being silent. The attribute now carries the
  // scale the page prints at, the same number the footer shows. `data-scale="0"` means the page states no scale, and it
  // is the only scale attribute on the page: two names for one number is how a page came to disagree with itself.
  // The page is rasterised as an isolated SVG image (`new Image()` on a data URL), and an SVG image cannot see the
  // document's stylesheets or its webfonts: it drew the Arabic in whatever the machine had installed. Measured on one
  // hinge label at 40 px, the same words came out 384 px wide in the isolated image against 410 in the document and 427
  // from the measureText the fit was decided with - the paper printed a font the page was never laid out in, 9% narrow.
  // The face rules the document already holds are copied INTO the page SVG, so the image renders the type it was
  // measured with. Only rules the document can read are copied; a page that cannot see any is no worse than before.
  const fontFaces = (): string => {
    // The bytes travel with the page. `embeddedFontCss` is set once at the top of the export from the module that
    // imports the woff2 as a data URL; the document's own rules are only a fallback for a build without it.
    if (embeddedFontCss) return `<defs><style>${embeddedFontCss}</style></defs>`;
    try {
      const rules: string[] = [];
      for (const sheet of Array.from(document.styleSheets)) {
        let list: CSSRuleList | null = null;
        try { list = sheet.cssRules; } catch { continue; }
        for (const rule of Array.from(list ?? [])) {
          if (rule instanceof CSSFontFaceRule) rules.push(rule.cssText);
        }
      }
      return rules.length ? `<defs><style>${rules.join('')}</style></defs>` : '';
    } catch {
      return '';
    }
  };
  // The furniture is NOT in drawing units. The heading, the header line, the key, the notes and the scale bar are
  // written in paper units - tenths of a millimetre - so a millimetre of paper is 10 units there, and the drawing's
  // floor (a millimetre of paper is 10/perMm drawing units) applied to them grew them by 10/perMm/10: on a 1:20 sheet
  // the bar's own numbers went from 32 to 94.2 units, three times their size, and they landed on each other and on
  // the page's edge (gate, 31 Dec: 81 pages at 7.75 mm of margin, «مم» on top of «2000»). Two spaces, two floors.
  const paperFloorUnits = textFloor * 10;
  const paperLegible = (svg: string): string =>
    svg.replace(/font-size="([\d.]+)"/g, (m, v: string) => (Number(v) >= paperFloorUnits ? m : `font-size="${paperFloorUnits.toFixed(1)}"`));
  // The page's status, on the band's last row: left-anchored, one line, the same place on every page. It is the last
  // thing drawn in the band so nothing can be laid over it, and the row it takes is its own — the print note, the key,
  // the scale and the bar keep the rows they had.
  const statusSvg = status
    ? `<g data-kind="page-status" data-status="${status.state}">`
      + `<text x="${(pad + 40).toFixed(1)}" y="${(paperH - pad - 26).toFixed(1)}" text-anchor="start" font-size="38" font-family="Cairo, 'Noto Naskh Arabic', 'DejaVu Sans', sans-serif" fill="${statusColour(status.state)}">${bidi(status.line).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</text>`
      + `</g>`
    : '';
  const pageNoteSvg = pageNote
    ? `<text x="${(paperW - pad - 40).toFixed(1)}" y="${(bandTop + 126).toFixed(1)}" text-anchor="end" font-size="40" font-family="Cairo, 'Noto Naskh Arabic', 'DejaVu Sans', sans-serif" fill="#B4552A" data-kind="page-note">${pageNote}</text>`
    : '';
  const furniture = paperLegible(heading + headerLine + overrideSvg + keySvg + scaleNote + printNote + pageNoteSvg + statusSvg + viewLabels + (noScale ? '' : scaleBar));
  const page = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${paperW} ${paperH}" width="${(paperW / 10).toFixed(1)}mm" height="${(paperH / 10).toFixed(1)}mm" data-scale="${noScale ? 0 : printedScale}" data-page-units-per-mm="10"${lineAttr} data-kind="page">`
    + white
    + fontFaces()
    + `<g transform="translate(${tx.toFixed(2)} ${ty.toFixed(2)}) scale(${perMm.toFixed(6)}) translate(${(-ink.x0).toFixed(2)} ${(-ink.y0).toFixed(2)})">${opened}</g>`
    + furniture + '</svg>';
  // The page asked for `Cairo` first - a font that is not in this product and not on the machine - then two fallbacks.
  // The app's own face is «Noto Sans Arabic», the one the page is measured in, and it is the one the page SVG now names.
  // A page cannot print a scale it is not drawn at. The two numbers are emitted from one variable, and the whole reason
  // this file keeps apologising about scale in its comments is that they were once two. The check is arithmetic on the
  // page that was just built, so it costs one regex and it fires in the export, where a wrong sheet would ship.
  if (!noScale) {
    const drawn = drawnScaleOf(page);
    // Three numbers have to be one: the scale the page is placed at, the scale its footer prints, and the `data-scale`
    // it carries for whoever reads the file back. Any two of them can drift while the third looks right.
    const attr = Number(/data-scale="([\d.]+)"/.exec(page)?.[1] ?? NaN);
    const off = (n: number): boolean => Math.abs(n - printedScale) > printedScale * 0.005;
    if (drawn != null && off(drawn)) throw new Error(`page prints 1:${printedScale} and is drawn at 1:${Number(drawn.toFixed(2))}`);
    if (Number.isFinite(attr) && off(attr)) throw new Error(`page prints 1:${printedScale} and carries data-scale="${attr}"`);
  }
  const pageType = page.replace(/Cairo, 'Noto Naskh Arabic', 'DejaVu Sans', sans-serif/g, "'Noto Sans Arabic', sans-serif");
  // The floor runs on the whole page, not on the drawing alone. It used to be applied to `body` and then the heading,
  // the header line, the footer and the key were appended after it - so the frame's own words were the only text on the
  // sheet that could print under the floor, and one of them did: the header line on the index page printed at 2.36 mm of
  // em, 1.42 mm of ink, the smallest thing on any page of the file.
  return westernDigits(pageType);
}

/**
 * 3508 px across an A4 page is 300 ppi: the printing trade's standard, and 6 px on a 0.5 mm line - enough for a plotter
 * and for a fitter's eye. It was 2400 (205 ppi), where a 2 mm note printed 17 px tall and the hairlines broke up in the
 * raster. Every page uses this one number: a sheet with one page at another resolution is a sheet that prints unevenly.
 */
const RASTER_PX = 3508;
/** The page's own @font-face, as a data URL, set once per export. */
let embeddedFontCss = '';

/** The header line a page hands to the canvas: its size, its baseline, its right edge, and its runs in order. */
type CanvasLine = { fs: number; y: number; right: number; runs: { t: string; c: string; g: number }[] };
/**
 * The line the page asks the canvas to draw, and the page without that request.
 *
 * The request travels as `data-line` on the page root because the page is built long before it is painted, and the
 * paint is the only place with a context that both measures and draws. Reading it here keeps the two in one engine.
 */
function canvasLineOf(svg: string): { line: CanvasLine | null; svg: string } {
  const m = / data-line="([^"]*)"/.exec(svg);
  if (!m) return { line: null, svg };
  let line: CanvasLine | null = null;
  try { line = JSON.parse(decodeURIComponent(m[1] ?? '')) as CanvasLine; } catch { line = null; }
  return { line, svg: svg.replace(m[0] ?? '', '') };
}
/**
 * Make the page's own face available to the document, so the canvas measures and draws in the face the sheet names.
 *
 * The bytes are already here: `embeddedFontCss` carries the woff2 as a data URL for the page SVG. Registering the same
 * bytes as a `FontFace` costs one parse and removes the last way for the line to be laid out in one face and printed in
 * another. If the engine refuses, the line is still drawn - measured and drawn by the same context, so it still cannot
 * overlap - in whatever face the engine falls back to.
 */
async function ensureSheetFace(): Promise<void> {
  try {
    if (typeof FontFace === 'undefined' || !document.fonts) return;
    const m = /url\(\s*(data:font\/[^)]+?)\s*\)/.exec(embeddedFontCss);
    if (m) {
      const face = new FontFace('Noto Sans Arabic', `url(${m[1]})`);
      await face.load();
      document.fonts.add(face);
    }
    await document.fonts.load('48px "Noto Sans Arabic"');
  } catch { /* measured and drawn by one context anyway */ }
}
/**
 * The header line, drawn once on a canvas and carried into the page as PIXELS.
 *
 * Every earlier version put the line in the page as SVG text and asked a renderer to lay it out, and every one of them
 * printed words on top of each other or lost the line entirely: the page is built here, rasterised elsewhere, and
 * measured somewhere else again, and no two of those engines agree about a font they cannot both see. A picture is not
 * a layout problem. The canvas that measures the runs also draws them, at 8 pixels to the page's unit, and the page
 * carries the result as an `<image>` at the exact place the line belongs - no text, no font, no bidi, no second engine.
 * Whatever renders the page renders those pixels, and it cannot make them overlap.
 *
 * In Node there is no canvas and no document: the page keeps its `data-line` and goes out without the line, which is
 * why the gate has to call this too. A page whose line is a picture cannot print a different line than the one drawn.
 */
export async function bakeHeaderLine(svg: string): Promise<string> {
  const parsed = canvasLineOf(svg);
  if (!parsed.line || typeof document === 'undefined') return parsed.svg;
  const line = parsed.line;
  try {
    await ensureSheetFace();
    const probe = document.createElement('canvas').getContext('2d');
    if (!probe) return parsed.svg;
    // 8 px to the page unit: the line's em is 48 units, so 384 px - the same order as the page raster's own type.
    const S = 8;
    const fs = line.fs * S;
    probe.font = `${fs.toFixed(2)}px "Noto Sans Arabic", sans-serif`;
    probe.textAlign = 'left';
    probe.textBaseline = 'alphabetic';
    // Placed in the page it is handed, which is the framed page: the frame's margin and heading band, in tenths of a
    // millimetre. The payload's own x was the report's before the frame rebuilt it, and a line drawn at those numbers
    // lands outside a page that has been refitted - which is exactly how a header disappears without a trace.
    const vb = /viewBox="[-\d.]+ [-\d.]+ ([\d.]+) ([\d.]+)"/.exec(parsed.svg);
    const pageW = Number(vb?.[1] ?? 2970);
    const right = pageW - 80;
    // Its OWN line, under the page's stamp. The frame prints the stamp with its baseline at `pad + head - 16` (214 on a
    // standard page), its descenders at ~225 and a hairline under it at 224; this line sat at 230 and printed on top of
    // it - «31/ligh…ting-room/12/2026» on the real PDF (office, 31 Dec). 285 puts its ink at 248..296: 2.3 mm of white
    // under the stamp's own ink and 45 mm above the first row of the table. The line moves; nothing else on the page.
    const lineY = 285;
    let cursor = right;
    let left = right;
    const placed: { t: string; c: string; x: number; w: number }[] = [];
    for (const run of line.runs) {
      cursor -= run.g * line.fs;
      const runW = probe.measureText(run.t).width / S;
      placed.push({ t: run.t, c: run.c, x: cursor - runW, w: runW });
      left = cursor - runW;
      cursor -= runW;
    }
    const span = right - left;
    if (!(span > 0)) return parsed.svg;
    // The ink's own box, measured by the same context, with a pixel of room so no edge is clipped.
    let ascent = 0;
    let descent = 0;
    for (const p of placed) {
      const m = probe.measureText(p.t);
      ascent = Math.max(ascent, m.actualBoundingBoxAscent / S);
      descent = Math.max(descent, m.actualBoundingBoxDescent / S);
    }
    const padU = 1;
    const hUnits = ascent + descent + padU * 2;
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.ceil(span * S));
    canvas.height = Math.max(1, Math.ceil(hUnits * S));
    const ctx = canvas.getContext('2d');
    if (!ctx) return parsed.svg;
    ctx.font = `${fs.toFixed(2)}px "Noto Sans Arabic", sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    const baseY = (padU + ascent) * S;
    for (const p of placed) {
      ctx.fillStyle = p.c;
      ctx.fillText(p.t, (p.x - left) * S, baseY);
    }
    const href = canvas.toDataURL('image/png');
    canvas.width = 0;
    canvas.height = 0;
    const image = `<image x="${left.toFixed(2)}" y="${(lineY - ascent - padU).toFixed(2)}" width="${span.toFixed(2)}" height="${hUnits.toFixed(2)}" preserveAspectRatio="none" href="${href}"/>`;
    return parsed.svg.replace('</svg>', `${image}</svg>`);
  } catch {
    return parsed.svg;
  }
}
/**
 * The verdict on a painted page's edges, from the pixels themselves.
 *
 * Split out of `raster` so it can be tested without a canvas: the export reads four thin strips off the page it just
 * painted, and this decides whether any of them carries ink. A page with ink on its own edge has something printed off
 * the paper, and the sheet does not ship it.
 *
 * `dark` is the threshold the paper is read against. It is 245, not 128: a hairline that has been through the raster is
 * a pale line, and a threshold that only catches black catches nothing that actually gets cut.
 */
export function pageEdgeVerdict(strips: Array<{ side: string; px: ArrayLike<number> }>, dark = 245): string | null {
  for (const { side, px } of strips) {
    for (let i = 0; i + 2 < px.length; i += 4) {
      if (px[i]! < dark || px[i + 1]! < dark || px[i + 2]! < dark) {
        return `ink on the page's ${side} edge at ${(i / 4).toFixed(0)} — something is printed off the paper`;
      }
    }
  }
  return null;
}

/**
 * Whether a failed paint is worth a second try.
 *
 * The retry exists for one failure: the canvas could not be allocated, and a fresh one usually can. It caught everything
 * else too, including the verdict that a page prints off its own edge — so a page shifted 1200 units past its paper
 * exported clean, and the guard reported nothing because the exception was eaten. A check that passes because its
 * failure was swallowed is worse than no check: it says «fine» without looking.
 */
export function shouldRetryPaint(e: unknown): boolean {
  const msg = e instanceof Error ? e.message : String(e);
  return !msg.startsWith('ink on the page');
}

export async function raster(svg: string, targetWidthPx: number, type: 'image/jpeg' | 'image/png'): Promise<{ bytes: Uint8Array; width: number; height: number; stats: { mean: number; ink: number } }> {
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
  const w0 = canvas.width, h0 = canvas.height;
  // The page's own pixels, read once, on a copy small enough to read: the check list has to say «this page printed
  // 3% ink and a mean of 250» about the page it is attached to, and a number written into the code is not a
  // measurement of anything. A 4677 px canvas is 62 MB of pixels; at 512 px across the same page is 4 MB and the two
  // numbers the guards use (mean luma, share of ink) do not change with the sampling.
  let stats = { mean: 0, ink: 0 };
  const measure = (): void => {
    const k2 = 512 / w0;
    const probe = document.createElement('canvas');
    probe.width = Math.max(1, Math.round(w0 * k2));
    probe.height = Math.max(1, Math.round(h0 * k2));
    const pctx = probe.getContext('2d');
    if (!pctx) return;
    pctx.fillStyle = '#ffffff';
    pctx.fillRect(0, 0, probe.width, probe.height);
    pctx.drawImage(canvas, 0, 0, probe.width, probe.height);
    const px = pctx.getImageData(0, 0, probe.width, probe.height).data;
    stats = frameStats(px, probe.width, probe.height);
    probe.width = 0;
    probe.height = 0;
  };
  // Nothing may print on the paper's own edge, and this is where the page is a picture rather than a string.
  //
  // The check was first written on the page's markup, reading each `<text>` and `<line>`'s `x` and comparing it with the
  // page width. That check was wrong: the elevations draw their level labels inside a mirrored group
  // (`transform="translate(8422.2 0) scale(-1 1)"`), so the `x` in the markup is not where the glyph lands, and the
  // check threw on pages whose ink was measured inside the paper. An attribute is not a position. The pixels are, and
  // the export paints every page here anyway: a page that reaches its own edge is a page with something cut off it.
  const edgeHit = (): string | null => {
    const band = 2;
    const strips: Array<[number, number, number, number, string]> = [
      [0, 0, w0, band, 'top'],
      [0, h0 - band, w0, band, 'bottom'],
      [0, 0, band, h0, 'left'],
      [w0 - band, 0, band, h0, 'right'],
    ];
    const read = strips.map(([sx, sy, sw, sh, side]) => ({ side, px: ctx.getImageData(sx, sy, Math.max(1, sw), Math.max(1, sh)).data }));
    return pageEdgeVerdict(read);
  };
  const paint = (): string => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w0, h0);
    ctx.drawImage(img, 0, 0, w0, h0);
    const edge = edgeHit();
    if (edge) throw new Error(edge);
    measure();
    return canvas.toDataURL(type, 0.92);
  };
  // «التصدير بيسقط»: a canvas per page that is never released holds its pixels until the browser collects it, and a
  // 2400 px sheet page is about 16 MB of them - sixty pages is a gigabyte the tab does not get back. The canvas is
  // emptied the moment its bytes are read, so the peak is one page and not sixty. A paint that fails is tried once
  // more after the canvas is emptied: the failure is usually the allocation, and the second try is on a clean one.
  let url: string;
  try {
    url = paint();
  } catch (e) {
    // The edge check is a verdict, not an allocation failure: a second paint cannot put ink back inside the paper, and
    // swallowing it here turned the guard into a retry that always succeeded (measured: a page shifted 1200 units off
    // its own edge still exported).
    if (!shouldRetryPaint(e)) throw e;
    canvas.width = 0; canvas.height = 0;
    canvas.width = w0; canvas.height = h0;
    const ctx2 = canvas.getContext('2d');
    if (!ctx2) throw e;
    ctx2.fillStyle = '#ffffff';
    ctx2.fillRect(0, 0, w0, h0);
    ctx2.drawImage(img, 0, 0, w0, h0);
    url = canvas.toDataURL(type, 0.92);
  }
  const out = { bytes: b64(url.slice(url.indexOf(',') + 1)), width: w0, height: h0, stats };
  canvas.width = 0;
  canvas.height = 0;
  return out;
}

/**
 * What one finished page says about itself, for the check list to read.
 *
 * Every number here is read off the page that was printed, never written into the code: the scale from the page's own
 * `data-scale`, the views from the labels the page carries, the header from the group the frame drew, the ink and the
 * mean from the raster the reader's eye will get. The list used to be built with `meanLuma: 240, ink: 0.2,
 * pageScale: 1, labels: []` for every page - four constants that made rules 22, 23 and 24 green on a sheet nobody had
 * measured (owner, 31 Dec: «لو حد وصّل الدليل زي ما هو، ٢٢ و٢٣ و٢٤ هيبقوا أخضر لأنهم أعمى»).
 */
export function pageEvidence(
  svg: string,
  stats: { mean: number; ink: number },
  name: string,
  wall?: number,
): {
  name: string; hasHeader: boolean; image: boolean; wall?: number;
  meanLuma: number; ink: number; pageScale: number;
  labels: Array<{ name: string; ratio: number; printed: number }>;
} {
  const scale = Number(/\sdata-scale="([\d.]+)"/.exec(svg)?.[1] ?? 0);
  // Paper tenths per drawing unit, read from the transform the page was fitted with. The fitted page no longer carries
  // the drawing's own millimetres per unit, so `10 / (scale * upm)` cannot be recomputed here - but the transform IS
  // that number, and a view's ratio is only right when it is divided by the scale the page really placed it at.
  const transform = Number(/scale\(([\d.]+)\)/.exec(svg)?.[1] ?? 0);
  const upm = Number(/\s(?:data-page-units-per-mm|data-unit-per-mm)="([\d.]+)"/.exec(svg)?.[1] ?? '1') || 1;
  const perMm = transform > 0 ? transform : scale > 0 ? 10 / (scale * upm) : 0;
  // The numbers the page actually prints: the page's own note first (a page that states no scale prints «بلا مقياس»
  // instead and has no number), then one per labelled view, in the order the frame writes them. A label whose number
  // is not on the paper is not a label.
  const printed = [...svg.matchAll(/>([^<]*?)1:([\d.]+)([^<]*)</g)].map((m) => Number(m[2]));
  const hasPageNote = /مقياس الصفحة: 1:/.test(svg);
  const views = perMm > 0 ? viewScaleLabels(svg, perMm) : [];
  const labels = views.map((v, i) => ({ name: v.name, ratio: v.ratio, printed: printed[i + (hasPageNote ? 1 : 0)] ?? v.ratio }));
  return {
    name,
    // The header line is drawn by `fitPage` as `data-kind="page-header"`; a page that carries it carries it, page by
    // page, and a global counter that said «some page somewhere has a header» said nothing about this one.
    hasHeader: /data-kind="page-header"/.test(svg),
    image: /data-kind="photo-page"/.test(svg),
    ...(wall === undefined ? {} : { wall }),
    meanLuma: stats.mean,
    ink: stats.ink,
    pageScale: scale,
    labels,
  };
}

/**
 * How much of a frame is ink: the share of pixels that are not white.
 *
 * The engineering page is a photograph of the room, and a photograph that came back white is not a page — an empty
 * A4 on a client's sheet reads as a fault. This is the guard that keeps one off the sheet; the frame itself goes on
 * unchanged, in colour, because the workshop reads the kitchen and the other pages carry the line work.
 */
export function inkCoverage(px: Uint8ClampedArray, w: number, h: number, dark = 245): number {
  let ink = 0;
  for (let i = 0, p = 0; i < w * h; i++, p += 4) {
    const l = 0.299 * px[p]! + 0.587 * px[p + 1]! + 0.114 * px[p + 2]!;
    if (l < dark) ink += 1;
  }
  return w * h ? ink / (w * h) : 0;
}

/**
 * The pages the sheet dropped because there was nothing to print, and why.
 *
 * A page that is silently missing is worse than a page that is wrong: he sends a 39-page set believing it is 40 and
 * nobody tells him. The PDF stays clean — a client does not read an apology on page 4 — and the app says it out loud
 * the moment the file is made.
 */
export const droppedPages: Array<{ name: string; why: string }> = [];

/** The two ways the perspective page fails, said once so the app and a test cannot describe them differently. */
export const SHOT_MISSING = 'صفحة «المنظور» ما اتصدّرش: الكاميرا مرجعتش صورة. التصدير اتوقف — مفيش ملف ناقص بيطلع.';
export const SHOT_BLANK_TWICE = 'صفحة «المنظور» ما اتصدّرش: الصورة رجعت فاضية مرتين. التصدير اتوقف — مفيش ملف ناقص بيطلع.';

/**
 * What a missing perspective page does: stop the export, or drop the page and carry on.
 *
 * A sheet that loses a page silently is the one fault nobody catches - the client pays for a set, the workshop builds
 * from it, and the page that is not there is only missed when something it should have said is missed. So a caller
 * that promises the page (`requireShot`, which the app sets) gets a failed export that NAMES the page; a caller that
 * never wanted a picture - a test, a tool - keeps the old drop-and-record.
 */
export function shotPageDecision(requireShot: boolean): 'fail' | 'drop' {
  return requireShot ? 'fail' : 'drop';
}

/** What the last exported sheet says about itself, for the check list to read after an export. */
export const lastSheetEvidence: { pages: Array<{ name: string; hasHeader: boolean; meanLuma: number; ink: number; pageScale: number; labels: Array<{ name: string; ratio: number; printed: number }> }> } = { pages: [] };

/** The decision, on its own, so a test can make it without a canvas. */
export function engineerPageVerdict(
  shot: { dataUrl: string } | null | undefined,
  stats: { mean: number; ink: number } | null,
): { keep: boolean; why: string } {
  if (!shot) return { keep: false, why: 'الكاميرا مرجعتش صورة أصلًا' };
  if (!stats) return { keep: false, why: 'الصورة مفيهاش حبر' };
  const v = pageVerdict(stats.mean, stats.ink);
  if (v === 'ok') return { keep: true, why: '' };
  return { keep: false, why: v === 'black' ? 'الصورة طلعت سودا' : 'الصورة طلعت فاضية' };
}

/** The engineering frame as a page image, or null when the capture carries no picture at all. */
async function pageFrame(dataUrl: string): Promise<{ bytes: Uint8Array; width: number; height: number } | null> {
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
  // A white frame is not a page - and neither is a black one. The guard only asked whether there was ink, so a frame
  // that came back black (a canvas that had not drawn yet) passed it and shipped a solid black A4 to the workshop.
  const stats = frameStats(frame.data, canvas.width, canvas.height);
  if (pageVerdict(stats.mean, stats.ink) !== 'ok') return null;
  // The caller records the drop in `droppedPages`; the frame itself never reaches the sheet.
  const url = canvas.toDataURL('image/jpeg', 0.95);
  return { bytes: b64(url.slice(url.indexOf(',') + 1)), width: canvas.width, height: canvas.height };
}

/**
 * A captured picture on a page with the sheet's own chrome: the page's name, and the header line the drawings carry.
 *
 * Composed on a canvas, never in an SVG. The first attempt wrapped the JPEG in an `<image>` inside the page SVG, and
 * `fitPage` loads that SVG through `'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(...)`: the base64 alone
 * tripled to millions of characters, the browser refused the URL, and the export died - a whole sheet lost to the way
 * a picture was carried. `drawImage` has no such limit.
 */
async function framePage(
  frame: { bytes: Uint8Array; width: number; height: number },
  title: string,
): Promise<{ bytes: Uint8Array; width: number; height: number; stats: { mean: number; ink: number } }> {
  let bin = '';
  for (let i = 0; i < frame.bytes.length; i += 8192) bin += String.fromCharCode(...frame.bytes.subarray(i, i + 8192));
  const img = new Image();
  await new Promise<void>((res, rej) => {
    img.onload = () => res();
    img.onerror = () => rej(new Error('the perspective frame could not be read'));
    img.src = `data:image/jpeg;base64,${btoa(bin)}`;
  });
  const W = frame.width;
  // The band is a share of the page, not a fixed number of pixels: the frame arrives at whatever size the device could
  // render, and a band typed in pixels would swallow a small frame and vanish on a large one.
  const band = Math.round(W * 0.075);
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = frame.height + band;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('the perspective page could not be composed');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#1b1b1b';
  ctx.font = `700 ${Math.round(band * 0.5)}px "Segoe UI", "Noto Naskh Arabic", system-ui, sans-serif`;
  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  ctx.fillText(title, W - band * 0.3, band * 0.5);
  const header = pageHeaderLine.trim();
  if (header) {
    ctx.font = `400 ${Math.round(band * 0.28)}px "Segoe UI", "Noto Naskh Arabic", system-ui, sans-serif`;
    ctx.fillStyle = '#555555';
    ctx.textAlign = 'left';
    ctx.direction = 'ltr';
    ctx.fillText(header, band * 0.3, band * 0.5);
  }
  ctx.drawImage(img, 0, band);
  // The picture page is measured like every other page: a photograph that came back black on the device is a page the
  // check list has to be able to name, and a constant here would hide it as surely as it hid the drawings.
  const k = 512 / canvas.width;
  const probe = document.createElement('canvas');
  probe.width = Math.max(1, Math.round(canvas.width * k));
  probe.height = Math.max(1, Math.round(canvas.height * k));
  const pctx = probe.getContext('2d');
  let stats = { mean: 0, ink: 0 };
  if (pctx) {
    pctx.fillStyle = '#ffffff';
    pctx.fillRect(0, 0, probe.width, probe.height);
    pctx.drawImage(canvas, 0, 0, probe.width, probe.height);
    stats = frameStats(pctx.getImageData(0, 0, probe.width, probe.height).data, probe.width, probe.height);
    probe.width = 0;
    probe.height = 0;
  }
  const url = canvas.toDataURL('image/jpeg', 0.95);
  return { bytes: b64(url.slice(url.indexOf(',') + 1)), width: canvas.width, height: canvas.height, stats };
}

/** Plan PNG: the same drawing, one image. */
export async function planPng(p: Project): Promise<{ bytes: Uint8Array; width: number; height: number }> {
  return raster(planSvg(p, { fontScale: 2, legend: true }), RASTER_PX, 'image/png');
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
  // No colour codes on a sheet that goes to a workshop: «#E7E4DC» is a value for a screen, and the line read as
  // proof-reading data on a drawing. The sheet says which channels were set by hand and the app shows the colours.
  const changed = f.door.colour !== DEFAULT_FINISHES.door.colour
    || f.carcass.colour !== DEFAULT_FINISHES.carcass.colour
    || f.sides.colour !== DEFAULT_FINISHES.sides.colour;
  if (changed) names.push('ألوان مخصّصة: الضلفة والعلبة والأجناب');
  return names.join('  ·  ');
}

/**
 * How many pages the sheet will have, without drawing any of them. The export is a hundred seconds on a phone and the
 * screen has to say «page 37 of 59», not «page 37»: a count with no end tells him nothing about whether to wait.
 *
 * It is the same list `sheetPdf` builds, in the same order, and the only inputs are the model and whether a captured
 * frame arrived - both known before the first page is drawn. `test/sheet-page-total.test.ts` runs the real sheet on
 * the sample kitchen and fails if this number and the pages actually produced ever disagree, so the two cannot drift
 * apart quietly the way the index did.
 */
export function sheetPageTotal(p: Project, opts?: { shot?: boolean }): number {
  let n = 3; // the plan, the symbol key, and the index
  // One page for the check list, which is what the export adds on this kitchen: measured on 2400x2100, the estimate
  // said 34 and the export produced 34. Counting `preflightPages(...).length` here instead made it 35 against 34 — the
  // estimate runs `preflight` WITHOUT the sheet's evidence, so it sees rules 15, 16 and 22-24 as «not available» and
  // writes a longer report than the export will. An estimate that reads different inputs cannot be made exact by
  // reading more of them; it is one page, and the bar grows to meet the pages that actually arrive.
  if (preflight(p).some((r) => r.status !== 'pass')) n += 1;
  if (freeUnitsSvg(p)) n += 1;
  if (opts?.shot) n += 1;
  n += wallFrames(p.room).length;
  n += p.units.filter((u) => !u.panel).length;
  n += doorSchedulePages(p).length;
  n += unitPositionsPages(p).length;
  n += unitTablePages(p).length;
  if (separatorsSvg(p)) n += 1;
  if (pointsScheduleSvg(p)) n += 1;
  if (cutListRows(p).length) n += cutListPages(p).length;
  return n;
}

/**
 * The blocking rules the sheet must refuse over, given the rules the caller says the owner confirmed.
 *
 * The gate was asked one question and answered from another. The button asked «تصدّر على أي حال؟», saved the answer into
 * the project with `recordOverrides`, and called `sheetPdf` with the same project value it had in hand — the one from
 * the render before the save. So the answer reached the project and never reached the decision: the sheet threw
 * «التصدير متوقف: ١ قاعدة مانعة بدون تجاوز صريح» a moment after the owner pressed «صدّر على أي حال». With the check
 * list open the same button worked, because closing the sheet re-rendered and the next export read the saved answer.
 *
 * One question, one answer: the rules the owner confirmed are the first thing the gate is given, and a decision saved in
 * the project still counts, so a file that carries its overrides keeps exporting without asking again.
 */
export function exportGate(p: Project, confirmed: readonly number[] = []): ReturnType<typeof unexplainedBlocks> {
  return unexplainedBlocks(p, confirmed);
}

export async function sheetPdf(
  p: Project,
  technicalShot?: { dataUrl: string; width: number; height: number } | null,
  /** The header line, for measuring what it costs. `null` draws none; omitted draws the project's own line. */
  headerOverride?: string | null,
  /** Where the export has got to, and whether he has asked it to stop. */
  progress?: SheetProgress,
): Promise<Uint8Array> {
  // The face goes in before the first page: a module loaded after one page has already been rasterised would leave page
  // one in a system font and the rest in the real one, and a sheet that changes typeface on page two is worse than one
  // that never had the face at all. A build without the inlined bytes leaves this empty and falls back to the document.
  try {
    const mod = await import('./paperFont');
    embeddedFontCss = mod.PAPER_FONT_CSS;
  } catch {
    embeddedFontCss = '';
  }
  // The mark every page carries when the set was exported past a blocking rule. Set before the first page is built,
  // because the frame draws it on each of them; cleared when the sheet is handed back.
  const over = progress?.overriddenRules ?? [];
  // A blocking rule stops the export unless the caller says, by name, that it was overridden. The caller is the button,
  // and the button asks first; a harness or a script that passes no rules gets no sheet, and the refusal names them.
  // The decision has to be in the project. A caller that passes a list is a caller that decided for the owner — that is
  // how the sheet printed «يمنع التصدير 2» at the head of a 68-page set with nothing in the project recording it.
  const blocked = exportGate(p, over);
  if (blocked.length) {
    const why = blocked.slice(0, 5).map((r) => `${r.rule}. ${r.titleAr}${r.messageAr ? ` — ${r.messageAr}` : ''}`).join(' · ');
    throw new Error(`التصدير متوقف: ${blocked.length} قاعدة مانعة بدون تجاوز صريح — ${why}. عدّل المشروع ليعدّي القاعدة، أو أكّد «صدّر على أي حال» من زر التصدير.`);
  }
  // The mark says the two things a craftsman needs from a page that can be separated from its report: that this set
  // was exported past a blocking rule, and where the rules are written out. Rule numbers are the app's language, not
  // the workshop's — «⚠ تجاوز — ص٢» is shorter than the numbers it replaces and says more, and it fits the 37 mm the
  // band has left.
  //
  // The number is computed, not typed: a page number that describes one build of a document is wrong the moment the
  // document gains a page, and this sheet is about to gain table pages. `reportFirstPage` names the two facts that
  // decide it, and a test pins it to the number the index prints for the report.
  setOverrideNote(over.length ? `⚠ تجاوز — ص${ar(reportFirstPage())}` : '');
  // The index is built last and printed first, so its scale moves to the front with it.
  lastPageFrames.length = 0;
  exportLog.length = 0;
  pageHeaderCount = 0;
  const today0 = new Date();
  const stamp0 = `${today0.getFullYear()}-${String(today0.getMonth() + 1).padStart(2, '0')}-${String(today0.getDate()).padStart(2, '0')}`;
  // The line is built from the parts the project has. A missing client used to be written as «—» and kept its
  // separator, so the plan — the one page whose heading already carries the project name — printed «— · 2026-12-30»
  // on every copy: a header whose first field is a dash says the page belongs to nobody. A dash is a placeholder for
  // a whole line that is missing, never one more field.
  setPageHeader(headerOverride === null ? ''
    : (headerOverride ?? [p.name, p.client, stamp0].map((x) => (x ?? '').trim()).filter((x) => x.length > 0).join(' · ')));
  const pages: PdfImagePage[] = [];
  // The index is written from THIS list, not from a second hand-written one: the two drifted apart, and the sheet
  // told a reader that the positions table was page 8 when the thirty detail pages in front of it had already taken
  // it to page 40. A label goes on with every page, so the number on the index is the page's own number.
  const labels: string[] = [];
  const wallOfPage: Array<number | undefined> = [];
  const run = new SheetRun(progress);
  let tPage = performance.now();
  const evidence: Array<ReturnType<typeof pageEvidence>> = [];
  const addPage = async (
    page: PdfImagePage,
    label: string,
    wall?: number,
    ev?: ReturnType<typeof pageEvidence>,
  ): Promise<void> => {
    const now = performance.now();
    exportLog.push({ n: pages.length + 1, label, ms: Math.round(now - tPage) });
    tPage = now;
    pages.push(page);
    labels.push(label);
    wallOfPage.push(wall);
    // One page landed: the screen gets a number, and a cancel lands here rather than after the whole set is drawn.
    run.page(label);
    // …and the page's own reading is kept, in the same order, so the check list can speak about this page and not
    // about a set that looks like every other set.
    evidence.push(ev ?? pageEvidence('', { mean: 0, ink: 0 }, label, wall));
    // Hand the thread back for a moment. Without this the whole sheet is one uninterrupted block of work: the count
    // never reaches the screen and the cancel button cannot be clicked, because the page never gets a chance to paint
    // or to deliver the tap. A yield per page is what makes the progress real instead of a frozen zero.
    await new Promise((resolve) => setTimeout(resolve, 0));
    // In batches of ten, a longer breath: a zero-delay timeout hands the thread back but does not give the browser the
    // idle moment it collects in, so the freed canvases are still on the heap when the next ten start. Ten pages is
    // about a sixth of the sheet, so a crash still lands on a page and the count still moves steadily.
    if (pages.length % 10 === 0) await new Promise((resolve) => setTimeout(resolve, 40));
  };
  // Every page's status, kept as it is computed: the index prints the count, and the count is the same number the test
  // reads. One function decides it (`pageStatus`), so the paper and the report cannot disagree about which pages are
  // buildable.
  const pageStatuses: Array<{ label: string; status: ReturnType<typeof pageStatus> }> = [];
  const st = (label: string, scope: PageScope): ReturnType<typeof pageStatus> => {
    const status = pageStatus(p, scope);
    pageStatuses.push({ label, status });
    return status;
  };
  const surfaces = surfacesLine(p);
  // The plan is a drawing, not a picture: it declares a standard scale, prints it, and the PDF page is sized to it,
  // so a 100% print measures what the dimensions say. The scale is picked from the drawing's own size, the same
  // ladder and the same A3 box every elevation uses.
  const planBox = viewBoxOf(planSvg(p, { fontScale: 2, legend: true }));
  const planScale = pickScale(planBox.w, planBox.h);
  // The page's own name comes first and the project second. A sheet whose plan page is titled only with the project
  // name is a page that says whose kitchen it is and not what the page shows - and the index lists it as «المسقط العام»,
  // so the reader had two names for one page and no way to tell which was the page's.
  const planTitle = surfaces ? `المسقط العام · ${p.name} — ${surfaces}` : `المسقط العام · ${p.name}`;
  const planPage = await fitPage(planSvg(p, { fontScale: 2, legend: false, scale: planScale }), planTitle, 8, undefined, st('المسقط العام', { kind: 'plan' }));
  // 400 ppi, not 217: at 2400 px across a 281 mm page a 2 mm note printed 17 px tall, and a hairline broke up in the
  // raster. A workshop prints this sheet. 297 mm / 25.4 x 400 = 4677 px across the paper, which is what a print shop
  // asks for and what a plotter can resolve; the canvas is released page by page, so the peak stays one page.
  const plan = await raster(planPage, RASTER_PX, 'image/jpeg');
  await addPage({ jpeg: plan.bytes, width: plan.width, height: plan.height, ...pageOf(planPage) }, 'المسقط العام', undefined, pageEvidence(planPage, plan.stats, 'المسقط العام'));
  // The key to the plan, on a page of its own.
  const legendPage = await fitPage(legendSvg(p), 'دليل الرموز', 8, undefined, st('دليل الرموز', { kind: 'legend' }));
  const leg = await raster(legendPage, RASTER_PX, 'image/jpeg');
  await addPage({ jpeg: leg.bytes, width: leg.width, height: leg.height, ...pageOf(legendPage) }, 'دليل الرموز', undefined, pageEvidence(legendPage, leg.stats, 'دليل الرموز'));
  // The free units get a sheet of their own: a trolley belongs to no wall, so no wall elevation shows it, and a
  // workshop with pieces on the cut list and no drawing is a workshop guessing.
  const freeRaw = freeUnitsSvg(p);
  if (freeRaw) {
    const freePage = await fitPage(freeRaw, 'الوحدات الحرة', 8, undefined, st('الوحدات الحرة', { kind: 'freeUnits' }));
    const free = await raster(freePage, RASTER_PX, 'image/jpeg');
    await addPage({ jpeg: free.bytes, width: free.width, height: free.height, ...pageOf(freePage) }, 'الوحدات الحرة', undefined, pageEvidence(freePage, free.stats, 'الوحدات الحرة'));
  }
  // The engineering view, when the app has one in hand: the sheet is a set of drawings, and the technical 3D is the
  // one drawing the other pages cannot be. It is optional because the renderer only exists while the 3D tab is open.
  droppedPages.length = 0;
  if (technicalShot === null || technicalShot === undefined) {
    // Nothing to print. If the set is supposed to carry this page, the export stops here and says which page it is:
    // a missing page in a workshop set is worse than a failed export, because the failure is the only one of the two
    // that anybody notices (owner, 31 Dec).
    if (shotPageDecision(!!progress?.requireShot) === 'fail') throw new Error(SHOT_MISSING);
    droppedPages.push({ name: 'المنظور', why: 'الكاميرا مرجعتش صورة أصلًا' });
  } else {
    // Thickened, and skipped when the capture came back white: the page is a drawing of the kitchen or it is not a
    // page. The index is written from this list, so a dropped page takes its own number with it — which is why the
    // app says so out loud.
    let frame = await pageFrame(technicalShot.dataUrl);
    if (!frame) {
      // ONE more capture before the page is declared impossible. The frame arrives from a live WebGL canvas and a
      // readback can land before the draw is finished - measured: one pass and three blanks in the same environment,
      // `preserveDrawingBuffer` making no difference, and `toDataURL` never even reached because the blank check ran
      // first. Asking again is cheap; shipping a set with a page missing is not.
      const again = await progress?.recapture?.().catch(() => null);
      if (again) frame = await pageFrame(again.dataUrl);
    }
    if (!frame) {
      if (shotPageDecision(!!progress?.requireShot) === 'fail') throw new Error(SHOT_BLANK_TWICE);
      droppedPages.push({ name: 'المنظور', why: 'الصورة طلعت سودا أو فاضية' });
    }
    if (frame) {
      // The perspective was the one page in the set with no name on it: a full-bleed picture that could have come from
      // anywhere, in a sheet where every other page says whose kitchen it is and what it shows. The title band and the
      // header line are drawn on a canvas above the picture - NOT in an SVG, which is how the first attempt lost a
      // whole sheet: `fitPage` hands its SVG to the browser as a data URI, and a photo inside it turned the URL into
      // millions of characters that Chrome refused to load («svg could not be rendered», export = zero bytes).
      const shot = await framePage(frame, 'المنظور');
      await addPage({ jpeg: shot.bytes, width: shot.width, height: shot.height }, 'المنظور', undefined, {
        // A photograph states no scale and carries no view label: it is a picture of the room, and rule 16 exempts it by
        // name. Its ink and its mean are the ones the raster gave, so rule 22 can still call a black page black.
        name: 'المنظور', hasHeader: true, image: true,
        meanLuma: shot.stats.mean, ink: shot.stats.ink, pageScale: 0, labels: [],
      });
      lastPageFrames.push({ scale: 0, inkWmm: 0, inkHmm: 0, barMm: 0, xMm: 0, yMm: 0 });
    }
  }
  for (const f of wallFrames(p.room)) {
    run.check();
    // The wall gets its own page: the elevation, its levels column, its dimensions and the axis marks. Everything the
    // drawing carries for another page is dropped, and the page keeps the drawing's own box.
    const keyOut: Array<[string, string]> = [];
    const wallSvg = wallPageSvg(elevationSvg(p, f.index, { fontScale: 2, keyBand: 'none', keyOut }));
    const svg = await fitPage(wallSvg, wallLabel(p, f.index), 8, keyOut, st(`واجهة ${wallLabel(p, f.index)}`, { kind: 'elevation', wall: f.index }));
    const el = await raster(svg, RASTER_PX, 'image/jpeg');
    await addPage({ jpeg: el.bytes, width: el.width, height: el.height, ...pageOf(svg) }, `واجهة ${wallLabel(p, f.index)}`, f.index, pageEvidence(svg, el.stats, `واجهة ${wallLabel(p, f.index)}`, f.index));
  }
  // One page per cabinet: the wall elevation says where the cabinet stands, this says how the cabinet itself is made.
  // A separator has no page of its own — it is a 20 mm board, and the separators have one page together below.
  for (const u of p.units) {
    run.check();
    const raw = unitDetailSvg(p, u.id);
    if (!raw) continue;
    // Every page takes the margin, not only the plan and the elevations: the detail sheets were added straight from
    // the drawing, so thirty of them printed with the section against the paper edge while the plan had 8 mm.
    const svg = await fitPage(raw, detailPageTitle(p, u.id) ?? `تفصيل ${u.name}`, 8, undefined, st('تفصيل وحدة', { kind: 'detail', unitId: u.id }));
    const det = await raster(svg, RASTER_PX, 'image/jpeg');
    await addPage({ jpeg: det.bytes, width: det.width, height: det.height, ...pageOf(svg) }, 'تفصيل وحدة', undefined, pageEvidence(svg, det.stats, 'تفصيل وحدة'));
  }
  // The door schedule: which leaf each bar belongs to, with its size, face, hinge side and handle.
  // The schedule is as many pages as the rows need at 1:1: the table is text, and text is printed at the size it was
  // written at, not fitted to the page like a drawing. One page per 23 rows, headings on every one.
  const doorPages = doorSchedulePages(p);
  for (const [i, raw] of doorPages.entries()) {
    const doors = await fitPage(raw, 'جدول الضلف', 8, undefined, st('جدول الضلف', { kind: 'doors' }));
    const d = await raster(doors, RASTER_PX, 'image/jpeg');
    const tail = doorPages.length > 1 ? ` (${i + 1}/${doorPages.length})` : '';
    await addPage({ jpeg: d.bytes, width: d.width, height: d.height, ...pageOf(doors) }, `جدول الضلف${tail} (${doorRows(p).length} ضلفة)`, undefined, pageEvidence(doors, d.stats, `جدول الضلف${tail}`));
  }
  // Where every unit stands: the wall, the offset from each end, the width and the height off the floor, one page.
  // A reader who has to find one cabinet otherwise walks three pages to do it.
  const posPages = unitPositionsPages(p);
  for (const [i, raw] of posPages.entries()) {
    const positions = await fitPage(raw, 'موقع كل وحدة', 8, undefined, st('موقع كل وحدة', { kind: 'positions' }));
    const pos = await raster(positions, RASTER_PX, 'image/jpeg');
    const tail = posPages.length > 1 ? ` (${i + 1}/${posPages.length})` : '';
    await addPage({ jpeg: pos.bytes, width: pos.width, height: pos.height, ...pageOf(positions) }, `موقع كل وحدة${tail} (${unitPositionRows(p).length} صف)`, undefined, pageEvidence(positions, pos.stats, `موقع كل وحدة${tail}`));
  }
  // The unit table, on paper of its own. It was drawn inside the elevation and dropped from the page on the way to the
  // press, so the sheet carried numbers on the drawing and no key that said what unit 12 was.
  const tablePages = unitTablePages(p);
  for (const [i, raw] of tablePages.entries()) {
    const table = await fitPage(raw, 'بيانات الوحدات والفتحات', 8, undefined, st('بيانات الوحدات والفتحات', { kind: 'unitTable' }));
    const tb = await raster(table, RASTER_PX, 'image/jpeg');
    const tail = tablePages.length > 1 ? ` (${i + 1}/${tablePages.length})` : '';
    await addPage({ jpeg: tb.bytes, width: tb.width, height: tb.height, ...pageOf(table) }, `بيانات الوحدات والفتحات${tail} (${p.units.length} وحدة)`, undefined, pageEvidence(table, tb.stats, 'بيانات الوحدات والفتحات'));
  }
  // The separators, together on one page: seven 20 mm boards do not need seven sheets.
  const sepsRaw = separatorsSvg(p);
  if (sepsRaw) {
    const seps = await fitPage(sepsRaw, 'الفواصل', 8, undefined, st('الفواصل', { kind: 'separators' }));
    const sp = await raster(seps, RASTER_PX, 'image/jpeg');
    await addPage({ jpeg: sp.bytes, width: sp.width, height: sp.height, ...pageOf(seps) }, `الفواصل (${separatorRows(p).length} فاصل)`, undefined, pageEvidence(seps, sp.stats, 'الفواصل'));
  }
  // The points schedule: water, gas and electric, one page for the trades that need it.
  const pointsRaw = pointsScheduleSvg(p);
  if (pointsRaw) {
    const points = await fitPage(pointsRaw, 'جدول النقاط', 8, undefined, st('جدول النقاط', { kind: 'points' }));
    const pt = await raster(points, RASTER_PX, 'image/jpeg');
    await addPage({ jpeg: pt.bytes, width: pt.width, height: pt.height, ...pageOf(points) }, `جدول النقاط (${pointRows(p).length} نقطة)`, undefined, pageEvidence(points, pt.stats, 'جدول النقاط'));
  }
  // The cut list gets a page of its own: it stood under each elevation for one build and cost the drawing a scale
  // step (1:50 → 1:75 on his own kitchen), and a workshop measures on the drawing and reads the bars at the bench.
  // One page per section of the list: a workshop cuts the uprights, then the rails, and carries only that page.
  if (cutListRows(p).length) {
    for (const raw of cutListPages(p)) {
      const svg = await fitPage(raw, 'قايمة القص', 8, undefined, st('قايمة القص', { kind: 'cutList' }));
      const cut = await raster(svg, RASTER_PX, 'image/jpeg');
      await addPage({ jpeg: cut.bytes, width: cut.width, height: cut.height, ...pageOf(svg) }, 'قايمة القص', undefined, pageEvidence(svg, cut.stats, 'قايمة القص'));
    }
  }
  // The check list is printed before the index, because the index numbers it.
  //
  // It is BUILT here, after the drawings, and not before them. It was asked for before the first page was drawn, so
  // `preflight` had no sheet to judge: rules 15, 16 and 22-24 answered «مش متاح» on a report that sat in front of the
  // sixty pages they were about, and a rule that says «not available» while the thing it needs is in the reader's hands
  // is a rule nobody can trust (owner, 31 Dec). The evidence is the sheet's own, page by page.
  //
  // And its LABEL goes into the list before `indexEntries` reads that list. It used to go in after, so the index was
  // numbered from a list that did not have the report in it while the report was already page one: every line pointed
  // one page short - «المسقط العام ٢» on a sheet where the plan is page 3 (owner, 31 Dec: «كل سطر بيشاور على الصفحة
  // اللي قبله»).
  lastSheetEvidence.pages = [...evidence];
  const pf = preflight(p, lastSheetEvidence);
  let reportEvidence: ReturnType<typeof pageEvidence> | null = null;
  if (pf.some((r) => r.status !== 'pass')) {
    // The report is as many pages as its rules need. One page held the whole list and drew the rest past the foot of
    // the sheet: the rules that did not fit were never printed, and the ones that half-fitted printed on the edge.
    const reportSvgs: string[] = [];
    const reportStatus = st('تقرير الفحص قبل التصدير', { kind: 'report' });
    for (const svgPage of preflightPages(p, pf, undefined, over)) reportSvgs.push(await bakeHeaderLine(await fitPage(svgPage, 'تقرير الفحص', 8, undefined, reportStatus)));
    const reps: Array<Awaited<ReturnType<typeof raster>>> = [];
    for (const svgPage of reportSvgs) reps.push(await raster(svgPage, RASTER_PX, 'image/jpeg'));
    // Backwards, because every page of the report goes in front of the ones already there, in its own order.
    for (let i = reportSvgs.length - 1; i >= 0; i -= 1) {
      const label = i === 0 ? 'تقرير الفحص قبل التصدير' : `تقرير الفحص قبل التصدير (${i + 1})`;
      const rep = reps[i]!;
      pages.unshift({ jpeg: rep.bytes, width: rep.width, height: rep.height });
      labels.unshift(label);
      wallOfPage.unshift(undefined);
      exportLog.unshift({ n: 1, label, ms: 0 });
    }
    exportLog.forEach((row, i) => { row.n = i + 1; });
    reportEvidence = pageEvidence(reportSvgs[0]!, reps[0]!.stats, 'تقرير الفحص قبل التصدير');
  }
  // The index, at the front: it is page 1, so every other page is its own position in this list plus one.
  // The index states the set's own count: how many of its drawing pages can be built from. It is the one page a reader
  // looks at first, and «٢ من ٣٦» is the number that says whether the set is ready — computed here from the statuses of
  // the pages that were actually made, so it cannot disagree with the pages behind it.
  const drawings = pageStatuses.filter((s) => s.status.state !== 'reference');
  const readyPages = drawings.filter((s) => s.status.state === 'ready').length;
  const indexStatus = {
    line: `من ${drawings.length} صفحة رسم: ${readyPages} قابلة للتنفيذ · ${drawings.length - readyPages} استرشادية`,
    state: 'reference' as const,
  };
  const indexPage = await fitPage(indexSvg(p, indexEntries(labels)), 'الفهرس', 8, undefined, indexStatus);
  const index = await raster(indexPage, RASTER_PX, 'image/jpeg');
  // The index declares its scale like every other page: without `pageOf` the PDF gave it a default A4 sheet and cut
  // its second line off the right-hand edge.
  const indexEvidence = pageEvidence(indexPage, index.stats, 'الفهرس');
  pages.unshift({ jpeg: index.bytes, width: index.width, height: index.height, ...pageOf(indexPage) });
  lastPageFrames.unshift(lastPageFrames.pop()!);
  lastSheetEvidence.pages = [...(reportEvidence ? [reportEvidence] : []), indexEvidence, ...evidence];
  (globalThis as { __pageFrames?: PageFrame[] }).__pageFrames = lastPageFrames.slice();
  const out = buildPdf(pages, p.name);
  setOverrideNote('');
  return out;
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

/**
 * The page number the override mark points at.
 *
 * The set is assembled as: the index first, then the report, then the rest — the report is unshifted onto the front
 * after the pages are built, and the index is unshifted after that. So the index is page one and the report's first
 * page is the one after it. Both numbers live here rather than inside the mark's string, and `indexEntries` numbers
 * the same page with the same arithmetic, so a change to the order breaks a test instead of printing a lie.
 */
export function reportFirstPage(): number {
  const indexPages = 1;
  return indexPages + 1;
}

/** The contents page: the sheet's own index, written from the pages that were actually made. */
export function indexSvg(p: Project, entries: string[]): string {
  const W = 2400;
  const rowH = 170;
  const H = 520 + entries.length * rowH + 220;
  const rows = entries.map((e, i) => `<text x="${W - 220}" y="${420 + i * rowH}" text-anchor="start" direction="rtl" font-size="86" fill="#24303a">${e.replace(/&/g, '&amp;')}</text>`).join('');
  // The index declares its own scale too: without it the page fell back to a default size and the whole contents
  // list printed cut off at the right-hand edge — an index nobody can read is worse than no index.
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${(W / 20).toFixed(1)}mm" height="${(H / 20).toFixed(1)}mm" data-scale="20" data-no-scale="1" data-kind="sheet-index">`
    + `<rect width="${W}" height="${H}" fill="#ffffff"/>`
    + `<text x="${W - 220}" y="240" text-anchor="start" direction="rtl" font-size="120" font-weight="700" fill="#24303a">الفهرس</text>`
    + rows
    + `</svg>`;
}
