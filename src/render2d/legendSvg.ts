import { bidi, fmtMm } from '../core/format';
import { SEPARATOR_MM } from '../model/commands';
import type { Project } from '../core/types';
import { pointsOf } from '../core/points';
import { createProject } from '../model/project';
import { planSvg } from './planSvg';
import { unitFootprint } from '../core/units';

/**
 * The legend, on its own sheet.
 *
 * It drew three swatches — a base unit, a wall unit, an appliance — and the plan draws nine things. A key that explains
 * a third of the drawing sends the workshop back to the room to ask. Every row here is the plan's OWN symbol: the row
 * is a miniature plan of one unit, rendered by `planSvg` and dropped in as a nested `<svg>`, so the shape in the key is
 * the shape on the drawing and cannot drift from it.
 *
 * What a number beside a symbol means is the other half of a key, and it is one sentence: the badge is the unit's
 * number in the units table. The points row is the model the owner liked — the letter, then both offsets.
 */
interface Row {
  label: string;
  /** What the numbers in or beside the symbol mean, when the row carries any. */
  note?: string;
  /** A miniature plan, drawn by the plan itself. */
  cell: string;
}

const MINI_W = 340;
const MINI_H = 300;

/** One unit, drawn by the plan, framed to its own footprint. */
function unitCell(build: (p: Project) => void, frame?: { x0: number; y0: number; x1: number; y1: number }, box = { w: MINI_W, h: MINI_H }): string {
  const p = createProject({ name: 'رمز', width: 2400, length: 2000 });
  build(p);
  const svg = planSvg(p, { showDimensions: false, showLabels: false, fontScale: 1 });
  const inner = svg.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
  // Framed on the unit itself, not on the room: a symbol a tenth of the cell is a symbol nobody can read.
  const pts = p.units.flatMap((u) => unitFootprint(p.room, u));
  const pad = 120;
  // An opening has no unit to frame: its own span on the wall is the frame, or the cell shows a piece of empty room.
  const b = frame ?? (pts.length ? {
    x0: Math.min(...pts.map((q) => q.x)), y0: Math.min(...pts.map((q) => q.y)),
    x1: Math.max(...pts.map((q) => q.x)), y1: Math.max(...pts.map((q) => q.y)),
  } : { x0: 0, y0: 0, x1: 2400, y1: 2000 });
  const vb = `${b.x0 - pad} ${b.y0 - pad} ${b.x1 - b.x0 + pad * 2} ${b.y1 - b.y0 + pad * 2}`;
  return `<svg x="0" y="0" width="${box.w}" height="${box.h}" viewBox="${vb}" preserveAspectRatio="xMidYMid meet">${inner}</svg>`;
}

