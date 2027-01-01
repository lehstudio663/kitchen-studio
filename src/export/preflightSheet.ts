import { bidi } from '../core/format';
import { preflight, ruleTitle, type RuleResult, type RuleStatus } from '../core/preflight';
import type { Project } from '../core/types';

/**
 * «زر صدّر على أي حال بيطبع التقرير مع الـPDF كصفحة أولى — عشان لو عبده صدّر بالتحذيرات تبقى مكتوبة.»
 *
 * The report is a page of the sheet, not a screen that scrolls away: a kitchen exported with a failed rule carries the
 * list of what failed, on the paper, in front of whoever cuts it. Every rule is printed with its own number, its
 * verdict and its reason, including the ones that failed because the model has no field for them yet.
 */

/**
 * The page's own unit: 0.05 mm of paper, the same unit the other tables are laid out in.
 *
 * `data-scale="10"` is what a table declares - ten units to the millimetre - and the fit prints it at 1:2, so one unit
 * of this file is five hundredths of a millimetre on the sheet. Laying the report out in that unit is what lets its
 * rows be sized in the SAME millimetres the text floor is enforced in: the floor lifts every word to 3.36 mm of em, and
 * a row measured for anything smaller is a row the words overflow. That is exactly what happened - the notes were
 * written for a 14-unit line, the floor lifted them to 23.6, and every row on the page printed its text over the row
 * below it (owner, 31 Dec: «النص بيطلع برّه الصندوق»).
 */
const W = 5480;
const H = 3160;
/**
 * The paper's clear edge, in this file's units: 200 units = 10 mm.
 *
 * It was 160 (8 mm), the gate's own number, and a page whose last rows ran past the foot printed them at 4.00 mm from
 * the edge (`preflight__user-kitchen-3000x2400 | content ink 4.00 mm from the edge (needs 8)`, CI, 31 Dec). A margin
 * set exactly on the limit is a margin the first rasterised millimetre takes below it, so the pad carries 2 mm of its
 * own: a page that keeps its ink inside PAD keeps it inside the rule with room to be measured.
 */
const PAD = 200;
/** The word floor the sheet enforces, in this file's units: 3.36 mm of em at 0.05 mm per unit. */
const WORD = 60;
const LINE = 78;
/** The verdict column on the right: the page reads right to left. */
const VERDICT_W = 620;
/**
 * Every verdict a rule can carry, and the word the paper prints for it.
 *
 * Typed `Record<RuleStatus, ...>` on purpose: the table used to be `Record<string, ...>` and `COLOURS[r.status] ??
 * COLOURS.pass` turned a status nobody had drawn — «محتاج اختيار», rule 4's own verdict — into a green «تمام». A
 * decision the designer had not made printed as one he had. Now a status added to the model is a compile error here,
 * and a status that arrives at runtime and is not in this table prints «غير معروف» in the refusal's red, never green.
 */
type Verdict = { ink: string; bg: string; word: string };
const VERDICTS: Record<RuleStatus, Verdict> = {
  pass: { ink: '#15803d', bg: '#eef7ee', word: 'تمام' },
  warn: { ink: '#b45309', bg: '#fffbeb', word: 'تحذير' },
  // Neutral, and neither green nor red: «محتاج اختيار» is not a defect, it is a decision the designer still owes the
  // sheet. Blue reads as «do this» on the same page where red reads as «this is wrong».
  need: { ink: '#1d4ed8', bg: '#eef3fd', word: 'محتاج اختيار' },
  nodata: { ink: '#6b7280', bg: '#f4f4f5', word: 'مش متاح' },
  fail: { ink: '#b91c1c', bg: '#fdecec', word: 'يمنع' },
};
/** A status this page has never been taught is not a pass: it prints «غير معروف», in the refusal's own red. */
const UNKNOWN_VERDICT: Verdict = { ink: '#b91c1c', bg: '#fdecec', word: 'غير معروف' };
/** The verdict for a status, including the ones this page does not know. Exported so a test can ask it directly. */
export const verdictOf = (status: string): Verdict =>
  (VERDICTS as Record<string, Verdict | undefined>)[status] ?? UNKNOWN_VERDICT;
