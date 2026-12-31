/**
 * The paper gate. Every page the sheet can print, built from the fixtures, rendered AT ITS PAPER SIZE, measured in
 * millimetres, and failed on a number rather than a look.
 *
 * Two lessons are built in:
 *  - a picture is only a measurement of the page if the picture IS the paper: the shot's size is checked against the
 *    page's own millimetres at the chosen resolution, and a shot that does not match is refused (a fixed canvas with
 *    the page in its corner once produced a false "the drawing shrank" report);
 *  - every number has a threshold, and the thresholds are the owner's, not the author's: a page that prints with ink
 *    on its edge, a portrait page, a page with no title, a page less than 40% covered, or a label closer than 8 mm to
 *    the thing it names fails the run.
 */
import { readFileSync, readdirSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import puppeteer from 'puppeteer-core';
import { planSvg } from '../src/render2d/planSvg';
import { legendSvg } from '../src/render2d/legendSvg';
import { elevationSvg, pickScale } from '../src/render2d/elevationSvg';
import { unitDetailSvg, detailPageTitle } from '../src/render2d/unitDetailSvg';
import { doorSchedulePages, doorRows } from '../src/render2d/doorScheduleSvg';
import { unitRefs } from '../src/core/unitRef';
import { unitPositionsPages } from '../src/render2d/unitPositionsSvg';
import { separatorsSvg } from '../src/render2d/separatorsSvg';
import { pointsScheduleSvg } from '../src/render2d/pointsScheduleSvg';
import { cutListPages } from '../src/render2d/cutListSvg';
import { freeUnitsSvg } from '../src/render2d/freeUnitsSvg';
import { wallFrames } from '../src/core/room';
import { wallLabel } from '../src/core/wallLabel';
import { fitPage, wallPageSvg, setPageHeader, STANDARD_SCALES, indexSvg, indexEntries } from '../src/export/sheet';
import { preflightPages } from '../src/export/preflightSheet';
import type { Project } from '../src/core/types';

/** The owner's numbers. A check without one of these is not a check. */
export const LIMITS = {
  marginMm: 8,        // no ink closer than this to the paper edge
  labelClearMm: 8,    // a callout stands this far off the thing it names
  fillMin: 0.40,      // share of the paper the drawing covers; long table pages are held to the same floor
  // The owner's number, not the author's: 2.00 mm of printed ink is what the workshop reads at. It was 1.75, and the
  // bar's own «مم» printed 1.80 mm on 49 pages - under the owner's floor and over the gate's, so the gate passed a sheet
  // the workshop failed (review, 31 Dec). A gate set below the rule it exists to keep is not a stricter gate, it is a
  // blind one.
  textMinMm: 2.0,     // smallest printed INK height (a 1.90 mm em prints 1.37 mm of ink)
  numberMinMm: 2.5,   // smallest dimension number, em
  detailInkMm: 2.0,    // the detail page's own text floor
  dimensionInkMm: 2.0,
  pageCoverage: 75,   // a drawing page fills at least this much of the paper's width
  noteInkMm: 2.0,     // the notes column of an elevation
  noteLineMm: 4,      // and its lines stand this far apart
  dimOverlapMm2: 0,   // two dimension numbers may not sit on each other // smallest dimension number INK on a drawing - the workshop's own number
  printedDrawnMm: 0.5, // the printed scale against the drawn one
  portrait: 0,        // pages taller than they are wide
};
const PX_PER_MM = 4;
/**
 * The face the sheet prints in, carried inside the page.
 *
 * Since 0056 the export injects `PAPER_FONT_CSS` into every page before rasterising it (`sheet.ts` fontFaces()), so the
 * paper is drawn in the app's own font. The gate was still rendering the page without it and drawing with whatever the
 * machine had installed - two different faces, and a gate that measures something the paper does not do. The same
 * bytes, read straight from the source files, so the gate and the export cannot drift apart.
 */
const FONT_BYTES = ['400', '700'].map((w) => readFileSync(new URL(`../src/ui/fonts/noto-sans-arabic-arabic-${w}-normal.woff2`, import.meta.url)).toString('base64'));
const FONT_CSS = FONT_BYTES.map((b, i) => `@font-face{font-family:'Noto Sans Arabic';font-style:normal;font-weight:${['400', '700'][i]};src:url(data:font/woff2;base64,${b}) format('woff2')}`).join('');
// `src/export/paperFont.ts` cannot be imported here: it reaches the .woff2 through Vite's `?inline`, which tsx has no
// loader for. So the same bytes are read directly - and then held against the built module, so this copy cannot drift
// from the one the app ships without the run failing.
{
  const dir = new URL('../dist/assets/', import.meta.url);
  let built: string | null = null;
  try { const f = readdirSync(dir).find((x) => x.startsWith('paperFont-') && x.endsWith('.js')); if (f) built = readFileSync(new URL(f, dir), 'utf8'); } catch { built = null; }
  if (built) for (const b of FONT_BYTES) if (!built.includes(b)) throw new Error('the gate font bytes are not the ones in dist/assets/paperFont - the page is not being drawn in the paper face');
}
const withFont = (svg: string): string => svg.replace(/<svg([^>]*)>/, `<svg$1><defs><style>${FONT_CSS}</style></defs>`);
const MEASURE = readFileSync(new URL('./paper-measure.js', import.meta.url), 'utf8');
// The words the app itself can print. A word on paper that the app never says is either data (a unit name) or a
// broken run: this list is how a text that was generated wrong gets caught instead of shipped.
const walk = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((d) => d.isDirectory() ? walk(join(dir, d.name)) : [join(dir, d.name)]);
const VOCAB_SRC = walk(new URL('../src', import.meta.url).pathname)
  .filter((f) => /\.(ts|tsx)$/.test(f))
  .map((f) => { try { return readFileSync(f, 'utf8'); } catch { return ''; } })
  .join('\n');
const VOCAB = new Set<string>((VOCAB_SRC.match(/[\u0600-\u06FF][\u0600-\u06FF\s\u060C\u061F«»\-]{1,40}/g) ?? [])
  .flatMap((x) => x.split(/\s+/)).map((x) => x.replace(/[\u060C\u061F«»]/g, '')).filter((x) => x.length >= 2));
const SHOTS = process.env.PAPER_SHOTS ?? '/tmp/paper-gate';

type Page = { id: string; kind: string; title: string; svg: string };
/** Pages whose canvas line request did not survive `fitPage`. */
const droppedLines: string[] = [];

async function buildPages(): Promise<Page[]> {
  const out: Page[] = [];
  const add = async (kind: string, id: string, raw: string | null, title: string): Promise<void> => {
    if (!raw) return;
    const fitted = await fitPage(raw, title);
    // A page can hand its header line to the canvas that paints it (`data-line`). `fitPage` strips the page's opening
    // <svg ...> tag and builds its own root, so an attribute that is not copied across is lost between the builder and
    // the painter - which is how the report's header line vanished from the paper on 31 Dec while every unit test
    // passed. A request that goes in and does not come out is a fault, not a detail.
    if (/ data-line="/.test(raw) && !/ data-line="/.test(fitted)) {
      droppedLines.push(`${kind}__${id}`);
    }
    // The header line is a request the page hands to the painting canvas (`data-line`), and the export bakes it into a
    // picture before the page is rasterised. The bake needs a canvas, so it cannot run here: called in node it returns a
    // page with no request and no picture, and the gate then measures a page whose header line has vanished - the same
    // false reading this whole day was about. The gate therefore measures every page EXCEPT that line, and says so, and
    // the printed header is judged on the exported PDF (`scripts/paper-pdf.py`), where the bake has actually run.
    out.push({ id: `${kind}__${id}`, kind, title, svg: fitted });
  };
  for (const f of readdirSync('test/fixtures').filter((x) => x.endsWith('.kcad.json'))) {
    const p = JSON.parse(readFileSync(join('test/fixtures', f), 'utf8')) as Project;
    const fx = f.replace('.kcad.json', '');
    setPageHeader(`${p.name} · 2026-12-31`);
    const box = /viewBox="(-?[\d.]+) (-?[\d.]+) ([\d.]+) ([\d.]+)"/.exec(planSvg(p, { fontScale: 2, legend: true }))!;
    const scale = pickScale(Number(box[3]), Number(box[4]));
    // The export writes an index and a preflight report before the plan; a page the gate never builds is a page nobody
    // measured, and these two carry text the owner reads.
    const wallNames = wallFrames(p.room).map((fr) => wallLabel(p, fr.index));
    await add('index', fx, indexSvg(p, indexEntries([`المسقط العام · ${p.name}`, ...wallNames, 'دليل الرموز'])), 'الفهرس');
    // Every page of the report, not just the first: a page the gate never builds is a page nobody measured.
    const reportPages = preflightPages(p);
    for (let i = 0; i < reportPages.length; i += 1) {
      await add('preflight', i === 0 ? fx : `${fx}-p${i + 1}`, reportPages[i]!, i === 0 ? 'تقرير الفحص' : `تقرير الفحص (${i + 1})`);
    }
    await add('plan', fx, planSvg(p, { fontScale: 2, legend: false, scale }), `المسقط العام · ${p.name}`);
    await add('legend', fx, legendSvg(p), 'دليل الرموز');
    await add('free', fx, freeUnitsSvg(p), 'الوحدات الحرة');
    for (const fr of wallFrames(p.room)) {
      const keyOut: Array<[string, string]> = [];
      await add('wall', `${fx}-w${fr.index}`, wallPageSvg(elevationSvg(p, fr.index, { fontScale: 2, keyBand: 'none', keyOut })), wallLabel(p, fr.index));
    }
    for (const u of p.units) await add('detail', `${fx}-${u.id}`, unitDetailSvg(p, u.id), detailPageTitle(p, u.id) ?? `تفصيل ${u.name}`);
    // A table prints at 1:1 and grows pages; the gate has to walk every page, or page 2 is never measured.
    const dp = doorSchedulePages(p);
    for (const [i, raw] of dp.entries()) await add('doors', `${fx}-${i + 1}`, raw, dp.length > 1 ? `جدول الضلف · صفحة ${i + 1} من ${dp.length}` : 'جدول الضلف');
    const pp = unitPositionsPages(p);
    for (const [i, raw] of pp.entries()) await add('positions', `${fx}-${i + 1}`, raw, pp.length > 1 ? `موقع كل وحدة · صفحة ${i + 1} من ${pp.length}` : 'موقع كل وحدة');
    await add('seps', fx, separatorsSvg(p), 'الفواصل');
    await add('points', fx, pointsScheduleSvg(p), 'نقاط');
    let n = 0;
    for (const raw of cutListPages(p)) { n += 1; await add('cut', `${fx}-${n}`, raw, 'قايمة القص'); }
  }
  return out;
}

const BIDI = /[\u2066\u2067\u2068\u2069\u200e\u200f]/g;
const clean = (s: string): string => s.replace(BIDI, '').trim();
const digits = (s: string): number => Number(s.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/[^\d.]/g, '') || 0);

