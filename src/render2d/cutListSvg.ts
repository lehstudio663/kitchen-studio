import { cutRows, ALU_SECTION, MIN_SASH_W, STANDARD_BAR_MM, type CutPiece } from '../core/aluminium';
import { fmtMm } from '../core/format';
import { frontsOf } from '../core/fronts2';
import { cornerFronts } from '../core/fronts';
import { applianceKindOf } from '../core/applianceNames';
import { isSinkUnit } from '../core/baseDetails';
import type { Project } from '../core/types';
import { DESIGN_ONLY_AR } from '../core/takeoff';

/**
 * The cut list, as its own sheet page.
 *
 * It stood under the elevation for one build, and it cost the drawing a scale step: 44 rows of bars under a 4.1 m
 * wall pushed the whole sheet from 1:50 to 1:75, and a workshop measures on the drawing. A workshop table is read at
 * the bench, not through a window; the elevation is measured on. So the pieces get a page of their own and the
 * drawing keeps its size.
 *
 * Every row comes from `cutRows()`, the same function the drawing uses to lay the sash out, so the table and the
 * elevation cannot disagree about how wide a leaf is or how long a bar is cut. What changed in build 190: every front
 * in the kitchen is on it (corner legs, the sink unit, free units), a bar is cut square at 90° because that is how his
 * workshop joints, a solid front's infill is «بانل» and not «زجاج», a filler too narrow to be a sash is left out
 * entirely, and each section carries its own count, length and bar total.
 */
export interface CutListOptions {
  /** The date printed in the title block. Left out, today; a test passes a fixed date. */
  date?: Date;
  /** A heading over the whole page, printed by the caller that knows the project's name. */
  title?: string;
  /** The trade length of one bar, mm. An assumption the page states, never a cut order. */
  barMm?: number;
}

export type Row = ReturnType<typeof cutRows>[number] & { leaves: number; totalMm: number };

/** One section of the page: all the uprights, all the rails, or all the infills. */
export interface CutSection {
  piece: CutPiece;
  rows: Row[];
  /** How many pieces this section holds, all sizes counted. */
  pieces: number;
  /** Their length added up, mm. */
  totalMm: number;
  /** Bars of the trade length that this section needs, at least, before any offcut is reused. */
  bars: number;
}

const SECTION_TITLE: Record<CutPiece, string> = {
  'قائمة': 'القوائم — طول الضلفة كامل',
  'عارضة': 'العوارض — بين القائمتين، قص ٩٠°',
  'زجاج': 'الزجاج — مقاس الربع، مش الفتحة',
  'بانل': 'البانل — مقاس الربع، مش الفتحة',
};

/**
 * Every front in the kitchen, one row per SIZE.
 *
 * A kitchen of thirty fronts has a hundred and seventy pieces and only a handful of different sizes, so a row per
 * leaf is a list nobody orders from: a workshop orders «18 قائمة 614» and cuts them together. Identical pieces are
 * counted, and a last column says how many leaves need that size — which is what a mistake in the drawing shows up
 * as, one leaf's worth of bars that do not add up.
 */
export function cutListRows(p: Project): Row[] {
  const bySize = new Map<string, Row>();
  const take = (fr: { width: number; height: number; face?: string }, label: string): void => {
    // A solid front's infill is «بانل»; only a glass front carries «زجاج».
    const face = fr.face === 'glass' ? 'glass' : 'panel';
    for (const r of cutRows(fr.width, fr.height, label, ALU_SECTION, face)) {
      const key = `${r.bar}|${r.lengthMm}|${r.widthMm ?? ''}|${r.endCut}`;
      const had = bySize.get(key);
      if (had) {
        had.count += r.count;
        had.leaves += 1;
        had.totalMm = had.count * had.lengthMm;
      } else {
        bySize.set(key, { ...r, leaves: 1, totalMm: r.count * r.lengthMm });
      }
    }
  };
  for (const u of p.units) {
    // A spacer is a solid piece, not a cabinet: it carries no fronts and no bars.
    if (u.panel) continue;
    if (u.shape === 'corner') {
      // The L corner's two legs are leaves of their own, hinged together on one corner unit.
      for (const fr of cornerFronts(u)) take(fr, `${u.name} · ضلفة ${fr.side}`);
      continue;
    }
    // A fridge or a washing machine is a space, not a cabinet: it has no aluminium front to cut. A sink unit is a
    // cabinet with two doors under a fixed strip, so it is in.
    if (!isSinkUnit(u) && applianceKindOf(u)) continue;
    frontsOf(u).forEach((fr, i) => take(fr, `${fr.kind === 'drawer' ? 'درج' : 'ضلفة'} ${i + 1} · ${u.name}`));
  }
  return [...bySize.values()].sort((a, b) => a.bar.localeCompare(b.bar) || b.lengthMm - a.lengthMm);
}

