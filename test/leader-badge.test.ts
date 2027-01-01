import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { planSvg } from '../src/render2d/planSvg';
import { migrateProject } from '../src/model/project';
import { unitRefs } from '../src/core/unitRef';
import type { Project } from '../src/core/types';

/**
 * «الليد بيشطّب البادج نصين».
 *
 * `settleBadge` keeps a badge off the labels and the ink, and the leader is drawn after it — so the one line that ties a
 * badge to its cabinet was the one thing nothing checked. Measured on the shipped plan of `2400x2100`, four leaders
 * crossed a badge, one of them through its centre (W1-07 × «3»): a number with a line through it is a different number
 * to the fitter reading the page.
 *
 * The drawing is measured in ITS OWN millimetres (the plan is drawn one unit to the millimetre), so this test does not
 * depend on the page's printed scale — the crossings are geometry.
 */
const load = (n: string): Project => migrateProject(JSON.parse(readFileSync(`test/fixtures/${n}.kcad.json`, 'utf8'))) as Project;

type Box = { id: string; no: string; x: number; y: number; r: number };
const badgesOf = (svg: string): Box[] => [...svg.matchAll(/<g data-kind="unit-badge" data-id="([^"]*)"[^>]*>([\s\S]*?)<\/g>/g)]
  .map((m) => {
    const num = /<text x="([-\d.]+)" y="([-\d.]+)"[^>]*data-kind="unit-number"/.exec(m[2]!);
    const r = Number(/data-r="([\d.]+)"/.exec(m[0])?.[1] ?? 0);
    return num ? { id: m[1]!, no: (/<text[^>]*data-kind="unit-number"[^>]*>([^<]*)</.exec(m[2]!)?.[1] ?? '').trim(), x: Number(num[1]), y: Number(num[2]), r } : null;
  })
  .filter((b): b is Box => !!b);

const leadersOf = (svg: string): Array<{ id: string; a: [number, number]; b: [number, number] }> =>
  [...svg.matchAll(/<line x1="([-\d.]+)" y1="([-\d.]+)" x2="([-\d.]+)" y2="([-\d.]+)"[^>]*data-kind="label-leader"[^>]*data-id="([^"]*)"/g)]
    .map((m) => ({ id: m[5]!, a: [+m[1]!, +m[2]!] as [number, number], b: [+m[3]!, +m[4]!] as [number, number] }));

const segDist = (px: number, py: number, ax: number, ay: number, bx: number, by: number): number => {
  const dx = bx - ax, dy = by - ay;
  const L = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / L));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
};

const crossings = (svg: string): string[] => {
  const refs = new Map<string, string>();
  const out: string[] = [];
  for (const b of badgesOf(svg)) {
    for (const l of leadersOf(svg)) {
      if (l.id === b.id) continue;
      const d = segDist(b.x, b.y, l.a[0], l.a[1], l.b[0], l.b[1]);
      if (d < b.r) out.push(`${refs.get(l.id) ?? l.id} crosses badge «${b.no}» by ${(b.r - d).toFixed(1)} mm`);
    }
  }
  return out;
};

test('no leader crosses another unit’s number, on the three fixtures', () => {
  for (const name of ['user-kitchen-2400x2100', 'user-kitchen-4100x3600', 'user-kitchen-3000x2400']) {
    const p = load(name);
    const svg = planSvg(p, { fontScale: 2, legend: false, scale: 50 });
    assert.deepEqual(crossings(svg), [], `${name}: ${crossings(svg).join(' · ')}`);
  }
});

test('the badges are all still there: a crossing is fixed by moving a badge, never by dropping one', () => {
  // The unit's own number is the only thing that ties a row of the table to a cabinet on the drawing. Clearing a
  // crossing by removing the badge would make the sheet pass a count and lose the one mark the fitter needs.
  const p = load('user-kitchen-2400x2100');
  const refs = unitRefs(p);
  const svg = planSvg(p, { fontScale: 2, legend: false, scale: 50 });
  const numbered = badgesOf(svg).map((b) => refs.get(b.id)).filter(Boolean);
  assert.equal(new Set(numbered).size, numbered.length, 'one badge per unit');
  assert.equal(badgesOf(svg).length, 17, 'seventeen cabinets, seventeen numbers');
});
