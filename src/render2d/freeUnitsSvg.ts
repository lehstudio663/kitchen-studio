import { fmtMm } from '../core/format';
import { bidi } from '../core/format';
import type { Project, Unit } from '../core/types';
import { frontsOf } from '../core/fronts2';

/**
 * The free units, drawn.
 *
 * «الترولي» is a free body: it belongs to no wall, so it is not on any wall elevation — and that left it on the cut
 * list with pieces and no drawing, which is a workshop cutting from a list it cannot see. This sheet draws every free
 * unit's own face: its width and height, its fronts and the handle on them, so the pieces have a drawing to answer to.
 */
export interface FreeViewOptions { title?: string; date?: Date }

export function freeUnitsSvg(p: Project, opt: FreeViewOptions = {}): string | null {
  const scale = 20;
  const units = p.units.filter((u): u is Extract<Unit, { shape: 'free' }> => u.shape === 'free');
  if (!units.length) return null;
  const today = opt.date ?? new Date();
  const stamp = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const gap = 260;
  const pad = 220;
  const head = 260;
  const maxH = Math.max(...units.map((u) => u.height));
  const totalW = units.reduce((n, u) => n + u.width, 0) + gap * (units.length - 1);
  const W = Math.max(2400, totalW + pad * 2);
  const H = head + maxH + pad * 2;
  const parts: string[] = [];
  let x = pad;
  for (const u of units) {
    const y = head + (maxH - u.height);
    parts.push(`<rect x="${x}" y="${y}" width="${u.width}" height="${u.height}" fill="#f6f3ec" stroke="#24303a" stroke-width="6" data-kind="free-unit" data-id="${u.id}"/>`);
    for (const fr of frontsOf(u)) {
      parts.push(`<rect x="${x + fr.x}" y="${y + (u.height - fr.y - fr.height)}" width="${fr.width}" height="${fr.height}" fill="none" stroke="#5b6670" stroke-width="4" data-kind="free-front"/>`);
      if (u.handleStyle === 'integrated') {
        parts.push(`<rect x="${x + fr.x}" y="${y + (u.height - fr.y - fr.height)}" width="${fr.width}" height="40" fill="#141414" data-kind="free-profile"/>`);
      }
    }
    parts.push(`<text x="${x + u.width / 2}" y="${y - 60}" text-anchor="middle" font-size="64" fill="#24303a">${esc(u.name)}</text>`);
    parts.push(`<text x="${x + u.width / 2}" y="${y + u.height + 90}" text-anchor="middle" font-size="58" fill="#24303a">${esc(bidi(`${fmtMm(u.width)}×${fmtMm(u.height)} مم`))}</text>`);
    x += u.width + gap;
  }
  // A sheet declares its own scale, like every other page: without it the PDF falls back to a default page and cuts
  // the title off the right-hand edge, and a drawing with no scale printed is a picture, not a sheet.
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${(W / scale).toFixed(1)}mm" height="${(H / scale).toFixed(1)}mm" data-scale="${scale}" data-unit-per-mm="${scale}" data-kind="free-units-sheet">`
    + `<rect width="${W}" height="${H}" fill="#ffffff"/>`
    + `<text x="${W - pad}" y="150" text-anchor="start" font-size="84" font-weight="700" fill="#24303a" direction="rtl">${esc(opt.title ?? 'الوحدات الحرة')}</text>`
    + `<text x="${W - pad}" y="220" text-anchor="start" font-size="52" fill="#3b4652" direction="rtl">${esc(bidi(`${p.name} · ${stamp}`))}</text>`
    + `<text x="${W - pad}" y="${H - 90}" text-anchor="start" direction="rtl" font-size="52" fill="#3b4652">${esc(bidi(`مقياس الوحدات الحرة: 1:${scale}`))}</text>`
    + parts.join('')
    + `</svg>`;
}

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
