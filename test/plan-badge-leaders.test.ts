import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { migrateProject } from '../src/model/project';
import { planSvg } from '../src/render2d/planSvg';
import { unitFootprint } from '../src/core/units';

/**
 * Every badge is either inside its own cabinet or tied to it by a line.
 *
 * «Never over another unit» is not a rule anybody can keep: a wall unit and the base run under it share their space on
 * the plan, so the upper's badge always sits over the base. What the sheet can keep is that a badge says which cabinet
 * it belongs to — by being on it, or by a leader that reaches it. Before this, a badge that was pushed off its body to
 * clear another badge kept a stub that stopped 45% of the way, and the branch that placed sink, corner and appliance
 * badges built its leader into a string nobody printed.
 */
const files = ['user-kitchen-4100x3600.kcad.json', 'user-kitchen-2400x2100.kcad.json'];
const insideOrOn = (poly: Array<{ x: number; y: number }>, x: number, y: number): boolean => {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]!, b = poly[j]!;
    if ((a.y > y) !== (b.y > y) && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) c = !c;
  }
  if (c) return true;
  // On the boundary counts: a corner's inner vertex is a point of its own body.
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!, b = poly[(i + 1) % poly.length]!;
    const dx = b.x - a.x, dy = b.y - a.y;
    const l2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / l2));
    if (Math.hypot(x - (a.x + t * dx), y - (a.y + t * dy)) <= 2) return true;
  }
  return false;
};

for (const file of files) {
  test(`every badge is on its own cabinet or has a leader · ${file}`, () => {
    const raw = JSON.parse(readFileSync(`test/fixtures/${file}`, 'utf8'));
    const p = migrateProject(raw.project ?? raw);
    const svg = planSvg(p, { fontScale: 2 });
    const leaderIds = new Set([...svg.matchAll(/data-kind="label-leader" data-id="([^"]+)"/g)].map((m) => m[1]!));
    let loose = 0;
    for (const m of svg.matchAll(/<g data-kind="unit-badge" data-id="([^"]+)" data-unit="([^"]*)"[^>]*>([\s\S]*?)<\/g>/g)) {
      const id = m[1]!;
      const x = +(/<circle cx="([\d.-]+)"/.exec(m[3]!)?.[1] ?? 0);
      const y = +(/<circle[^>]*\bcy="([\d.-]+)"/.exec(m[3]!)?.[1] ?? 0);
      const u = p.units.find((q) => q.id === id)!;
      if (insideOrOn(unitFootprint(p.room, u), x, y)) continue;
      if (leaderIds.has(id)) continue;
      loose += 1;
      assert.fail(`badge ${m[2]} sits off its cabinet with no leader`);
    }
    assert.equal(loose, 0);
  });
}
