import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { deserializeProject } from '../src/model/project';
import { planSvg } from '../src/render2d/planSvg';
import type { Project } from '../src/core/types';

/**
 * «المقاس الكلي مطبوع 30000 بدل 3000 … الفاصلين ٢٠ طالعين فوق بعض».
 *
 * He was reading a real collision: the wall's overall length is printed rotated on a wall that runs up the page, and the
 * collision test measured every label as if it were written across. «3000» is four glyphs TALL and one wide; tested as
 * four wide it cleared a spacer's «20» that in fact landed inside it, and the sheet read 30000.
 *
 * This test measures the labels the way the printer draws them: a label with a rotate(90) transform is a box turned on
 * its side.
 */

interface Dim { x: number; y: number; text: string; size: number; rot: boolean }

function dims(svg: string): Dim[] {
  const out: Dim[] = [];
  for (const m of svg.matchAll(/<text([^>]*)>([^<]*)<\/text>/g)) {
    const attrs = m[1]!;
    if (!/class="dimtxt"/.test(attrs)) continue;
    const x = Number(/x="([-\d.]+)"/.exec(attrs)![1]);
    const y = Number(/y="([-\d.]+)"/.exec(attrs)![1]);
    const size = Number(/font-size="([\d.]+)"/.exec(attrs)![1]);
    out.push({ x, y, text: m[2]!, size, rot: /rotate\(9?0/.test(attrs) || /rotate\(-?90/.test(attrs) });
  }
  return out;
}

/** What the label covers once it is drawn: a rotated label's width runs down the page. */
const box = (d: Dim): { x0: number; y0: number; x1: number; y1: number } => {
  const w = Math.max(d.size, d.text.length * d.size * 0.66);
  const h = d.size;
  const bw = d.rot ? h : w;
  const bh = d.rot ? w : h;
  return { x0: d.x - bw / 2, y0: d.y - bh / 2, x1: d.x + bw / 2, y1: d.y + bh / 2 };
};

const overlaps = (a: ReturnType<typeof box>, b: ReturnType<typeof box>): boolean =>
  a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

const greyMatt = (): Project => deserializeProject(readFileSync('test/fixtures/grey-matt.kcad.json', 'utf8'));

test('no two dimension labels print on top of each other, measured as they are drawn', () => {
  for (const p of [greyMatt()]) {
    const ds = dims(planSvg(p, { fontScale: 2, legend: true }));
    assert.ok(ds.length > 5, 'the plan has a chain');
    const bad: string[] = [];
    for (let i = 0; i < ds.length; i++) {
      for (let j = i + 1; j < ds.length; j++) {
        if (overlaps(box(ds[i]!), box(ds[j]!))) bad.push(`«${ds[i]!.text}» @${Math.round(ds[i]!.x)},${Math.round(ds[i]!.y)} فوق «${ds[j]!.text}»`);
      }
    }
    assert.deepEqual(bad, [], 'labels on top of each other');
  }
});

test('the overall length of the wall is its own number, alone', () => {
  const ds = dims(planSvg(greyMatt(), { fontScale: 2, legend: true }));
  const total = ds.filter((d) => d.text === '3000');
  assert.equal(total.length, 1, 'one overall length on the 3000 wall');
});

/** The box a text covers, from its own attributes: a rotated label's width runs down the page. */
function textBoxes(svg: string, kind: string): Array<{ text: string; box: { x0: number; y0: number; x1: number; y1: number } }> {
  const out: Array<{ text: string; box: { x0: number; y0: number; x1: number; y1: number } }> = [];
  for (const m of svg.matchAll(new RegExp(`<text([^>]*)data-kind="${kind}"[^>]*>([^<]*)</text>`, 'g'))) {
    const a = m[1]!;
    const x = Number(/x="([-\d.]+)"/.exec(a)![1]);
    const y = Number(/y="([-\d.]+)"/.exec(a)![1]);
    const size = Number(/font-size="([\d.]+)"/.exec(a)![1]);
    const rot = /rotate\(-?9?0/.test(a) && !/rotate\(360/.test(a);
    const w = Math.max(size, m[2]!.length * size * 0.56);
    const bw = rot ? size : w;
    const bh = rot ? w : size;
    out.push({ text: m[2]!, box: { x0: x - bw / 2, y0: y - bh / 2, x1: x + bw / 2, y1: y + bh / 2 } });
  }
  return out;
}

test('a unit number lands on nothing: not on its name, not on a dimension', () => {
  const p = greyMatt();
  const svg = planSvg(p, { fontScale: 2, legend: true });
  const numbers = textBoxes(svg, 'unit-number');
  const names = textBoxes(svg, 'unit-name');
  const sizes = textBoxes(svg, 'unit-size');
  const ds = dims(svg).map(box);
  assert.ok(numbers.length > 0, 'the plan prints a number per unit');
  assert.ok(numbers.length >= names.length, 'every named unit carries its number; a unit too small for a name keeps the number');
  const bad: string[] = [];
  for (const n of numbers) {
    for (const o of [...names, ...sizes]) if (overlaps(n.box, o.box)) bad.push(`رقم ${n.text} على «${o.text}»`);
    for (const d of ds) if (overlaps(n.box, d)) bad.push(`رقم ${n.text} على مقاس`);
  }
  assert.deepEqual(bad, []);
});

test('a unit badge never lands on a dimension number', () => {
  const p = greyMatt();
  const svg = planSvg(p, { fontScale: 2, legend: true });
  const ds = dims(svg).map(box);
  // «الاسم مكانه جدول الوحدات، وعلى المسقط رقم بس»: the plan carries a numbered badge per unit and no names at all, so
  // the thing that must stay off the chain is the badge.
  const badges = [...svg.matchAll(/<g data-kind="unit-badge"[^>]*>\s*<circle cx="(-?[\d.]+)" cy="(-?[\d.]+)" r="([\d.]+)"/g)].map((m) => {
    const cx = +m[1]!, cy = +m[2]!, r = +m[3]!;
    return { x0: cx - r, y0: cy - r, x1: cx + r, y1: cy + r };
  });
  assert.ok(badges.length > 0, 'the plan carries a badge per unit');
  const bad: string[] = [];
  for (const b of badges) for (const d of ds) if (overlaps(b, d)) bad.push('دايرة رقم على مقاس');
  assert.deepEqual(bad, []);
});