type Measured = {
  id: string; kind: string; title: string; wMm: number; hMm: number; printed: number;
  margin: number; fill: number; titleOk: boolean; minText: number; minNum: number | null;
  numTotal: number; numOdd: number;
  noteClear: number | null; drawnErr: number | null; barErr: number | null; inked: number; minInk: number; minInkWord: string; inkFallback: boolean; minDimInk: number | null; coverage: number; coverLong: number; rawW: number; rawH: number; availW: number; availH: number; biggest: number | null; largestFitting: boolean | null; problems: string[];
};

/** A drawing page: the kinds whose numbers a workshop reads off the sheet with a tape. */
const DRAWING_KINDS = new Set(['plan', 'wall', 'detail', 'free', 'seps', 'points']);
let assertions = 0;
let wordyTotal = 0, wordyUnread = 0;
const mmTexts: Array<{ id: string; t: string; fs: number; ink: number | null }> = [];
const garbledAll: string[] = [];

/**
 * Every row of the door schedule must add up to the opening it fills: the leaves plus a 2.5 mm gap either side of each
 * one is the cabinet's own width, to the millimetre. Rounding a leaf on its own fixes the printed number and breaks the
 * sum - 28 of 39 units on his kitchen came out at +0.1 or -0.5 mm while every individual number looked reasonable.
 */
