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
  const re = /<text x="([-\d.]+)" y="([-\d.]+)" font-size="([\d.]+)"[^>]*?(?:transform="rotate\(([-\d.]+))?[^>]*>([^<]*)<\/text>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(svg))) {
    const x = +m[1]!, y = +m[2]!, size = +m[3]!, angle = m[4] ? Math.abs(+m[4]) : 0, text = m[5]!;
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
