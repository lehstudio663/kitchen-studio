import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { unitDetailSvg } from './src/render2d/unitDetailSvg';
import type { Project } from './src/core/types';
// the frame's own box, from export/sheet.ts: A4, 10 mm pad, 15 mm heading band, 17 mm footer
const rows: Array<{ file: string; id: string; fill: number }> = [];
for (const f of readdirSync('test/fixtures').filter((x) => x.endsWith('.kcad.json'))) {
  const p = JSON.parse(readFileSync(join('test/fixtures', f), 'utf8')) as Project;
  for (const u of p.units) {
    const svg = unitDetailSvg(p, u.id);
    if (!svg) continue;
    const vb = /viewBox="(-?[\d.]+) (-?[\d.]+) ([\d.]+) ([\d.]+)"/.exec(svg)!;
    const inkW = Number(vb[3]), inkH = Number(vb[4]);
    const landscape = inkW > inkH;
    const paperW = landscape ? 2970 : 2100, paperH = landscape ? 2100 : 2970;
    const availW = paperW - 200, availH = paperH - 200 - 150 - 170;
    const fit = Math.min(availW / inkW, availH / inkH);
    rows.push({ file: f, id: u.id, fill: (inkW * fit * inkH * fit) / (paperW * paperH) });
  }
}
rows.sort((a, b) => a.fill - b.fill);
console.log('detail pages:', rows.length, '| lowest fill:', (rows[0]!.fill * 100).toFixed(1) + '%', rows[0]!.id, '| highest:', (rows[rows.length - 1]!.fill * 100).toFixed(1) + '%');
const under = rows.filter((r) => r.fill < 0.55);
console.log('under 55%:', under.length, under.slice(0, 6).map((r) => `${r.file}/${r.id} ${(r.fill * 100).toFixed(0)}%`).join(' · '));