function doorSums(): { units: number; bad: number; worst: number; halfOpening: number; wChecked: number; wBad: number; wWorst: number; stacks: number } {
  let units = 0, bad = 0, worst = 0, halfOpening = 0, wChecked = 0, wBad = 0, wWorst = 0, stacks = 0;
  for (const f of readdirSync('test/fixtures').filter((x) => x.endsWith('.kcad.json'))) {
    const p = JSON.parse(readFileSync(join('test/fixtures', f), 'utf8')) as Project;
    const by = new Map<string, number[]>();
    const corner = new Set<string>();
    for (const r of doorRows(p)) {
      const code = r.unit.split(' · ')[0]!;
      const arr = by.get(code) ?? [];
      arr.push(Number(r.widthMm));
      by.set(code, arr);

    }
    const refs = unitRefs(p);
    const widthOf = new Map<string, number>();
    for (const u of p.units) {
      const c = refs.get(u.id);
      if (!c) continue;
      // A corner's two leaves run along two different faces, so their sum is not the unit's width: it is held to the
      // half millimetre above and against its own face widths nowhere, because the corner's geometry is not a row.
      if (u.shape === 'corner') corner.add(c);
      else widthOf.set(c, u.width);
    }
    for (const [code, ws] of by) {
      const opening = ws.reduce((a, b) => a + b, 0) + 2.5 * (ws.length + 1);
      // The opening the row fills may itself sit on a half millimetre: a unit whose own geometry is 802.5 mm prints a
      // row that adds to 802.5, and rounding it to a whole millimetre to judge the row was the gate's own error.
      const half = Math.round(opening * 2) / 2;
      const d = Math.abs(opening - half);
      units += 1;
      if (Math.abs(opening - Math.round(opening)) > 0.05) halfOpening += 1;
      if (d > 0.05) { bad += 1; worst = Math.max(worst, d); }
      // And the sum is held against the cabinet's own width, not only against itself: a row that adds to a tidy half
      // millimetre but not to the cabinet it hangs on is a schedule asking for the wrong leaves.
      const w = widthOf.get(code);
      if (w !== undefined && !corner.has(code)) {
        // A drawer stack or a lift-up flap splits the front across its height, not its width: each of its leaves spans
        // the whole cabinet (width less a 2.5 mm gap either side), so summing them against the width asks a question the
        // drawing never answered. Only a row whose leaves sit side by side is held to the cabinet's width.
        const stacked = ws.every((x) => Math.abs(x - (w - 5)) <= 0.6);
        if (stacked) stacks += 1;
        else {
          const dw = Math.abs(opening - w);
          wChecked += 1;
          if (dw > 0.05) { wBad += 1; wWorst = Math.max(wWorst, dw); }
        }
      }
    }
  }
  return { units, bad, worst: Math.round(worst * 100) / 100, halfOpening,
    wChecked, wBad, wWorst: Math.round(wWorst * 100) / 100, stacks };
}

