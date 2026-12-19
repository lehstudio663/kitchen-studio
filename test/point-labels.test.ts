import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { boxesOverlap, labelBox, type Box } from '../src/render2d/labelPlace';
import { planSvg } from '../src/render2d/planSvg';
import { elevationSvg } from '../src/render2d/elevationSvg';
import { addPoint } from '../src/model/commands';
import { migrateProject } from '../src/model/project';
import type { Project, ServicePoint } from '../src/core/types';

const load = () => migrateProject(JSON.parse(readFileSync(new URL('./fixtures/user-kitchen-3000x2400.kcad.json', import.meta.url), 'utf8')));
const withPoints = (pts: Array<Partial<ServicePoint>>): Project => {
  let p = load();
  pts.forEach((q, i) => { p = addPoint({ id: `pt_${i}`, kind: 'water', wall: 0, along: 600, height: 300, ...q })(p); });
  return p;
};

function pointTexts(svg: string): Array<{ id: string; box: Box }> {
  const out: Array<{ id: string; box: Box }> = [];
  for (const block of svg.split('data-kind="point"').slice(1)) {
    const id = /data-id="([^"]+)"/.exec(block)?.[1] ?? '';
    const body = block.split('</g>')[0] ?? '';
    const texts = [...body.matchAll(/<text x="([\d.]+)" y="([\d.]+)" font-size="([\d.]+)"[^>]*>([^<]*)<\/text>/g)];
    for (const t of texts) {
      const x = t[1], y = t[2], fs = t[3], content = t[4];
      if (content === 'م' || content === 'غ' || content === 'ك') continue;
      out.push({ id, box: labelBox(Number(x), Number(y), content!, Number(fs)) });
    }
  }
  return out;
}

test('three points a few centimetres apart still print three separate numbers on the plan', () => {
  const p = withPoints([{ along: 600 }, { along: 620 }, { along: 640 }]);
  const boxes = pointTexts(planSvg(p, {}));
  assert.equal(boxes.length, 3);
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    assert.ok(!boxesOverlap(boxes[i]!.box, boxes[j]!.box), `labels ${i} and ${j} print over each other`);
  }
});

test('the same three points keep their numbers apart in the elevation of the wall', () => {
  const p = withPoints([{ along: 600 }, { along: 620 }, { along: 640 }]);
  const boxes = pointTexts(elevationSvg(p, 0));
  assert.equal(boxes.length, 3);
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    assert.ok(!boxesOverlap(boxes[i]!.box, boxes[j]!.box), `labels ${i} and ${j} print over each other`);
  }
});

test('a point next to a door does not print over the door size', () => {
  const p = withPoints([{ along: 1500, height: 1100, kind: 'electric' }]);
  const svg = elevationSvg(p, 0);
  const door = /<text x="([\d.]+)" y="([\d.]+)" font-size="([\d.]+)"[^>]*>(\d+ × \d+)<\/text>/.exec(svg);
  assert.ok(door, 'the door size is on the drawing');
  const doorBox = labelBox(Number(door![1]), Number(door![2]), door![4]!, Number(door![3]));
  for (const b of pointTexts(svg)) assert.ok(!boxesOverlap(b.box, doorBox), `point ${b.id} prints over the door size`);
});