/** The five counters the report prints, and whether they account for every rule. */
export function verdictCounts(results: RuleResult[]): { pass: number; warn: number; need: number; nodata: number; fail: number; sum: number; total: number; complete: boolean } {
  const n = (s: RuleStatus): number => results.filter((r) => r.status === s).length;
  const pass = n('pass'), warn = n('warn'), need = n('need'), nodata = n('nodata'), fail = n('fail');
  const sum = pass + warn + need + nodata + fail;
  return { pass, warn, need, nodata, fail, sum, total: results.length, complete: sum === results.length };
}

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * How wide a run of this face is, in this file's units - the FALLBACK, for the places with no canvas to measure with.
 *
 * It is deliberately generous: an advance per character that is wider than the face really is, so a line laid out with
 * it has gaps rather than overlaps. It is never used where the sheet is actually drawn - the export runs in a browser
 * and measures every run with `canvas.measureText` - so what it costs is a little air on the test pages, and what it
 * buys is that no two runs can ever be printed on top of each other by a renderer that lays text out differently.
 *
 * Nothing is stretched to fit: no `textLength`, no `lengthAdjust`. That pair was tried twice and both times it printed
 * wrong on the paper - squeezing the glyphs took «صفحة» from 2.286 mm of ink to 1.40 mm, under the owner's 2.00 mm floor,
 * and the app's PDF path ignored the attribute entirely and collapsed the words into each other (31 Dec).
 */
/**
 * The width of a run: MEASURED where the sheet is drawn, estimated only where there is no canvas.
 *
 * The export runs in the browser, so the sheet that reaches the PDF is laid out with the real advance of every run in
 * the real face. Node (the tests and the gate) has no canvas: it lays the line out with a deliberately generous
 * estimate, which leaves gaps rather than overlaps. Nothing is ever stretched to fit - no `textLength`, no
 * `lengthAdjust` - because both were measured on paper and both printed wrong.
 */
const measuredWidths = new Map<string, number>();
function runWidth(s: string, size: number): { w: number; exact: boolean } {
  const key = `${size}|${s}`;
  const hit = measuredWidths.get(key);
  if (hit !== undefined) return { w: hit, exact: true };
  if (typeof document !== 'undefined') {
    try {
      const ctx = document.createElement('canvas').getContext('2d');
      if (ctx) {
        ctx.font = `${size}px Cairo, 'Noto Naskh Arabic', 'DejaVu Sans', sans-serif`;
        const w = ctx.measureText(s).width;
        if (Number.isFinite(w) && w > 0) { measuredWidths.set(key, w); return { w, exact: true }; }
      }
    } catch { /* no canvas: the estimate below lays the line out */ }
  }
  return { w: textW(s, size), exact: false };
}

const textW = (s: string, size = WORD): number => {
  let w = 0;
  for (const ch of s) {
    if (ch === ' ') w += 0.30 * size;
    else if (/[0-9\u0660-\u0669]/.test(ch)) w += 0.62 * size;
    else if (/[\u0600-\u06FF]/.test(ch)) w += 0.68 * size;
    else w += 0.58 * size;
  }
  return w;
};

/**
 * Break a long line into as many lines as it needs: a message cut off is a message not printed.
 *
 * The row grows to hold what this returns - the old one wrapped to two lines and kept a fixed 36-unit row, so the
 * third line landed on the next rule and the second line landed on the first.
 */
function wrap(text: string, width: number, size = WORD): string[] {
  const words = text.split(/\s+/).filter((w) => w.length > 0);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (textW(next, size) > width && line) { lines.push(line); line = w; }
    else line = next;
  }
  if (line) lines.push(line);
  return lines.length ? lines : [''];
}