async function main(): Promise<void> {
  mkdirSync(SHOTS, { recursive: true });
  const pages = await buildPages();
  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome', headless: true, protocolTimeout: 600000,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });
  const tab = await browser.newPage();
  const out: Measured[] = [];
  for (const pg of pages) {
    const vb = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(pg.svg)!;
    const wMm = Number(vb[1]) / 10, hMm = Number(vb[2]) / 10;
    const wantW = Math.round(wMm * PX_PER_MM), wantH = Math.round(hMm * PX_PER_MM);
    await tab.setViewport({ width: wantW, height: wantH, deviceScaleFactor: 1 });
    await tab.setContent('<style>html,body{margin:0;padding:0}svg{display:block;width:100%;height:auto}</style>' + withFont(pg.svg), { waitUntil: 'load' });
    const shot = `${SHOTS}/${pg.id}.png`;
    await tab.screenshot({ path: shot });
    const head = readFileSync(shot).subarray(16, 24);
    const px = head.readUInt32BE(0), py = head.readUInt32BE(4);
    if (px !== wantW || py !== wantH) {
      throw new Error(`${pg.id}: the shot is ${px}x${py}, the paper is ${wantW}x${wantH} - a picture that is not the paper is not a measurement`);
    }
    await tab.evaluate('window.__svg = ' + JSON.stringify(pg.svg));
    const m = (await tab.evaluate('(' + MEASURE + ')()')) as {
      texts: Array<{ t: string; fs: number; x0: number; y0: number; x1: number; y1: number }>;
      marks: Record<string, { x0: number; y0: number; x1: number; y1: number }>;
      inked: number;
      ink: { x0: number; y0: number; x1: number; y1: number };
    };
    // item 13: the scale the page DECLARES, read from the name the page now uses for it, and the page's own
    // units-per-millimetre derived from its viewBox - not typed here.
    const printed = Number(/\sdata-scale="([\d.]+)"/.exec(pg.svg)?.[1] ?? 0);
    const upmAttr = Number(/\sdata-page-units-per-mm="([\d.]+)"/.exec(pg.svg)?.[1] ?? 0);
    const upm = Number(vb[1]) / wMm;
    const T = m.texts.map((t) => ({ ...t, t: clean(t.t) })).filter((t) => t.t);
    const problems: string[] = [];
    // Every limit this page is held to, counted - a page count and an assertion count are two different numbers.
    const fail = (ok: boolean, msg: string): void => { assertions += 1; if (!ok) problems.push(msg); };
    const margin = Math.min(m.ink.x0, m.ink.y0, wMm - m.ink.x1, hMm - m.ink.y1);
    // Ink that is not the page frame. The frame prints on the paper's edge by design, so counting it made the check
    // blind rather than strict. The raw margin is kept and printed beside it.
    const inkC = (m as { inkContent?: { x0: number; y0: number; x1: number; y1: number } | null }).inkContent;
    const marginContent = inkC ? Math.min(inkC.x0, inkC.y0, wMm - inkC.x1, hMm - inkC.y1) : margin;
    const fill = ((m.ink.x1 - m.ink.x0) * (m.ink.y1 - m.ink.y0)) / (wMm * hMm);
    fail(!(hMm > wMm), `portrait ${wMm.toFixed(0)}x${hMm.toFixed(0)} mm`);
    fail(marginContent >= LIMITS.marginMm - 0.05, `content ink ${marginContent.toFixed(2)} mm from the edge (raw ${margin.toFixed(2)} mm, needs ${LIMITS.marginMm} not counting the frame)`);
    // A page either declares a scale and prints it, or declares none and says «بلا مقياس» on its face. Zero is a
    // statement, not a missing value: a table a workshop must not measure on has to say so out loud.
    const saysNoScale = T.some((x) => x.t.includes('بلا مقياس'));
    if (printed === 0) {
      fail(saysNoScale, 'the page declares no scale but does not say «بلا مقياس»');
    } else fail(STANDARD_SCALES.includes(printed as never), `scale 1:${printed} is off the ladder`);
    fail(Math.abs(upmAttr - upm) <= 0.001, `the page declares ${upmAttr} units per mm and its own box is ${upm}`);
    // Every number printed on the paper, and how many of them a fitter cannot set a tape to. A workshop measures in
    // half millimetres; a number like 361.3 comes from a rounding step that exposed an arithmetic quarter, and it was
    // found once by hand in one table - counting it here means the next patch cannot reintroduce it silently.
    let numTotal = 0, numOdd = 0;
    for (const t of T) for (const tok of t.t.replace(/[\u2066-\u2069\u200e\u200f]/g, '').split(/[^\d.]+/)) {
      if (!/^\d+(\.\d+)?$/.test(tok)) continue;
      const v = Number(tok);
      if (!Number.isFinite(v) || v < 1) continue;
      numTotal += 1;
      const f = Math.round((v % 1) * 100) / 100;
      if (f !== 0 && f !== 0.5) numOdd += 1;
    }
    // A decimal point printed as the ARABIC separator «٫» (U+066B) reads as a different number to a fitter holding a
    // tape: «2٫5» is not «2.5». Every decimal the sheet prints is checked for the character, not for how it looks in a
    // screenshot, and the page is named so it can be opened and read.
    for (const t of T) {
      const arabicSep = /[\u0660-\u0669\d][\u066B\u066C][\u0660-\u0669\d]/.exec(t.t);
      if (arabicSep) fail(false, `«${arabicSep[0]}» uses the Arabic decimal separator (U+066B) instead of a Latin dot`);
    }
    const titleOk = T.some((t) => t.fs >= 5.5 && t.y1 <= 34 && t.t.length >= 4);
    fail(titleOk, 'no page title');
    // The owner's reference is the printed FONT SIZE, not the ink's bounding box: a letter with no ascender measures
    // shorter than its type size, and a rule that reads the ink box calls a 1.7 mm label unreadable. The ink height is
    // kept beside it as a second reading, so a disagreement between the two shows up instead of hiding.
    // `minText` is the em size, kept as information; the limit is on the INK the reader's eye gets.
    const minText = Math.min(...T.map((t) => t.fs));
    // A full stop is ink 0.15 mm tall and says nothing about whether the page can be read: the floor is on WORDS.
    const wordy = T.filter((t) => /[\p{L}\p{N}]{2,}/u.test(t.t));
    // The ink is the PRINTED ink: the word's dark rows in the page raster, not the font's metric box. The metric reading
    // was taken on a canvas that had fallen back to another face, and it reported 3.75 mm for a word of «مم» that the
    // paper carries far shorter. The metric value is kept beside it, so the two can be compared on every page.
    const inks = wordy.map((t) => (t as { inkPx?: number | null }).inkPx).filter((v): v is number => typeof v === 'number');
    // An ink reading that came back null (no glyph box) falls back to the text's own box, which is TALLER than the ink:
    // a page measured that way passes more easily than it should, so the page says so instead of hiding it.
    const inkFallback = inks.length === 0;
    const minInk = inkFallback ? Math.min(...wordy.map((t) => t.y1 - t.y0)) : Math.min(...inks);
    // Which word carries the smallest ink, not only how small it is: a number nobody can trace to a word sends the next
    // reader hunting the whole page, and a size with no word beside it is a measurement without a subject.
    const withInk = wordy.filter((t): t is typeof t & { inkPx: number } => typeof (t as { inkPx?: number | null }).inkPx === 'number');
    wordyTotal += wordy.length; wordyUnread += wordy.length - withInk.length;
    for (const t of T) if (t.t.includes('مم')) mmTexts.push({ id: pg.id, t: t.t, fs: t.fs, ink: (t as { inkPx?: number | null }).inkPx ?? null });
    const minInkWord = inkFallback
      ? (wordy.slice().sort((a, b) => (a.y1 - a.y0) - (b.y1 - b.y0))[0]?.t ?? '')
      : (withInk.slice().sort((a, b) => a.inkPx - b.inkPx)[0]?.t ?? '');
    // The detail page is the sheet the workshop measures a cabinet from: its text floor is higher than a table cell.
    const inkFloor = pg.kind === 'detail' ? LIMITS.detailInkMm : LIMITS.textMinMm;
    fail(minInk >= inkFloor - 0.005, `smallest ink ${minInk.toFixed(2)} mm (needs ${inkFloor})`);
    // The workshop reads these with a tape: a dimension number carries a higher floor than a table cell.
    const dims = T.filter((t) => /^[\d٠-٩][\d.,٠-٩]{1,}\s*(مم)?$/.test(t.t));
    const dimInks = dims.map((t) => (t as { inkPx?: number | null }).inkPx).filter((v): v is number => typeof v === 'number');
    const minDimInk = dimInks.length ? Math.min(...dimInks) : null;
    if (minDimInk !== null && DRAWING_KINDS.has(pg.kind)) fail(minDimInk >= LIMITS.dimensionInkMm - 0.005, `dimension ink ${minDimInk.toFixed(2)} mm (needs ${LIMITS.dimensionInkMm})`);
    const nums = T.filter((t) => /^[\d.,\s]+مم$/.test(t.t));
    const minNum = nums.length ? Math.min(...nums.map((t) => t.fs)) : null;
    fail(minNum === null || minNum >= LIMITS.numberMinMm - 0.005, `smallest number ${minNum === null ? '-' : minNum.toFixed(2)} mm (needs ${LIMITS.numberMinMm})`);
    fail(fill >= LIMITS.fillMin, `paper ${(fill * 100).toFixed(1)}% covered (needs ${LIMITS.fillMin * 100})`);
    // What the eye calls "filling the sheet": the drawing's own box against the paper's width, title and footer out.
    const body = (m as { body?: { x0: number; y0: number; x1: number; y1: number } | null }).body;
    const pageCoverage = body ? ((body.x1 - body.x0) / wMm) * 100 : 0;
    // The rule is the SCALE, not the coverage: the biggest standard scale that fits the sheet with its margins. A page
    // printed at that scale is right even when the drawing leaves white paper - a 1:50 plan of a small room cannot
    // fill an A4 and shrinking the page to force it would be the bug, not the cure.
    const rawW = body ? (body.x1 - body.x0) * (printed || 1) : 0;
    const rawH = body ? (body.y1 - body.y0) * (printed || 1) : 0;
    // The printable box: side margins, the header band, the footer band, and the bottom margin - each counted once.
    // `sheet.ts:532` - the page's own bands, read from the code that lays the page out: head 150 and foot 170 in tenths
    // of a millimetre (15 mm and 17 mm), pad = marginMm. The gate used 34 and 22, which made its printable box 16 mm
    // shorter than the box `fitPage` fits into: a gate stricter than the app reports a bigger drawing as impossible.
    const HEADER_MM = 15, FOOTER_MM = 17;
    const availW = wMm - LIMITS.marginMm * 2;
    const availH = hMm - HEADER_MM - FOOTER_MM - LIMITS.marginMm;
    // The SAME page under the acceptance gate's definition, so two gates can be compared: its longest side against
    // the printable box's longest side. `pageCoverage` above is the width alone against the full paper. Two numbers,
    // two formulas, printed side by side - a comparison between gates that each define the word differently is not
    // a comparison at all.
    const coverLong = body ? (Math.max(body.x1 - body.x0, body.y1 - body.y0) / Math.max(availW, availH)) * 100 : 0;
    const ladder = [...STANDARD_SCALES].filter((x) => x > 0).sort((a, b) => a - b);
    const biggest = rawW > 0 ? ladder.find((sc) => rawW / sc <= availW && rawH / sc <= availH) : undefined;
    // The one thing that must never happen: the drawing's own box running past the printable area. Everything else
    // about the scale is a preference; this is a page with ink where the paper ends.
    const HEADER = HEADER_MM, FOOTER = FOOTER_MM;
    const overflow = body ? {
      left: body.x0 < LIMITS.marginMm - 0.05,
      right: body.x1 > wMm - LIMITS.marginMm + 0.05,
      top: body.y0 < HEADER - 0.05,
      bottom: body.y1 > hMm - FOOTER + 0.05,
    } : null;
    const overflows = overflow ? Object.entries(overflow).filter(([, v]) => v).map(([k]) => k) : [];
    const largestFitting = biggest !== undefined && printed > 0 ? biggest === printed : null;
    if (DRAWING_KINDS.has(pg.kind)) {
      fail(overflows.length === 0, `the drawing runs past the printable box on: ${overflows.join(', ')} (assumed box: ${LIMITS.marginMm} mm margins, ${HEADER} mm header, ${FOOTER} mm footer)`);
      // Coverage is information, not a defect. A page carrying one small cabinet SHOULD look mostly empty - filling it
      // would be the fault - so the 75% line is gone. It is not replaced by a verdict here: the gate's own ladder model
      // does not reproduce `fitPage`'s choice (three attempts at the same box gave 34, 14 and 3 pages "one step too
      // small", each a different answer), and a verdict from a model that disagrees with the code that prints the page
      // is a measurement of the gate, not of the paper. The scale the page declares is printed below beside the box it
      // came from, and the largest scale a page can take is decided inside `fitPage`.
      void largestFitting;
    }
    // Two numbers on top of each other is a page nobody can measure from, whatever their size.
    const dimsAll = T.filter((t) => /^[\d٠-٩][\d.,٠-٩]{1,}\s*(مم)?$/.test(t.t));
    // A number on the scale bar is not a dimension, and counting the two together made «zero overlaps» a target no
    // drawing could reach for a reason that has nothing to do with the drawing: every page carried one pair of bar
    // labels on top of each other (the bar was drawn 5.7 mm instead of 57, so «0», «100», «200» printed at 2.85 mm
    // apart). The bar is its own defect with its own cause; a workshop measuring from the drawing needs the two
    // separated, so the gate reports them apart and only the dimension pair is called what it is.
    const isBarLabel = (t: { y0: number }) => t.y0 > hMm - (LIMITS.marginMm + 40);
    let overlaps = 0;
    let barOverlaps = 0;
    const overlapPairs: string[] = [];
    const barPairs: string[] = [];
    for (let i = 0; i < dimsAll.length; i++) for (let j = i + 1; j < dimsAll.length; j++) {
      const a = dimsAll[i]!, b = dimsAll[j]!;
      const w = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
      const h = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
      if (w > 0 && h > 0 && w * h > 1) {
        if (isBarLabel(a) && isBarLabel(b)) { barOverlaps += 1; if (barPairs.length < 3) barPairs.push(`${a.t}×${b.t} ${(w * h).toFixed(1)}mm²`); }
        else { overlaps += 1; if (overlapPairs.length < 3) overlapPairs.push(`${a.t}×${b.t} ${(w * h).toFixed(1)}mm²`); }
      }
    }
    if (DRAWING_KINDS.has(pg.kind)) {
      fail(overlaps <= LIMITS.dimOverlapMm2, `${overlaps} dimension numbers overlap (${overlapPairs.join('; ')})`);
      fail(barOverlaps <= LIMITS.dimOverlapMm2, `${barOverlaps} scale-bar labels overlap (${barPairs.join('; ')})`);
    }
    // The notes column of an elevation: readable size and lines that do not sit on each other.
    if (pg.kind === 'wall') {
      const notes = T.filter((t) => !/^[\d٠-٩][\d.,٠-٩\s]*مم?$/.test(t.t) && t.fs < 5.5 && !/^1:\s*[\d.]+$/.test(t.t) && !/^[\d٠-٩]+$/.test(t.t));
      const nInks = notes.map((t) => (t as { inkPx?: number | null }).inkPx).filter((v): v is number => typeof v === 'number');
      if (nInks.length) fail(Math.min(...nInks) >= LIMITS.noteInkMm - 0.005, `notes ink ${Math.min(...nInks).toFixed(2)} mm (needs ${LIMITS.noteInkMm})`);
      // Two lines only collide if they share a column. Comparing every y on the page reported 0.5 mm on eight
      // elevations whose pairs were a dimension chain at x=94 and a note at x=47: the same height, different columns,
      // nothing printed on anything. A column is a run of lines sharing a left edge, and the gap is measured inside it.
      const cols: Array<Array<(typeof notes)[number]>> = [];
      for (const t of [...notes].sort((a, b) => a.x0 - b.x0)) {
        const col = cols.find((c) => Math.abs(c[0]!.x0 - t.x0) <= 5);
        if (col) col.push(t); else cols.push([t]);
      }
      let minGap = Infinity;
      let pair: [number, number] | null = null;
      for (const c of cols) {
        const ys = [...new Set(c.map((t) => Math.round(t.y0 * 2) / 2))].sort((a, b) => a - b);
        for (let i = 1; i < ys.length; i++) {
          const d = ys[i]! - ys[i - 1]!;
          if (d < minGap) { minGap = d; pair = [ys[i - 1]!, ys[i]!]; }
        }
      }
      if (isFinite(minGap)) fail(minGap >= LIMITS.noteLineMm, `notes lines ${minGap.toFixed(1)} mm apart${pair ? ` (y ${pair[0]}/${pair[1]})` : ''} (needs ${LIMITS.noteLineMm})`);
    }
    // A word with a Latin letter inside Arabic, or a number glued into a word: the shapes a broken bidi run makes.
    const garbled = T.filter((t) => {
      for (const tok of t.t.split(/\s+/)) {
        if (/[\u0600-\u06FF][A-Za-z]|[A-Za-z][\u0600-\u06FF]/.test(tok)) return true;
        if (/[\u0600-\u06FF][\d]|[\d][\u0600-\u06FF]/.test(tok)) return true;
        const w = tok.replace(/[\u060C\u061F«»:.,()]/g, '');
        if (/^[\u0600-\u06FF]{3,}$/.test(w) && !VOCAB.has(w)) return true;
      }
      return false;
    });
    // Reported, not failed: the app composes names («علوي فوق الحوض») that no word list holds, so a vocabulary check
    // cries wolf 59 times. The list is printed for a human, and a text that is wrong in MEANING («منش أشر شراء») cannot
    // be caught by measuring at all - it needs the writer's own word list.
    if (garbled.length) garbledAll.push(`${pg.id}: ${garbled.slice(0, 2).map((t) => t.t.slice(0, 20)).join(' | ')}`);
    // printed = drawn: the face's own width and height labels against the face's paper size
    let drawnErr: number | null = null;
    const face = m.marks['detail-face'];
    if (face && nums.length) {
      const fw = face.x1 - face.x0, fh = face.y1 - face.y0;
      const below = nums.filter((t) => t.y0 >= face.y1 && (t.x0 + t.x1) / 2 >= face.x0 - 5 && (t.x0 + t.x1) / 2 <= face.x1 + 5);
      const left = nums.filter((t) => t.x1 <= face.x0 && (t.y0 + t.y1) / 2 >= face.y0 && (t.y0 + t.y1) / 2 <= face.y1);
      const errs: number[] = [];
      if (below.length) errs.push(Math.abs(digits(below.sort((a, b) => a.y0 - b.y0)[0]!.t) - fw * printed));
      if (left.length) errs.push(Math.abs(digits(left.sort((a, b) => b.x1 - a.x1)[0]!.t) - fh * printed));
      drawnErr = errs.length ? Math.max(...errs) : null;
    }
    fail(drawnErr === null || drawnErr <= LIMITS.printedDrawnMm, `printed != drawn by ${drawnErr === null ? '-' : drawnErr.toFixed(2)} mm`);
    // item 13: the scale the page declares against the scale it is printed at, measured on the page's own bar.
    // The bar is the workshop's ruler: its «0» and «500» labels sit under the ticks, so the distance between their
    // centres is the drawn 500 mm. A page whose bar disagrees with its printed scale is a page that measures wrong.
    const footerNums = T.filter((x) => /^[\d٠-٩]+$/.test(x.t) && x.y0 > hMm - 30)
      .map((x) => ({ v: digits(x.t), c: (x.x0 + x.x1) / 2 })).sort((a, b) => a.v - b.v);
    const scaleText = T.find((x) => /1:\s*[\d.]+/.test(x.t));
    let barErr: number | null = null;
    if (scaleText && printed > 0) {
      const declared = Number(/1:\s*([\d.]+)/.exec(scaleText.t)![1]);
      if (Math.abs(declared - printed) > 0.01) problems.push(`the footer prints 1:${declared} and the page declares 1:${printed}`);
      const zero = footerNums.find((x) => x.v === 0);
      const top = footerNums[footerNums.length - 1];
      if (zero && top && top.v > 0) {
        const drawn = Math.abs(top.c - zero.c);
        barErr = Math.abs(drawn - top.v / printed);
        if (barErr > LIMITS.printedDrawnMm) problems.push(`the bar draws ${drawn.toFixed(2)} mm for ${top.v} mm at 1:${printed}; the scale says ${(top.v / printed).toFixed(2)} mm`);
      }
    }
    // a callout stands 8 mm off the thing it names
    let noteClear: number | null = null;
    const sec = m.marks['detail-section'];
    const note = T.find((t) => t.t.includes('زجاج') && !t.t.includes('×'));
    if (sec && note) {
      const dx = Math.max(sec.x0 - note.x1, note.x0 - sec.x1, 0);
      const dy = Math.max(sec.y0 - note.y1, note.y0 - sec.y1, 0);
      noteClear = Math.hypot(dx, dy);
      const edge = Math.min(note.x0, note.y0, wMm - note.x1, hMm - note.y1);
      if (noteClear < LIMITS.labelClearMm - 0.05) problems.push(`glass label ${noteClear.toFixed(2)} mm from the section (needs ${LIMITS.labelClearMm})`);
      if (edge < LIMITS.labelClearMm - 0.05) problems.push(`glass label ${edge.toFixed(2)} mm from the paper edge`);
    }
    out.push({ id: pg.id, kind: pg.kind, title: pg.title, numTotal, numOdd, wMm, hMm, printed, margin, fill, titleOk, minText, minNum, noteClear, drawnErr, barErr, inked: m.inked, minInk, minInkWord, inkFallback, minDimInk, coverage: pageCoverage, coverLong, rawW, rawH, availW, availH, biggest: biggest ?? null, largestFitting, problems });
  }
  await browser.close();
  writeFileSync(`${SHOTS}/report.json`, JSON.stringify(out, null, 1));
  const kinds: Record<string, Measured[]> = {};
  for (const r of out) (kinds[r.kind] ??= []).push(r);
  for (const [k, v] of Object.entries(kinds).sort()) {
    const f = v.map((r) => r.fill);
    console.log(`${k.padEnd(9)} n=${String(v.length).padStart(3)} fill min ${(Math.min(...f) * 100).toFixed(1)}% med ${(f.sort((a, b) => a - b)[Math.floor(f.length / 2)]! * 100).toFixed(1)}%  tightest ${Math.min(...v.map((r) => r.margin)).toFixed(2)} mm  scales ${[...new Set(v.map((r) => r.printed))].sort((a, b) => a - b).join(',')}`);
  }
  const notes = out.filter((r) => r.noteClear !== null);
  if (notes.length) console.log(`glass label: ${notes.length} pages, tightest ${Math.min(...notes.map((r) => r.noteClear!)).toFixed(2)} mm`);
  if (process.env.MM_SWEEP) for (const r of mmTexts.filter((x) => x.id.includes('user-kitchen-4100x3600'))) console.log(`مم | ${r.id} | fs ${r.fs.toFixed(2)} mm | ink ${r.ink === null ? 'NULL' : r.ink.toFixed(2)} | «${r.t}»`);
  const noInk = out.filter((r) => r.inkFallback);
  console.log(`words measured for ink: ${wordyTotal - wordyUnread}/${wordyTotal} · unread (no dark pixel inside the word's own box): ${wordyUnread}`);
  console.log(`smallest ink on any page: ${Math.min(...out.map((r) => r.minInk)).toFixed(2)} mm on ${(() => { const r = out.slice().sort((a, b) => a.minInk - b.minInk)[0]!; return r.id + ' «' + r.minInkWord + '»'; })()}`);
  console.log(`ink readings: ${out.length - noInk.length}/${out.length} pages measured on real glyph ink · ${noInk.length} measured on the text's own box instead: ${noInk.map((r) => r.id).slice(0, 8).join(', ') || 'none'}`);
  console.log(`titles ${out.filter((r) => r.titleOk).length}/${out.length} | smallest font on any page ${Math.min(...out.map((r) => r.minText)).toFixed(2)} mm (ink ${Math.min(...out.map((r) => r.minInk)).toFixed(2)} mm) | smallest detail text ${Math.min(...out.filter((r) => r.kind === 'detail').map((r) => r.minText)).toFixed(2)} mm | smallest number ${Math.min(...out.filter((r) => r.minNum !== null).map((r) => r.minNum!)).toFixed(2)} mm | printed!=drawn max ${Math.max(...out.filter((r) => r.drawnErr !== null).map((r) => r.drawnErr!)).toFixed(2)} mm`);
  // A known item is named here, with its reason, and printed on its own line: the site's deploy runs this gate, and one
  // accepted defect on a TEST fixture stopped the whole site from publishing. It is not deleted - it is moved out of the
  // blocking list by name, so a second page with the same fault still fails and this one still says what it is.
  const KNOWN: Array<{ id: string; match: string; why: string }> = [
    {
      id: 'wall__grey-matt-w1', match: 'notes lines',
      why: 'the grey-matt fixture\'s wall 1 prints two notes lines 2.0 mm apart; a fixture fault, accepted until the fixture is redrawn (owner, 31 Dec)',
    },
  ];
  const known: string[] = [];
  for (const r of out) {
    const k = KNOWN.find((x) => x.id === r.id);
    if (!k) continue;
    const hit = r.problems.filter((p) => p.includes(k.match));
    if (!hit.length) continue;
    r.problems = r.problems.filter((p) => !p.includes(k.match));
    known.push(`${r.id}: ${hit.join('; ')} — ${k.why}`);
  }
  const bad = out.filter((r) => r.problems.length);
  const dimPages = out.filter((r) => r.minDimInk !== null && DRAWING_KINDS.has(r.kind));
  for (const k of [...DRAWING_KINDS]) {
    const rows = dimPages.filter((r) => r.kind === k);
    if (rows.length) console.log(`dimension ink ${k.padEnd(8)} n=${String(rows.length).padStart(3)} min ${Math.min(...rows.map((r) => r.minDimInk!)).toFixed(2)} mm`);
  }
  for (const k of [...DRAWING_KINDS]) {
    const rows = out.filter((r) => r.kind === k);
    if (rows.length) console.log(`coverage ${k.padEnd(8)} n=${String(rows.length).padStart(3)} min ${Math.min(...rows.map((r) => r.coverage)).toFixed(1)}% scales ${[...new Set(rows.map((r) => r.printed))].sort((a, b) => a - b).join(',')}`);
  }
  const projPages = out.filter((r) => r.id.includes('user-kitchen-4100x3600')).length;
  const cov = (k: string): string => { const rows = out.filter((r) => r.kind === k); return rows.length ? `${Math.min(...rows.map((r) => r.coverage)).toFixed(0)}%` : '-'; };
  const covL = (k: string): string => { const rows = out.filter((r) => r.kind === k); return rows.length ? `${Math.min(...rows.map((r) => r.coverLong)).toFixed(0)}%` : '-'; };
  const allCovL = out.filter((r) => DRAWING_KINDS.has(r.kind)).map((r) => r.coverLong).sort((a, b) => a - b);
  const medL = allCovL.length ? allCovL[Math.floor(allCovL.length / 2)]! : 0;
  const dimOver = out.reduce((n, r) => n + r.problems.filter((x) => x.includes('dimension numbers overlap')).length, 0);
  const barOver = out.reduce((n, r) => n + r.problems.filter((x) => x.includes('scale-bar labels overlap')).length, 0);
  const gar = garbledAll.length;
  // Named for what it is: the smallest ink on a wall page, not the notes column. A field called `notesInk` that reports
  // the scale bar's numbers sends the next reader to the wrong block of the drawing.
  const noteInks = out.filter((r) => r.kind === 'wall').map((r) => r.minInk);
  // The perspective page is not built here: it is a capture of the live 3D canvas (`paperFrameFor` in the app), and this
  // gate has no app. Every count in this run is one page short of the sheet the owner exports.
  console.log(`ورق: pages=${projPages} (+1 perspective page the app exports and this gate cannot build)`);
  console.log(`ورق: pages=${projPages} · assertions=${assertions} · failures=${out.filter((r) => r.problems.length).length} · coverage(plan/el/table)=${cov('plan')}/${cov('wall')}/${cov('doors')} · dimOverlap=${dimOver} · barLabelOverlap=${barOver} · minInkWall=${noteInks.length ? Math.min(...noteInks).toFixed(2) : '-'} · garbled=${gar}`);
  { const d = doorSums(); console.log(`door schedule: ${d.units} unit rows · rows that do not add up to their opening (to 0.5 mm): ${d.bad} · worst ${d.worst} mm · rows whose opening is itself on a half mm: ${d.halfOpening} · side-by-side rows held against the cabinet width: ${d.wChecked}, off: ${d.wBad}, worst ${d.wWorst} mm · drawer/flap stacks (not a width row): ${d.stacks}`); }
  console.log(`numbers printed (all fixtures): ${out.reduce((a, r) => a + r.numTotal, 0)} · not a multiple of 0.5 mm: ${out.reduce((a, r) => a + r.numOdd, 0)} · by kind: ${[...new Set(out.map((r) => r.kind))].map((k) => `${k}=${out.filter((r) => r.kind === k).reduce((a, r) => a + r.numOdd, 0)}`).filter((x) => !x.endsWith('=0')).join(' ') || 'none'}`);
  console.log(`coverLong (longest side ÷ printable box's longest side, the acceptance gate's definition): plan/el/detail=${covL('plan')}/${covL('wall')}/${covL('detail')} · drawing pages n=${allCovL.length} min=${allCovL[0]?.toFixed(1)}% median=${medL.toFixed(1)}% max=${allCovL.at(-1)?.toFixed(1)}% · ≥75%: ${allCovL.filter((v) => v >= 75).length}`);
  if (garbledAll.length) console.log(`garbled (report only, ${garbledAll.length} pages): ${garbledAll.slice(0, 3).join(' · ')}`);
  console.log(`UNMEASURED: the perspective page (the 3D camera renders it at export time; it is not built here)`);
  if (droppedLines.length) {
    // A page that asks the canvas to draw its header line and does not come out of `fitPage` with that request still
    // on it prints without a header. Counted as a failing assertion, not a note.
    console.log(`header lines lost in fitPage: ${droppedLines.length} - ${droppedLines.slice(0, 4).join(', ')}`);
    assertions += droppedLines.length;
    bad.push({ id: droppedLines[0]!, kind: 'preflight', title: '', numTotal: 0, numOdd: 0, wMm: 0, hMm: 0, printed: 0,
      margin: 0, fill: 0, titleOk: true, minText: 0, minNum: null, noteClear: null, drawnErr: null, barErr: null, inked: 0,
      minInk: 99, minInkWord: '', inkFallback: false, minDimInk: null, coverage: 0, coverLong: 0, rawW: 0, rawH: 0,
      availW: 0, availH: 0, biggest: null, largestFitting: null,
      problems: [`the header line request did not survive fitPage on ${droppedLines.length} page(s)`] });
  }
  console.log(`pages ${out.length} (all fixtures) | assertions ${assertions}`);
  if (known.length) for (const k of known) console.log(`KNOWN (accepted, not blocking): ${k}`);
  console.log(`FAILURES ${bad.length} of ${out.length}`);
  for (const r of bad.slice(0, 20)) console.log(' ', r.id, '|', r.problems.join('; '));
  if (bad.length) process.exit(1);
}

await main();
