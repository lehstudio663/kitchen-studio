import { cutRows, ALU_SECTION, CUT_END_SQUARE, DEFAULT_FRAME_JOINT, MIN_SASH_W, STANDARD_BAR_MM, type CutPiece } from '../core/aluminium';
import { bidi, fmtMm } from '../core/format';
import { frontsAreDrawn, frontsOf } from '../core/fronts2';
import { cornerFronts } from '../core/fronts';

import { isSinkUnit } from '../core/baseDetails';
import { GLASS_MM } from '../core/glassFront';
import { PANEL_T } from './unitDetailSvg';
import type { Project, Unit } from '../core/types';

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

export type Row = ReturnType<typeof cutRows>[number] & {
  leaves: number;
  totalMm: number;
  /** Every unit this size belongs to. Identical sizes are one row — a workshop orders «18 قائمة 736» — and the row
   *  has to say WHERE those pieces go, or the bench holds a count it cannot place. */
  units: string[];
};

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
  'عارضة': 'العوارض',
  'زجاج': 'الزجاج — مقاس الربع، مش الفتحة',
  'بانل': 'البانل — مقاس الربع، مش الفتحة',
  'بروفايل': 'البروفايل المدمج — بعرض الضلفة كامل',
};

/**
 * The rail section's heading, from the same setting the rows are cut to.
 *
 * It was typed — «العوارض — بين القائمتين، قص ٩٠°» — and stayed that way after the rows became mitred: the heading of
 * page 19 said 90° over rows that said ٤٥° and were the leaf's full width, so the first line the fitter reads
 * contradicted every line under it. A heading that describes a cut is generated from the cut.
 */
function sectionTitle(piece: CutPiece, joint: 'mitre45' | 'butt90'): string {
  if (piece !== 'عارضة') return SECTION_TITLE[piece];
  return joint === 'mitre45'
    ? 'العوارض — بعرض الضلفة كامل (long point to long point)، قص ٤٥°'
    : 'العوارض — بين القائمتين، قص ٩٠°';
}

/**
 * Every front in the kitchen, one row per SIZE.
 *
 * A kitchen of thirty fronts has a hundred and seventy pieces and only a handful of different sizes, so a row per
 * leaf is a list nobody orders from: a workshop orders «18 قائمة 614» and cuts them together. Identical pieces are
 * counted, and a last column says how many leaves need that size — which is what a mistake in the drawing shows up
 * as, one leaf's worth of bars that do not add up.
 */
