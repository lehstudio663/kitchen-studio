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
    // The number inside a wall badge is not a dimension. The badge used to be a dark disc with a white figure, so the
    // fill was enough to tell them apart; it is a ring with a dark figure now, and the mark does the telling.
    if (attrs.includes('data-kind="wall-number"')) continue;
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
  // The badge carries `data-kind`/`data-wall` now, so the matcher allows attributes after the fill: a test that
  // matched the old exact string stopped seeing the badges at all, which is a test that passes by measuring nothing.
  // Matched on the badge's own mark, not on its colour: the wall number is a ring now (a filled disc looked like a
  // cabinet's number), and a test that keys on the fill stopped seeing the badges at all.
  const re = /<circle cx="([-\d.]+)" cy="([-\d.]+)" r="([\d.]+)"[^>]*data-kind="wall-number"[^>]*\/>/g;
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

/**
 * A dimension number must never have its own dimension line drawn through it. The tests above compare label
 * boxes with each other and passed while «1300» on the west wall was struck through, because both the test
 * and the placement model assumed the number is centred on its anchor while the drawing put the anchor on
 * the text's baseline: the model and the drawing disagreed. This test reads the group the drawing actually
 * emits, so the number's box and its line come from the same place.
 */
function dimGroups(svg: string): Array<{ text: string; box: Box; lines: Array<[number, number, number, number]> }> {
  const out: Array<{ text: string; box: Box; lines: Array<[number, number, number, number]> }> = [];
  for (const part of svg.split('<g class="dim"').slice(1)) {
    const body = part.split('</g>')[0] ?? '';
    const t = /<text x="([-\d.]+)" y="([-\d.]+)" font-size="([\d.]+)"([^>]*)>([^<]*)<\/text>/.exec(body);
    if (!t) continue;
    const x = +t[1]!, y = +t[2]!, size = +t[3]!, attrs = t[4] ?? '', text = t[5]!;
    const rot = /rotate\(([-\d.]+)/.exec(attrs);
    const angle = rot ? Math.abs(+rot[1]!) : 0;
    let w = text.length * size * 0.6;
    let h = size;
    if (angle > 45) [w, h] = [h, w];
    const lines: Array<[number, number, number, number]> = [];
    const re = /<line x1="([-\d.]+)" y1="([-\d.]+)" x2="([-\d.]+)" y2="([-\d.]+)"/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(body))) lines.push([+m[1]!, +m[2]!, +m[3]!, +m[4]!]);
    out.push({ text, box: { x0: x - w / 2, y0: y - h / 2, x1: x + w / 2, y1: y + h / 2, text }, lines });
  }
  return out;
}

/** Does the segment cross the box's core (inset, so a line grazing the halo does not count)? */
function segmentCrosses(b: Box, l: [number, number, number, number]): boolean {
  const ix = (b.x1 - b.x0) * 0.12, iy = (b.y1 - b.y0) * 0.12;
  const x0 = b.x0 + ix, x1 = b.x1 - ix, y0 = b.y0 + iy, y1 = b.y1 - iy;
  for (let i = 0; i <= 60; i++) {
    const x = l[0] + ((l[2] - l[0]) * i) / 60;
    const y = l[1] + ((l[3] - l[1]) * i) / 60;
    if (x > x0 && x < x1 && y > y0 && y < y1) return true;
  }
  return false;
}

test('no dimension number is struck through by a line of its own dimension', () => {
  let four = createProject({ name: 'four', width: 3000, length: 2400 });
  const units: StraightUnit[] = [];
  for (const wall of [0, 1, 2, 3]) {
    const len = wall % 2 === 0 ? 3000 : 2400;
    let at = 0;
    for (const w of [800, 600, 400, 600]) {
      if (at + w > len) break;
      units.push({ id: `u${wall}-${at}`, shape: 'straight', name: 'قاعدة', category: 'base', wall, along: at, width: w, depth: 600, height: 900, elevation: 0 });
      at += w;
    }
  }
  four = { ...four, units };
  const bad: string[] = [];
  for (const p of [sampleKitchen(), four]) {
    for (const g of dimGroups(planSvg(p))) {
      if (g.lines.some((l) => segmentCrosses(g.box, l))) bad.push(g.text);
    }
  }
  assert.deepEqual(bad, [], `dimension numbers struck by their own line: ${bad.join(', ')}`);
});

/**
 * ChatGPT, panel round 1, on the drawing file: an opening's two end numbers were drawn without being
 * registered against the other numbers, so they could land on a chain number. They are registered now, and
 * this asserts it on a wall carrying a door and a window with a run of units under them.
 */
test('an opening end number never lands on another number', () => {
  let p = createProject({ name: 'open', width: 3000, length: 2400 });
  const units: StraightUnit[] = [];
  let at = 0;
  for (const w of [600, 600, 600, 600]) {
    units.push({ id: `u${at}`, shape: 'straight', name: 'base', category: 'base', wall: 0, along: at, width: w, depth: 600, height: 900, elevation: 0 });
    at += w;
  }
  p = {
    ...p,
    units,
    openings: [
      { id: 'd', kind: 'door', wall: 0, along: 200, width: 800, sill: 0, head: 2100, hinge: 'start', swing: 'in' },
      { id: 'w', kind: 'window', wall: 0, along: 1600, width: 900, sill: 1050, head: 1500 },
    ],
  };
  const boxes = dimGroups(planSvg(p)).map((g) => g.box);
  const bad: string[] = [];
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      if (overlap(boxes[i]!, boxes[j]!)) bad.push(`${boxes[i]!.text} x ${boxes[j]!.text}`);
    }
  }
  assert.deepEqual(bad, [], `numbers printed on each other: ${bad.join(', ')}`);
});