/** The rows grouped into the three sections a workshop reads, each with its own count, length and bars. */
export function cutListSections(p: Project, barMm = STANDARD_BAR_MM): CutSection[] {
  const order: CutPiece[] = ['قائمة', 'عارضة', 'زجاج', 'بانل'];
  const all = cutListRows(p);
  return order
    .map((piece) => {
      const rows = all.filter((r) => r.bar === piece);
      const pieces = rows.reduce((n, r) => n + r.count, 0);
      const totalMm = rows.reduce((n, r) => n + r.totalMm, 0);
      return { piece, rows, pieces, totalMm, bars: barMm > 0 ? Math.ceil(totalMm / barMm) : 0 };
    })
    .filter((s) => s.rows.length > 0);
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');

export function cutListSvg(p: Project, opt: CutListOptions = {}): string {
  const barMm = opt.barMm ?? STANDARD_BAR_MM;
  const sections = cutListSections(p, barMm);
  const today = opt.date ?? new Date();
  const stamp = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  // A3 landscape, printed at 420 mm wide: the table is not a scaled drawing, so it is laid out in page millimetres
  // and the whole sheet fits one page with room to write on it.
  const head = 300;
  const width = 3000;
  const COLS = 3;
  const blockW = width / COLS;
  const cell = (block: number, fx: number, yy: number, str: string, size = 44, weight = 400, fill = '#24303a') =>
    `<text x="${(block * blockW + blockW * fx).toFixed(1)}" y="${yy.toFixed(1)}" text-anchor="middle" direction="rtl" font-size="${size}" font-weight="${weight}" fill="${fill}">${esc(str)}</text>`;

  // Lay the page out first. Two columns, two sections in each: 59 sizes stacked in one column ran to 512 mm and
  // printed on no sheet at all. The row height is what is left after the headings and the totals, so the page fits
  // one A3 whatever the kitchen holds.
  const A3_UNITS = Math.floor((297 / 420) * width); // the page's own height at 420 mm wide
  const colW = (width - 36) / 2;
  const colX = [12, 12 + colW + 12];
  const perColumn = Math.ceil(sections.length / 2) || 1;
  const columns: CutSection[][] = [sections.slice(0, perColumn), sections.slice(perColumn)];
  const vertical = Math.max(
    ...columns.map((col) => col.reduce((n, sec) => n + sec.rows.length, 0)),
    1,
  );
  const colOverhead = (col: CutSection[]): number => col.length * (60 + 40 + 96);
  const fixed = 300 + 170 + Math.max(...columns.map(colOverhead));
  const rowH = Math.max(34, Math.min(92, Math.floor((A3_UNITS - fixed) / vertical)));
  const rowFont = Math.max(26, Math.min(44, Math.floor(rowH * 0.62)));
  const blocks: string[] = [];
  const totals: Array<{ piece: CutPiece; pieces: number; totalMm: number; bars: number }> = [];
  columns.forEach((col, ci) => {
    let y = 300;
    for (const sec of col) {
      const x0 = colX[ci]!;
      const at = (fx: number): number => x0 + colW * fx;
      blocks.push(`<text x="${(x0 + colW - 10).toFixed(1)}" y="${(y + 44).toFixed(1)}" text-anchor="end" direction="rtl" font-size="${Math.min(52, rowFont + 8)}" font-weight="700" fill="#24303a">${esc(SECTION_TITLE[sec.piece])}</text>`);
      y += 60;
      const heads = ['البار', 'العرض × الطول', 'العدد', 'الزاوية', 'عدد الضلفات'];
      const hx = [0.92, 0.68, 0.47, 0.29, 0.11];
      heads.forEach((h, k) => blocks.push(`<text x="${at(hx[k]!).toFixed(1)}" y="${(y + 34).toFixed(1)}" text-anchor="middle" direction="rtl" font-size="${rowFont - 2}" font-weight="700" fill="#3b4652">${esc(h)}</text>`));
      y += 40;
      const top = y;
      sec.rows.forEach((r, i) => {
        const yy = top + (i + 1) * rowH - rowH * 0.28;
        const size = r.widthMm ? `${fmtMm(r.widthMm)} × ${fmtMm(r.lengthMm)}` : fmtMm(r.lengthMm);
        const put = (fx: number, str: string): void => {
          blocks.push(`<text x="${at(fx).toFixed(1)}" y="${yy.toFixed(1)}" text-anchor="middle" direction="rtl" font-size="${rowFont}" fill="#24303a">${esc(str)}</text>`);
        };
        put(hx[0]!, r.bar);
        put(hx[1]!, size);
        put(hx[2]!, String(r.count));
        put(hx[3]!, r.endCut);
        put(hx[4]!, String(r.leaves));
      });
      y = top + sec.rows.length * rowH;
      blocks.push(`<rect x="${(x0).toFixed(1)}" y="${(y - 26).toFixed(1)}" width="${colW.toFixed(1)}" height="${Math.max(60, rowH)}" fill="#eef2f5" stroke="#7c8794" stroke-width="3"/>`);
      blocks.push(`<text x="${(x0 + colW - 12).toFixed(1)}" y="${(y + Math.max(60, rowH) * 0.62).toFixed(1)}" text-anchor="end" direction="rtl" font-size="${Math.min(46, rowFont + 4)}" font-weight="700" fill="#24303a">مجموع ${esc(sec.piece)}: ${sec.pieces} قطعة · ${fmtMm(sec.totalMm)} مم${barMm > 0 ? ` · ${sec.bars} بار` : ''}</text>`);
      y += Math.max(60, rowH) + 40;
      totals.push({ piece: sec.piece, pieces: sec.pieces, totalMm: sec.totalMm, bars: sec.bars });
    }
  });

  const out: string[] = [];
  const height = A3_UNITS;
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="420mm" height="${(420 * height / width).toFixed(1)}mm" data-kind="cut-list-page" font-family="Cairo, 'Noto Naskh Arabic', 'DejaVu Sans', sans-serif">`);
  out.push(`<rect x="0" y="0" width="${width}" height="${height}" fill="#ffffff"/>`);
  out.push(cell(0, 0.5 * COLS, 82, opt.title ?? 'قايمة قطع البارات', 78, 700));
  out.push(cell(0, 0.5 * COLS, 148, `${p.name} · ${stamp} · البار ${fmtMm(ALU_SECTION.bar)} مم · العمق ${fmtMm(ALU_SECTION.depth)} مم · الربع ${fmtMm(ALU_SECTION.rebate)} مم`, 42, 400, '#3b4652'));
  out.push(cell(0, 0.5 * COLS, 212, DESIGN_ONLY_AR, 50, 700, '#B4552A'));
  if (!sections.length) {
    out.push(cell(0, 0.5 * COLS, head + 80, `مفيش ضلفات على المشروع ده (أقل عرض ضلفة ${fmtMm(MIN_SASH_W)} مم)`, 60, 400, '#6b7280'));
    out.push('</svg>');
    return out.join('');
  }
  out.push(...blocks);
  // The whole kitchen, in one line: how many pieces, how much bar, how many bars to buy.
  const pieces = totals.reduce((n, t) => n + t.pieces, 0);
  const totalMm = totals.reduce((n, t) => n + t.totalMm, 0);
  const bars = totals.reduce((n, t) => n + t.bars, 0);
  const footY = height - 60;
  out.push(`<rect x="12" y="${(footY - 76).toFixed(1)}" width="${width - 24}" height="112" fill="#24303a"/>`);
  out.push(`<text x="${width - 40}" y="${(footY - 4).toFixed(1)}" text-anchor="end" direction="rtl" font-size="52" font-weight="700" fill="#ffffff">الإجمالي: ${pieces} قطعة · ${fmtMm(totalMm)} مم${barMm > 0 ? ` · ${bars} بار بطول ${fmtMm(barMm)} مم (فرض، مش أمر شراء)` : ''}</text>`);
  out.push('</svg>');
  return out.join('');
}