/**
 * The report as PAGES. One page while the rules fit, and a second page when they do not: the list used to be drawn
 * past the foot of a fixed-height sheet, so the rules that did not fit were not printed at all and the ones that
 * half-fitted printed their ink on the paper's edge (CI, 31 Dec: `content ink 4.00 mm from the edge (needs 8)`).
 *
 * A rule that does not fit is a rule a workshop does not read, and «زر صدّر على أي حال» exists precisely so the failed
 * rules reach the paper. So the rows are measured first, and what does not fit continues on the next page with the same
 * header.
 */
export function preflightPages(p: Project, results: RuleResult[] = preflight(p), date = new Date(), overridden: number[] = []): string[] {
  const counts = verdictCounts(results);
  const noteW = W - PAD * 2 - VERDICT_W - 60;
  const rows = results.map((r) => {
    const c = verdictOf(r.status);
    const body = r.messageAr ? `${r.titleAr} — ${r.messageAr}` : r.titleAr;
    const lines = wrap(body, noteW);
    // The row is as tall as the words in it. A fixed row height with a floor-lifted face is the fault this replaces.
    return { r, c, lines, rowH: lines.length * LINE + 30 };
  });
  // The rules that were overridden, in words, at the head of the report. The page mark carries only the numbers —
  // it has the header band's left zone, 37 mm of paper, and the rules' own titles do not fit there at any size a bench
  // can read (measured: the longest title on three rules ran 237 mm across a 297 mm page). This page has the width, and
  // it is the page whose whole subject is the rules, so the paper says what was overridden here and flags it there.
  // The rule's own title here; its message — the unit names and the 300 mm — is already printed on the rule's row
  // further down this page, so repeating it in the block would print the same sentence twice.
  const overrideLines = overridden.flatMap((n) => wrap(`⚠ متجاوز: ${n} — ${ruleTitle(n)}`, noteW));
  const top = PAD + 230 + (overrideLines.length ? overrideLines.length * LINE + 30 : 0);
  const bottom = H - PAD;
  const pages: Array<typeof rows> = [];
  let page: typeof rows = [];
  let y = top;
  for (const row of rows) {
    if (page.length > 0 && y + row.rowH > bottom) { pages.push(page); page = []; y = top; }
    page.push(row);
    y += row.rowH + 12;
  }
  pages.push(page);
  const title = 'تقرير الفحص قبل التصدير';
  // The subtitle is one `<text>` per field, each at an explicit `x`, each drawn at its NATURAL width.
  //
  // Three versions of this line were printed and measured, and each one taught the same lesson from a different side:
  //  - one plain run: the digits swapped places in the bidi algorithm;
  //  - a `<text>` per field with `textLength` + `lengthAdjust`: no swap, but the glyphs were squeezed - «صفحة» fell from
  //    2.286 mm of ink to 1.40 mm, under the owner's 2.00 mm floor - and the app's own PDF path ignored the attribute
  //    and printed the words on top of each other («قاعدةصفحة»);
  //  - this: every number pinned in its own bidi isolate, every field its own `<text>` at an explicit x. The layout is
  //    arithmetic done here, not a decision handed to the renderer, and nothing is stretched.
  const SUB_FS = 48;
  const L = '\u2066', P = '\u2069';
  const pin = (v: string | number): string => `${L}${v}${P}`;
  // The project and the date are NOT repeated here. Every page already carries them in its header line (rule 16), and
  // on this page they printed twice in one band, in two date formats: «Kitchen · 2027-01-01» at the right and
  // «Kitchen · 01/01/2027» underneath it - two dates for one day on a workshop sheet. The block says what THIS page
  // is: the verdicts, the counts, and which report page it is. The identification is the header line's job, on all
  // sixty-four pages, once. (Owner, 1 Jan: «مفيش حاجة اسمها الاسم يتكرر مرتين بتنسيقين تاريخ».)
  // Five counters, one per verdict, and a rule the page cannot classify is counted too — the line has to account for
  // every rule, or the sheet says «twenty-six rules» over a list that printed fewer.
  const subFields: string[] = [
    `${pin(counts.pass)} تمام`,
    `${pin(counts.warn)} تحذير`,
    `${pin(counts.need)} محتاج اختيار`,
    `${pin(counts.nodata)} مش متاح`,
    `${pin(counts.fail)} يمنع التصدير`,
  ];
  if (!counts.complete) subFields.push(`${pin(counts.total - counts.sum)} غير معروف`);
  return pages.map((rowsOnPage, index) => {
    const out: string[] = [];
    out.push(`<rect x="0" y="0" width="${W}" height="${H}" fill="#ffffff"/>`);
    out.push(`<text x="${W - PAD}" y="${PAD + 70}" text-anchor="end" font-size="88" font-weight="700" font-family="Cairo, 'Noto Naskh Arabic', 'DejaVu Sans', sans-serif" fill="#111">${esc(title)}</text>`);
    // The line is NOT SVG text any more. It is drawn by the canvas that rasterises this page (see `data-line`).
    //
    // Three printed attempts showed that a `<text>` here is laid out by an engine other than the one that measured it:
    // the page is rasterised as an isolated image, which cannot see the document's fonts, so the arithmetic done here
    // and the glyphs printed on the paper were two different layouts, and the paper came back with «قاعدة» on «24» and
    // the project name on the date. `measureText` and `fillText` on the context that paints the page cannot disagree,
    // so the canvas does the whole line: the gap before each run, the run's own advance, and its x, all in the same
    // engine that puts ink on the page.
    const fields = pages.length > 1 ? [...subFields, `صفحة ${pin(index + 1)} من ${pin(pages.length)}`] : subFields;
    const runs: { t: string; c: string; g: number }[] = [];
    fields.forEach((field, k) => {
      if (k > 0) { runs.push({ t: '·', c: '#888', g: 0.42 }); runs.push({ t: field, c: '#444', g: 0.3 }); }
      else runs.push({ t: field, c: '#444', g: 0 });
    });
    const lineJson = encodeURIComponent(JSON.stringify({ fs: SUB_FS, y: PAD + 150, right: W - PAD, runs }));
    overrideLines.forEach((ln, i) => {
      out.push(`<text x="${W - PAD}" y="${(PAD + 200 + WORD * 0.72 + i * LINE).toFixed(1)}" text-anchor="end" font-size="${WORD}" font-family="Cairo, 'Noto Naskh Arabic', 'DejaVu Sans', sans-serif" fill="#B4552A" data-kind="override-report">${esc(bidi(ln))}</text>`);
    });
    let y = top;
    for (const { r, c, lines, rowH } of rowsOnPage) {
      out.push(`<rect x="${PAD}" y="${y}" width="${W - PAD * 2}" height="${rowH}" rx="10" fill="${c.bg}" stroke="${c.ink}" stroke-width="3"/>`);
      // The number and the verdict on the right, the title and the reason to their left, every line inside its row.
      out.push(`<text x="${W - PAD - 24}" y="${(y + 34 + (lines.length - 1) * LINE / 2 + WORD * 0.36).toFixed(1)}" text-anchor="end" font-size="64" font-weight="700" font-family="Cairo, 'Noto Naskh Arabic', 'DejaVu Sans', sans-serif" fill="${c.ink}">${r.rule}. ${esc(c.word)}</text>`);
      lines.forEach((ln, i) => {
        out.push(`<text x="${W - PAD - VERDICT_W - 40}" y="${(y + 34 + WORD * 0.72 + i * LINE).toFixed(1)}" text-anchor="end" font-size="${WORD}" font-family="Cairo, 'Noto Naskh Arabic', 'DejaVu Sans', sans-serif" fill="#222" data-kind="report-note">${esc(bidi(ln))}</text>`);
      });
      y += rowH + 12;
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${(W / 20).toFixed(1)}mm" height="${(H / 20).toFixed(1)}mm" data-no-scale="1" data-scale="10" data-line="${lineJson}">${out.join('')}</svg>`;
  });
}

/**
 * The report's first page. The export and the gate take `preflightPages`; this stays for the callers that print the
 * report as one page and for the tests that read its words.
 */
export function preflightSvg(p: Project, results: RuleResult[] = preflight(p), date = new Date()): string {
  return preflightPages(p, results, date)[0]!;
}