export function legendSvg(p: Project): string {
  const rows: Row[] = [];
  // A base unit, an upper unit, a tall unit: the three tones the plan uses, drawn as the plan draws them.
  rows.push({
    label: 'وحدة سفلية (على الأرض) — مستطيل ملوّن بحدّ متصل',
    cell: unitCell((mini) => { mini.units = [{ shape: 'straight', id: 'b', name: 'قاعدة', category: 'base', wall: 0, along: 0, width: 600, depth: 580, height: 850, elevation: 0 }]; }),
  });
  rows.push({
    label: 'وحدة علوية (معلّقة) — أفتح، بحدّ متقطّع',
    cell: unitCell((mini) => { mini.units = [{ shape: 'straight', id: 'w', name: 'علوي', category: 'wall', wall: 0, along: 0, width: 600, depth: 350, height: 700, elevation: 1450 }]; }),
  });
  rows.push({
    label: 'وحدة طويلة (من الأرض للسقف)',
    cell: unitCell((mini) => { mini.units = [{ shape: 'straight', id: 't', name: 'طويل', category: 'tall', wall: 0, along: 0, width: 600, depth: 580, height: 2200, elevation: 0 }]; }),
  });
  rows.push({
    label: 'بوتاجاز / فرن — الحلقات',
    note: 'الرقم على المسقط هو رقم الوحدة في جدول الوحدات، مش مقاس القاطع',
    cell: unitCell((mini) => { mini.units = [{ shape: 'straight', id: 'c', name: 'بوتاجاز', category: 'appliance', appliance: 'cooker', wall: 0, along: 0, width: 600, depth: 580, height: 850, elevation: 0 } as never]; }),
  });
  rows.push({
    label: 'شفاط',
    cell: unitCell((mini) => { mini.units = [{ shape: 'straight', id: 'h', name: 'شفاط', category: 'appliance', appliance: 'hood', wall: 0, along: 0, width: 600, depth: 500, height: 700, elevation: 1450 } as never]; }),
  });
  rows.push({
    label: 'حوض — الجرن',
    cell: unitCell((mini) => { mini.units = [{ shape: 'straight', id: 's', name: 'حوض', category: 'appliance', appliance: 'sink', wall: 0, along: 0, width: 800, depth: 580, height: 850, elevation: 0 } as never]; }),
  });
  rows.push({
    label: 'ركنة — كرنك الكاروسيل',
    cell: unitCell((mini) => { mini.units = [{ shape: 'corner', id: 'k', name: 'ركنة', category: 'base', vertex: 0, legA: 900, legB: 900, cornerKind: 'lFold', depthA: 580, depthB: 580, height: 850, elevation: 0 } as never]; }),
  });
  rows.push({
    // The key names the thickness a separator is ADDED at, from the one constant that decides it: `addSeparator`
    // takes a custom thickness, and a key that wrote «٢٠» would describe a 40 mm spacer as a 20 mm one.
    label: `فاصل ${fmtMm(SEPARATOR_MM)} مم — لوح بين وحدتين، بلون الوحدة وحدّه الخاص`,
    cell: unitCell((mini) => {
      mini.units = [
        { shape: 'straight', id: 'f', name: 'فاصل', category: 'base', panel: true, wall: 0, along: 0, width: SEPARATOR_MM, depth: 580, height: 850, elevation: 0 } as never,
        { shape: 'straight', id: 'n', name: 'قاعدة', category: 'base', wall: 0, along: SEPARATOR_MM, width: 600, depth: 580, height: 850, elevation: 0 },
      ];
    }),
  });
  rows.push({
    label: 'شباك — تلات خطوط على الحيطة',
    cell: unitCell((mini) => { mini.openings = [{ id: 'o1', kind: 'window', wall: 0, along: 400, width: 1200, sill: 1000, head: 2100 } as never]; }, { x0: 400, y0: -600, x1: 1600, y1: 200 }),
  });
  rows.push({
    label: 'باب — الضلفة والقوس المتقطّع',
    cell: unitCell((mini) => { mini.openings = [{ id: 'o2', kind: 'door', wall: 0, along: 400, width: 900, sill: 0, head: 2100, hinge: 'left', swing: 'in' } as never]; }, { x0: 400, y0: -1200, x1: 1300, y1: 200 }),
  });

  // A4 landscape in tenths of a millimetre, so the page prints at its own size and the rows fill it: ten rows on a
  // page that is three-quarters white is a key nobody opens.
  const W = 2970;
  const H = 2100;
  const margin = 110;
  const cellW = 420;
  const cellH = 0; // set below from the row height: a cell taller than its row overlaps the next one
  const fs = 74;
  const footH = 380;
  const rowH = (H - margin * 2 - footH) / rows.length;
  const cellBox = { w: cellW, h: Math.round(rowH) - 14 };
  const out: string[] = [];
  rows.forEach((r, i) => {
    const y = margin + i * rowH;
    const cellX = W - margin - cellW;
    // Read right to left: the symbol first, at the right edge, and its name immediately to its left. A row that put
    // the words first made the eye cross the page to find what they were about.
    out.push(`<g data-kind="legend-row">`);
    out.push(`<rect x="${cellX}" y="${y + 6}" width="${cellW}" height="${cellBox.h}" fill="none" stroke="#d5dbe1" stroke-width="3"/>`);
    // The cell is drawn at the row's own height: a cell taller than its row overlaps the row under it.
    const sized = r.cell.replace(/width="\d+" height="\d+"/, `width="${cellBox.w}" height="${cellBox.h}"`);
    out.push(`<g transform="translate(${cellX} ${y + 6})">${sized}</g>`);
    out.push(`<text x="${cellX - 50}" y="${y + cellBox.h / 2 + 10}" text-anchor="start" direction="rtl" font-size="${fs}" fill="#24303a">${bidi(r.label)}</text>`);
    if (r.note) out.push(`<text x="${cellX - 50}" y="${y + cellBox.h / 2 + 80}" text-anchor="start" direction="rtl" font-size="${fs * 0.62}" fill="#3b4652">${bidi(r.note)}</text>`);
    out.push('</g>');
  });
  const footY = H - margin - footH + 90;
  const extra: string[] = [];
  if (pointsOf(p).length) {
    extra.push(`<text x="${W - margin}" y="${footY}" text-anchor="start" direction="rtl" font-size="${fs * 0.8}" fill="#24303a">${bidi('م ميه · غ غاز · ك كهربا — الرقمين: من أول الحيطة / من آخرها')}</text>`);
  }
  // The line that says how to read the key. It was the smallest text on the page; it is the one a fitter needs.
  extra.push(`<text x="${W - margin}" y="${footY + 110}" text-anchor="start" direction="rtl" font-size="${fs * 0.9}" fill="#1f2933">${bidi('الرقم جنب أي رمز = رقم الوحدة في جدول الوحدات · الأبعاد بالملّيمتر · القيس بالمسطرة')}</text>`);
  // Two things on this sheet are called «فاصل» and only one of them was on the paper: the 20 mm board between two
  // units has a symbol in the key, and the 2.5 mm reveal between two leaves of one unit had nothing at all. A joiner
  // who does not know the reveal cannot add a row up, and the number that explains it was nowhere on the sheet.
  extra.push(`<text x="${W - margin}" y="${footY + 220}" text-anchor="start" direction="rtl" font-size="${fs * 0.9}" fill="#1f2933" data-kind="legend-gap-note">${bidi('فاصل 20 مم = لوح بين وحدتين · فاصل 2.5 مم = فراغ بين ضلفتين — الضلفة الأخيرة بالطرح')}</text>`);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W / 10}mm" height="${H / 10}mm" data-no-scale="1" data-kind="legend" font-family="Cairo, 'Noto Naskh Arabic', 'DejaVu Sans', sans-serif">`
    + `<rect width="${W}" height="${H}" fill="#ffffff"/>`
    + out.join('')
    + extra.join('')
    + `</svg>`;
}