export function cutListRows(p: Project): Row[] {
  // The project says how its sash corners are cut; the list cuts the rail to that joint, not to a constant.
  const joint = p.settings?.frameJoint ?? DEFAULT_FRAME_JOINT;
  // The pane's clearance is per edge, and the bead is a profile of its own unless the frame has a groove: both come off
  // the project, and both change what is on the list.
  const clearance = Math.max(0, p.settings?.glassClearancePerEdgeMm ?? 2);
  const bead = p.settings?.glassRetention ?? 'none';
  const bySize = new Map<string, Row>();
  const take = (fr: { width: number; height: number; face?: string; kind?: string }, label: string, u: Unit): void => {
    const unit = u.name;
    // A solid front's infill is «بانل»; only a glass front carries «زجاج».
    const face = fr.face === 'glass' ? 'glass' : 'panel';
    // A FIXED panel is a board, not a door: the 200 mm strip beside a sink has no uprights and no rails, and cutting
    // it as a framed leaf put two uprights, two rails and an infill on the sheet for a piece that is one board.
    // That is what «قائمة 200 ×2» and «عارضة 716 ×2» were: phantom pieces from a strip nobody hinges.
    // The board's or the pane's thickness travels with the row: it is the shop's own number, so it comes off the unit.
    const thick = face === 'glass' ? (u.glassThickness ?? GLASS_MM) : (u.panelThickness ?? PANEL_T);
    const rows = fr.kind === 'panel'
      ? [{ label, bar: 'بانل' as CutPiece, lengthMm: Math.round(fr.height), widthMm: Math.round(fr.width), thicknessMm: thick, count: 1, endCut: CUT_END_SQUARE }]
      : cutRows(fr.width, fr.height, label, ALU_SECTION, face, thick, joint, clearance, bead);
    for (const r of rows) {
      const key = `${r.bar}|${r.lengthMm}|${r.widthMm ?? ''}|${r.endCut}|${r.thicknessMm ?? ''}`;
      const had = bySize.get(key);
      if (had) {
        had.count += r.count;
        had.leaves += 1;
        had.totalMm = had.count * had.lengthMm;
        if (!had.units.includes(unit)) had.units.push(unit);
      } else {
        bySize.set(key, { ...r, leaves: 1, totalMm: r.count * r.lengthMm, units: [unit] });
      }
    }
  };
  for (const u of p.units) {
    // A spacer is a solid piece, not a cabinet: it carries no fronts and no bars.
    if (u.panel) continue;
    if (u.shape === 'corner') {
      // The L corner's two legs are leaves of their own, hinged together on one corner unit.
      for (const fr of cornerFronts(u)) take(fr, `${u.name} · ضلفة ${fr.side}`, u);
      // The corner's leaves carry the integrated profile like every other leaf, and the sheet has to cut it: this
      // `continue` used to jump the profile block below, so five profiles were drawn in the 3D and never appeared on
      // the sheet the workshop cuts from — four bars short of the drawing.
      if (u.handleStyle === 'integrated') {
        for (const fr of cornerFronts(u)) {
          const w = Math.round(fr.width);
          const key = `بروفايل|${w}||${CUT_END_SQUARE}`;
          const had = bySize.get(key);
          if (had) { had.count += 1; had.leaves += 1; had.totalMm = had.count * had.lengthMm; }
          else bySize.set(key, { label: `بروفايل مدمج · ${u.name}`, bar: 'بروفايل', lengthMm: w, count: 1, endCut: CUT_END_SQUARE, leaves: 1, totalMm: w, units: [u.name] });
        }
      }
      continue;
    }
    // A fridge or a washing machine is a space, not a cabinet: it has no aluminium front to cut. A sink unit is a
    // cabinet with two doors under a fixed strip, so it is in.
    //
    // The test is the unit's CATEGORY, not its name. Reading the name skipped any cabinet whose name happened to read
    // as an appliance — «قاعدة تحت الشباك», «علوي قلاب» — and left three units with doors on the drawing and no rows
    // on the sheet. A cabinet is cut whatever it is called; an appliance is skipped whatever it is called.
    if (u.category === 'appliance' && !isSinkUnit(u)) continue;
    // An open bay has no leaf to cut. The 3D and the sheet both read this one answer.
    if (!frontsAreDrawn(u)) continue;
    // A fixed panel is not leaf 1 of anything: it is the strip that never opens, and the sheet names it that way.
    frontsOf(u).forEach((fr, i) => take(fr, `${fr.kind === 'drawer' ? 'درج' : fr.kind === 'panel' ? 'وش ثابت' : 'ضلفة'} ${i + 1} · ${u.name}`, u));
    // The integrated profile is cut to the leaf's own width, one per leaf: it runs the whole way across, so its
    // length IS the leaf width and a workshop cuts it from the same number it cuts the bars from.
    if (u.handleStyle === 'integrated') {
      for (const fr of frontsOf(u)) {
        if (fr.kind === 'panel') continue;
        const w = Math.round(fr.width);
        const key = `بروفايل|${w}||${CUT_END_SQUARE}`;
        const had = bySize.get(key);
        if (had) { had.count += 1; had.leaves += 1; had.totalMm = had.count * had.lengthMm; }
        else bySize.set(key, { label: `بروفايل مدمج · ${u.name}`, bar: 'بروفايل', lengthMm: w, count: 1, endCut: CUT_END_SQUARE, leaves: 1, totalMm: w, units: [u.name] });
      }
    }
  }
  return [...bySize.values()].sort((a, b) => a.bar.localeCompare(b.bar) || b.lengthMm - a.lengthMm);
}

