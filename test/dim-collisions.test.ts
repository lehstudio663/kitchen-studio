import assert from 'node:assert/strict';
import { test } from 'node:test';
import { boxesOverlap, labelBox, type Box } from '../src/render2d/labelPlace';
import { planSvg } from '../src/render2d/planSvg';
import { lRoom, uRoom } from '../src/core/room';
import { createProject } from '../src/model/project';
import { addUnit, replaceRoom } from '../src/model/commands';
import type { Project } from '../src/core/types';

/** Every dimension label on the drawing, as the box it occupies in drawing millimetres. */
function dimBoxes(svg: string): Array<{ text: string; box: Box }> {
  const out: Array<{ text: string; box: Box }> = [];
  for (const block of svg.split('<g class="dim"').slice(1)) {
    const body = block.split('</g>')[0] ?? '';
    const t = /<text x="([-\d.]+)" y="([-\d.]+)" font-size="([\d.]+)"[^>]*>([^<]*)<\/text>/.exec(body);
    if (!t) continue;
    const x = t[1], y = t[2], fs = t[3], text = t[4];
    const rot = /rotate\(([-\d.]+)/.exec(body);
    const angle = rot ? Math.abs(Number(rot[1])) % 180 : 0;
    const box = labelBox(Number(x), Number(y), text!, Number(fs));
    // A label turned by 90 degrees occupies the same box with its sides swapped.
    out.push({ text: text!, box: angle > 45 && angle < 135 ? { x0: box.y0, y0: box.x0, x1: box.y1, y1: box.x1 } : box });
  }
  return out;
}

function noOverlaps(svg: string, where: string): void {
  const boxes = dimBoxes(svg);
  assert.ok(boxes.length > 4, `${where}: the drawing has dimension labels`);
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      assert.ok(
        !boxesOverlap(boxes[i]!.box, boxes[j]!.box),
        `${where}: «${boxes[i]!.text}» and «${boxes[j]!.text}» print over each other`,
      );
    }
  }
}

const lProject = (units = false): Project => {
  let p = createProject({ name: 'L', width: 4000, length: 3000 });
  p = replaceRoom(lRoom(4000, 3000, 1200, 1000))(p);
  if (units) {
    p = addUnit({ shape: 'straight', id: 'u1', name: 'قاعدة', category: 'base', wall: 0, along: 0, width: 600, depth: 600, height: 900, elevation: 0, doors: 1 })(p);
    p = addUnit({ shape: 'straight', id: 'u2', name: 'قاعدة', category: 'base', wall: 1, along: 0, width: 600, depth: 600, height: 900, elevation: 0, doors: 1 })(p);
  }
  return p;
};

test('an L room prints no two dimension labels on top of each other, at screen size', () => {
  noOverlaps(planSvg(lProject(), { fontScale: 2.4 }), 'L room, screen');
});

test('the same L room with units on both runs keeps its labels apart', () => {
  noOverlaps(planSvg(lProject(true), { fontScale: 2.4 }), 'L room with units, screen');
});

test('the exported plan (font scale 2) keeps them apart too', () => {
  noOverlaps(planSvg(lProject(true), { fontScale: 2, legend: true }), 'L room, export');
});

test('a U room is no worse', () => {
  let p = createProject({ name: 'U', width: 4200, length: 3000 });
  p = replaceRoom(uRoom(4200, 3000, 1200, 1000))(p);
  noOverlaps(planSvg(p, { fontScale: 2.4 }), 'U room, screen');
});

test('a plain rectangle still prints every segment of its chain once', () => {
  let p = createProject({ name: 'R', width: 4100, length: 3600 });
  p = addUnit({ shape: 'straight', id: 'a', name: 'قاعدة', category: 'base', wall: 0, along: 0, width: 600, depth: 600, height: 900, elevation: 0, doors: 1 })(p);
  p = addUnit({ shape: 'straight', id: 'b', name: 'قاعدة', category: 'base', wall: 0, along: 600, width: 900, depth: 600, height: 900, elevation: 0, doors: 2 })(p);
  const svg = planSvg(p, { fontScale: 2.4 });
  noOverlaps(svg, 'rectangle');
  for (const label of ['600', '900', '4100']) assert.ok(svg.includes(`>${label}<`), `${label} is on the chain`);
});
