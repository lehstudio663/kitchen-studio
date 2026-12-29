import { bidi } from '../core/format';
import { preflight, type RuleResult } from '../core/preflight';
import type { Project } from '../core/types';

/**
 * «زر صدّر على أي حال بيطبع التقرير مع الـPDF كصفحة أولى — عشان لو عبده صدّر بالتحذيرات تبقى مكتوبة.»
 *
 * The report is a page of the sheet, not a screen that scrolls away: a kitchen exported with a failed rule carries the
 * list of what failed, on the paper, in front of whoever cuts it. Every rule is printed with its own number, its
 * verdict and its reason, including the ones that failed because the model has no field for them yet.
 */

const W = 1240;
const H = 877;
const PAD = 48;
const ROW_H = 36;
const COLOURS: Record<string, { ink: string; bg: string; word: string }> = {
  pass: { ink: '#15803d', bg: '#eef7ee', word: 'تمام' },
  warn: { ink: '#b45309', bg: '#fffbeb', word: 'تحذير' },
  fail: { ink: '#b91c1c', bg: '#fdecec', word: 'يمنع' },
  nodata: { ink: '#6b7280', bg: '#f4f4f5', word: 'مش متاح' },
};

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Break a long Arabic line into lines that fit the column: a message cut off is a message not printed. */
function wrap(text: string, per: number, max = 2): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    if ((line + ' ' + w).trim().length > per && line) { lines.push(line.trim()); line = w; }
    else line = (line + ' ' + w).trim();
  }
  if (line) lines.push(line);
  if (lines.length <= max) return lines;
  return [...lines.slice(0, max - 1), lines.slice(max - 1).join(' ').slice(0, per - 1) + '…'];
}

export function preflightSvg(p: Project, results: RuleResult[] = preflight(p), date = new Date()): string {
  const out: string[] = [];
  out.push(`<rect x="0" y="0" width="${W}" height="${H}" fill="#ffffff"/>`);
  const title = 'تقرير الفحص قبل التصدير';
  out.push(`<text x="${W - PAD}" y="${PAD + 26}" text-anchor="end" font-size="34" font-weight="700" font-family="Cairo, 'Noto Naskh Arabic', 'DejaVu Sans', sans-serif" fill="#111">${esc(title)}</text>`);
  const fails = results.filter((r) => r.status === 'fail').length;
  const warns = results.filter((r) => r.status === 'warn').length;
  const sub = `${p.name} · ${date.toLocaleDateString('en-GB')} · ${fails} يمنع التصدير · ${warns} تحذير · ${results.length} قاعدة`;
  out.push(`<text x="${W - PAD}" y="${PAD + 62}" text-anchor="end" font-size="20" font-family="Cairo, 'Noto Naskh Arabic', 'DejaVu Sans', sans-serif" fill="#444">${esc(bidi(sub))}</text>`);

  let y = PAD + 92;
  for (const r of results) {
    const c = COLOURS[r.status] ?? COLOURS.pass!;
    out.push(`<rect x="${PAD}" y="${y}" width="${W - PAD * 2}" height="${ROW_H - 6}" rx="6" fill="${c.bg}" stroke="${c.ink}" stroke-width="1.5"/>`);
    // The number and the verdict on the right (the page reads right to left), the title and the reason to their left.
    out.push(`<text x="${W - PAD - 12}" y="${y + 22}" text-anchor="end" font-size="18" font-weight="700" font-family="Cairo, 'Noto Naskh Arabic', 'DejaVu Sans', sans-serif" fill="${c.ink}">${r.rule}. ${esc(c.word)}</text>`);
    const body = r.messageAr ? `${r.titleAr} — ${r.messageAr}` : r.titleAr;
    const lines = wrap(body, 92, 2);
    lines.forEach((ln, i) => {
      out.push(`<text x="${W - PAD - 150}" y="${y + 16 + i * 15}" text-anchor="end" font-size="14" font-family="Cairo, 'Noto Naskh Arabic', 'DejaVu Sans', sans-serif" fill="#222">${esc(bidi(ln))}</text>`);
    });
    y += ROW_H;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" data-no-scale="1">${out.join('')}</svg>`;
}