/** The rows grouped into the three sections a workshop reads, each with its own count, length and bars. */
export function cutListSections(p: Project, barMm = STANDARD_BAR_MM): CutSection[] {
  const order: CutPiece[] = ['قائمة', 'عارضة', 'زجاج', 'بانل', 'بروفايل'];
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

/**
 * One page per section.
 *
 * Stacking four sections on one A3 made a page nobody can read at the bench: 59 sizes in two columns, headings on top
 * of rows and a total cut off the bottom. A section per page is what a workshop actually wants anyway: it cuts all
 * the uprights, then all the rails, and it only carries the page it is working from.
 */
export function cutListPages(p: Project, opt: CutListOptions = {}): string[] {
  // The head of the list states how the frames are joined, and whether the bead is counted: both read off the project,
  // printed where they are read.
  const joint = p.settings?.frameJoint ?? DEFAULT_FRAME_JOINT;
  const bead = p.settings?.glassRetention ?? 'none';
  // His stock length when he has chosen one, the trade length when he has not — and the list says which of the two it
  // printed, because a bar length is a purchase order.
  const chosenBar = Number.isFinite(p.settings?.barMm) && (p.settings?.barMm as number) > 0 ? (p.settings?.barMm as number) : undefined;
  const barMm = opt.barMm ?? chosenBar ?? STANDARD_BAR_MM;
  const barAssumed = opt.barMm === undefined && chosenBar === undefined;
  const sections = cutListSections(p, barMm);
  const today = opt.date ?? new Date();
  const width = 3000;
  const rowH = 92;
  const head = 520;
  const foot = 200;
  const COLS = 3;
  const blockW = width / COLS;
  const cell = (block: number, fx: number, yy: number, str: string, size = 44, weight = 400, fill = '#24303a') =>
    `<text x="${(block * blockW + blockW * fx).toFixed(1)}" y="${yy.toFixed(1)}" text-anchor="middle" direction="rtl" font-size="${size}" font-weight="${weight}" fill="${fill}">${esc(str)}</text>`;
  const totals = sections.reduce((acc, s) => ({
    pieces: acc.pieces + s.pieces,
    totalMm: acc.totalMm + s.totalMm,
    bars: acc.bars + s.bars,
  }), { pieces: 0, totalMm: 0, bars: 0 });

  if (!sections.length) {
    const height = head + foot;
    return [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="420mm" height="${(420 * height / width).toFixed(1)}mm" data-no-scale="1" data-kind="cut-list-page" font-family="Cairo, 'Noto Naskh Arabic', 'DejaVu Sans', sans-serif">`
      + `<rect x="0" y="0" width="${width}" height="${height}" fill="#ffffff"/>`
      + cell(0, 0.5 * COLS, 96, opt.title ?? 'قايمة قطع البارات', 84, 700)
      + cell(0, 0.5 * COLS, head + 80, `مفيش ضلفات على المشروع ده (أقل عرض ضلفة ${fmtMm(MIN_SASH_W)} مم)`, 60, 400, '#6b7280')
      + '</svg>'];
  }

  return sections.map((sec, si) => {
    const perCol = Math.max(1, Math.ceil(sec.rows.length / COLS));
    const tableH = 76 + perCol * rowH;
    const height = head + tableH + foot;
    const out: string[] = [];
    out.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="420mm" height="${(420 * height / width).toFixed(1)}mm" data-no-scale="1" data-kind="cut-list-page" font-family="Cairo, 'Noto Naskh Arabic', 'DejaVu Sans', sans-serif">`);
    out.push(`<rect x="0" y="0" width="${width}" height="${height}" fill="#ffffff"/>`);
    out.push(cell(0, 0.5 * COLS, 90, `${opt.title ?? 'قايمة قطع البارات'} — ${sectionTitle(sec.piece, joint)}`, 76, 700));
    out.push(cell(0, 0.5 * COLS, 160, bidi(`البار ${fmtMm(ALU_SECTION.bar)} مم · العمق ${fmtMm(ALU_SECTION.depth)} مم · الربع ${fmtMm(ALU_SECTION.rebate)} مم · صفحة ${si + 1} من ${sections.length}`), 40, 400, '#3b4652'));
    // «Whatever you use, write it at the top of the list so nobody has to guess» (the committee, 1 Jan): how the frames
    // are joined and how a length is measured, both read off the project's own settings, never a constant.
    out.push(cell(0, 0.5 * COLS, 306, bidi(`تجميع الإطارات: ${joint === 'mitre45' ? '٤٥° mitre' : '٩٠° connector'} · الأطوال من الطرف للطرف (long point to long point)`), 40, 700, '#24303a'));
    out.push(cell(0, 0.5 * COLS, 366, bidi(`الحشو: محسوب بخلوص ${fmtMm(p.settings?.glassClearancePerEdgeMm ?? 2)} مم لكل حافة — راجع خلوص ورشتك`), 40, 400, '#3b4652'));
    // A profile the list does not carry is a profile the workshop has to know about before it cuts: the line says it is
    // missing, not that it is zero.
    out.push(cell(0, 0.5 * COLS, 414, bidi(bead === 'none'
      ? 'التلبيسة: غير محسوبة — لو نظامك بتلبيسة كبس فعّل احتجاز الزجاج بتلبيسة في الإعدادات'
      : `التلبيسة: محسوبة من فتحة الحشو (${fmtMm(p.settings?.glassClearancePerEdgeMm ?? 2)} مم خلوص) — راجع خط جلوس القطاع عند مورّدك`), 40, 400, bead === 'none' ? '#B4552A' : '#3b4652'));
    const heads = ['البار', 'العرض × الطول', 'العدد', 'الزاوية', 'الضلف'];
    const fx = [0.91, 0.70, 0.51, 0.32, 0.12];
    // The first row starts clear of the header line: at 40 the header sat on top of it.
    const top = head + 70;
    // Headers at a size the block can hold: «عدد الضلفات» at 44 ran into «الزاوية» and the row read as one word.
    heads.forEach((h, k) => out.push(cell(0, fx[k]!, top - 50, h, 30, 700, '#3b4652')));
    sec.rows.forEach((r, i) => {
      const block = Math.floor(i / perCol);
      const row = i % perCol;
      const yy = top + row * rowH;
      if (block > 0 && row === 0) heads.forEach((h, k) => out.push(cell(block, fx[k]!, top - 50, h, 30, 700, '#3b4652')));
      // The thickness rides in the size cell, in front of the size: «6 مم · 846 × 495». A sixth column in a five-column
      // block would squeeze «العرض × الطول» off its own header, and the shop needs the number more than the column.
      // A pane's size carries the clearance it was cut under: it is the difference between the number on the list and
      // the opening he measures, and a fitter who does not see it cuts to the opening.
      const size = [r.thicknessMm ? `${fmtMm(r.thicknessMm)} مم` : '', r.widthMm ? `${fmtMm(r.widthMm)} × ${fmtMm(r.lengthMm)}` : fmtMm(r.lengthMm), r.clearanceMm ? `خلوص ${fmtMm(r.clearanceMm)} مم لكل حافة` : '']
        .filter((x) => x.length > 0).join(' · ');
      out.push(cell(block, fx[0]!, yy, r.bar));
      out.push(cell(block, fx[1]!, yy, size));
      out.push(cell(block, fx[2]!, yy, String(r.count)));
      out.push(cell(block, fx[3]!, yy, r.endCut));
      out.push(cell(block, fx[4]!, yy, String(r.leaves)));
      // Where these pieces go, in a line of its own: a count with no place is a number the bench cannot use.
      const where = r.units.length > 3 ? `${r.units.slice(0, 3).join(' · ')} +${r.units.length - 3}` : r.units.join(' · ');
      out.push(cell(block, fx[1]!, yy + 32, where, 24, 400, '#3b4652'));
    });
    const tableBottom = top + perCol * rowH;
    out.push(`<rect x="12" y="${(head - 10).toFixed(1)}" width="${width - 24}" height="${(tableH - 10).toFixed(1)}" fill="none" stroke="#928878" stroke-width="3"/>`);
    for (let b = 1; b < COLS; b += 1) {
      out.push(`<line x1="${(b * blockW).toFixed(1)}" y1="${head - 10}" x2="${(b * blockW).toFixed(1)}" y2="${tableBottom}" stroke="#928878" stroke-width="2"/>`);
    }
    const subY = tableBottom + 34;
    out.push(`<text x="${width - 40}" y="${subY.toFixed(1)}" text-anchor="start" direction="rtl" font-size="50" font-weight="700" fill="#24303a">مجموع ${esc(sec.piece)}: ${sec.pieces} قطعة · ${fmtMm(sec.totalMm)} مم${barMm > 0 ? ` · ${sec.bars} بار بطول ${fmtMm(barMm)} مم` : ''}</text>`);
    const footY = height - 60;
    out.push(`<rect x="12" y="${(footY - 76).toFixed(1)}" width="${width - 24}" height="104" fill="#24303a"/>`);
    out.push(`<text x="${width - 40}" y="${(footY - 6).toFixed(1)}" text-anchor="start" direction="rtl" font-size="46" font-weight="700" fill="#ffffff">إجمالي المطبخ: ${totals.pieces} قطعة · ${fmtMm(totals.totalMm)} مم${barMm > 0 ? ` · ${totals.bars} بار${barAssumed ? ` (فرض ${fmtMm(barMm)} مم، مش أمر شراء)` : ` بطول ${fmtMm(barMm)} مم`}` : ''}</text>`);
    out.push('</svg>');
    return out.join('');
  });
}

/** The first page, for callers that only want one picture (the tests and the PNG preview). */
export function cutListSvg(p: Project, opt: CutListOptions = {}): string {
  return cutListPages(p, opt)[0]!;
}
