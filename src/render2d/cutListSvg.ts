import { cutRows, ALU_SECTION } from '../core/aluminium';
import { fmtMm } from '../core/format';
import { frontsOf } from '../core/fronts2';
import { wallFrames } from '../core/room';
import { applianceKindOf } from '../core/applianceNames';
import type { Project } from '../core/types';
import { DESIGN_ONLY_AR } from '../core/takeoff';

/**
 * The cut list, as its own sheet page.
 *
 * It stood under the elevation for one build, and it cost the drawing a scale step: 44 rows of bars under a 4.1 m
 * wall pushed the whole sheet from 1:50 to 1:75, and a workshop measures on the drawing. A workshop table is read at
 * the bench, not through a window; the elevation is measured on. So the bars get a page of their own and the drawing
 * keeps its size.
 *
 * Every row comes from `cutRows()`, the same function the drawing uses to lay the sash out, so the table and the
 * elevation cannot disagree about how wide a leaf is or how long a bar is cut.
 */
export interface CutListOptions {
  /** The date printed in the title block. Left out, today; a test passes a fixed date. */
  date?: Date;
  /** A heading over the whole page, printed by the caller that knows the project's name. */
  title?: string;
}

type Row = ReturnType<typeof cutRows>[number] & { leaves: number };

/**
 * Every piece in the kitchen, one row per SIZE.
 *
 * A kitchen of thirty fronts has a hundred and seventy pieces and only a handful of different sizes, so a row per
 * leaf is a list nobody orders from: a workshop orders «18 قائمة 614» and cuts them together. Identical pieces are
 * counted, and the last column says how many leaves need that size — which is what a mistake in the drawing shows up
 * as, one leaf's worth of bars that do not add up.
 */
export function cutListRows(p: Project): Row[] {
  const bySize = new Map<string, Row>();
  for (const f of wallFrames(p.room)) {
    for (const u of p.units) {
      if (u.shape !== 'straight' || u.wall !== f.index || u.width < 1) continue;
      if (applianceKindOf(u)) continue;
      const fronts = frontsOf(u);
      fronts.forEach((fr, i) => {
        if (fr.kind === 'panel') return;
        const label = `${fr.kind === 'drawer' ? 'درج' : 'ضلفة'} ${i + 1} · ${u.name}`;
        for (const r of cutRows(fr.width, fr.height, label, ALU_SECTION)) {
          const key = `${r.bar}|${r.lengthMm}|${r.widthMm ?? ''}|${r.endCut}`;
          const had = bySize.get(key);
          if (had) {
            had.count += r.count;
            had.leaves += 1;
          } else {
            bySize.set(key, { ...r, leaves: 1 });
          }
        }
      });
    }
  }
  return [...bySize.values()].sort((a, b) => a.bar.localeCompare(b.bar) || b.lengthMm - a.lengthMm);
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');

export function cutListSvg(p: Project, opt: CutListOptions = {}): string {
  const rows = cutListRows(p);
  const today = opt.date ?? new Date();
  const stamp = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  // A3 landscape, printed at 420 mm wide: the table is not a scaled drawing, so it is laid out in page millimetres
  // and the whole sheet fits one page with room to write on it.
  const rowH = 92;
  // Room for the mark under the title line: the page is a design takeoff, and the page itself has to say so.
  const head = 380;
  const width = 3000;
  const COLS = 3;
  const perCol = Math.max(1, Math.ceil(rows.length / COLS));
  const height = head + perCol * rowH + 140;
  const blockW = width / COLS;
  const cell = (block: number, fx: number, yy: number, str: string, size = 44, weight = 400, fill = '#24303a') =>
    `<text x="${(block * blockW + blockW * fx).toFixed(1)}" y="${yy.toFixed(1)}" text-anchor="middle" direction="rtl" font-size="${size}" font-weight="${weight}" fill="${fill}">${esc(str)}</text>`;
  const out: string[] = [];
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="420mm" height="${(420 * height / width).toFixed(1)}mm" data-kind="cut-list-page" font-family="Cairo, 'Noto Naskh Arabic', 'DejaVu Sans', sans-serif">`);
  out.push(`<rect x="0" y="0" width="${width}" height="${height}" fill="#ffffff"/>`);
  out.push(cell(0, 0.5 * COLS, 96, opt.title ?? 'قايمة قطع البارات', 84, 700));
  out.push(cell(0, 0.5 * COLS, 168, `${p.name} · ${stamp} · البار ${fmtMm(ALU_SECTION.bar)} مم · العمق ${fmtMm(ALU_SECTION.depth)} مم · الربع ${fmtMm(ALU_SECTION.rebate)} مم`, 42, 400, '#3b4652'));
  out.push(cell(0, 0.5 * COLS, 248, DESIGN_ONLY_AR, 52, 700, '#B4552A'));
  if (!rows.length) {
    out.push(cell(0, 0.5 * COLS, head + 80, 'مفيش ضلفات على المشروع ده', 60, 400, '#6b7280'));
    out.push('</svg>');
    return out.join('');
  }
  // Width first, then height: that is the order a pane is written in the trade, and the order the values are in.
  const heads = ['البار', 'العرض × الطول', 'العدد', 'الزاوية', 'عدد الضلفات'];
  const fx = [0.93, 0.70, 0.50, 0.33, 0.13];
  out.push(`<rect x="12" y="${head - 74}" width="${width - 24}" height="${perCol * rowH + 46}" fill="#f6f1e7" stroke="#928878" stroke-width="4"/>`);
  for (let b = 1; b < COLS; b += 1) out.push(`<line x1="${(b * blockW).toFixed(1)}" y1="${head - 74}" x2="${(b * blockW).toFixed(1)}" y2="${head - 74 + perCol * rowH + 46}" stroke="#928878" stroke-width="3"/>`);
  rows.forEach((r, i) => {
    const block = Math.floor(i / perCol);
    const row = i % perCol;
    const yy = head + row * rowH;
    if (row === 0) heads.forEach((h, k) => out.push(cell(block, fx[k]!, yy - 26, h, 46, 700)));
    const size = r.widthMm ? `${fmtMm(r.widthMm)} × ${fmtMm(r.lengthMm)}` : fmtMm(r.lengthMm);
    out.push(cell(block, fx[0]!, yy + 40, r.bar));
    out.push(cell(block, fx[1]!, yy + 40, size));
    out.push(cell(block, fx[2]!, yy + 40, String(r.count)));
    out.push(cell(block, fx[3]!, yy + 40, r.endCut));
    out.push(cell(block, fx[4]!, yy + 40, String(r.leaves)));
  });
  out.push('</svg>');
  return out.join('');
}
