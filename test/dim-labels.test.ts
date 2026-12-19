import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { StraightUnit } from '../src/core/types';
import { createProject } from '../src/model/project';
import { planSvg } from '../src/render2d/planSvg';
import { sampleKitchen } from '../src/model/sample';

interface Box { x0: number; y0: number; x1: number; y1: number; text: string }

/** Every dimension label in the plan, as an axis-aligned box in drawing mm. */
export function dimLabelBoxes(svg: string): Box[] {
  const out: Box[] = [];
  const re = /<text x="([-\d.]+)" y="([-\d.]+)" font-size="([\d.]+)"([^>]*)>([^<]*)<\/text>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(svg))) {
    const x = +m[1]!, y = +m[2]!, size = +m[3]!, attrs = m[4] ?? '', text = m[5]!;
    if (attrs.includes('fill="#fff"')) continue; // the number inside a wall badge, not a dimension
    const rot = /rotate\(([-\d.]+)/.exec(attrs);
    const angle = rot ? Math.abs(+rot[1]!) : 0;
    if (!/^[\d.,]+$/.test(text)) continue; // dimension numbers only
    let w = text.length * size * 0.6;
    let h = size;
    if (angle > 45) [w, h] = [h, w]; // rotated label: the box turns with it
    out.push({ x0: x - w / 2, y0: y - h / 2, x1: x + w / 2, y1: y + h / 2, text });
  }
  return out;
}

const overlap = (a: Box, b: Box): boolean => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

test('the chain 700 / 200 / 150 / 600 / 350 / 1000 on a 3000 wall has no two labels intersecting', () => {
  let p = createProject({ name: 'x', width: 3000, length: 3000 });
  const cuts = [700, 900, 1050, 1650, 2000, 3000];
  const units: StraightUnit[] = cuts.map((to, i) => ({
    id: `u${i}`, shape: 'straight', name: 'قاعدة', category: 'base', wall: 0,
    along: i === 0 ? 0 : cuts[i - 1]!, width: to - (i === 0 ? 0 : cuts[i - 1]!), depth: 600, height: 900, elevation: 0,
  }));
  p = { ...p, units };
  const boxes = dimLabelBoxes(planSvg(p));
  const bad: string[] = [];
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      if (overlap(boxes[i]!, boxes[j]!)) bad.push(`${boxes[i]!.text} x ${boxes[j]!.text}`);
    }
  }
  assert.deepEqual(bad, [], `overlapping dimension labels: ${bad.join(', ')}`);
});

test('the sample kitchen plan has no two dimension labels intersecting', () => {
  const boxes = dimLabelBoxes(planSvg(sampleKitchen()));
  const bad: string[] = [];
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      if (overlap(boxes[i]!, boxes[j]!)) bad.push(`${boxes[i]!.text} x ${boxes[j]!.text}`);
    }
  }
  assert.deepEqual(bad, []);
});

test('no wall-number badge sits on a dimension label', () => {
  const svg = planSvg(sampleKitchen());
  const badges: Array<{ x: number; y: number; r: number }> = [];
  const re = /<circle cx="([-\d.]+)" cy="([-\d.]+)" r="([\d.]+)" fill="#222"\/>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(svg))) badges.push({ x: +m[1]!, y: +m[2]!, r: +m[3]! });
  assert.ok(badges.length >= 4, 'every wall has a badge');
  const boxes = dimLabelBoxes(svg);
  const bad: string[] = [];
  for (const b of badges) {
    for (const box of boxes) {
      if (b.x > box.x0 - b.r && b.x < box.x1 + b.r && b.y > box.y0 - b.r && b.y < box.y1 + b.r) bad.push(`${box.text} box ${Math.round(box.x0)},${Math.round(box.y0)}-${Math.round(box.x1)},${Math.round(box.y1)} badge ${Math.round(b.x)},${Math.round(b.y)}`);
    }
  }
  assert.deepEqual(bad, []);
});
