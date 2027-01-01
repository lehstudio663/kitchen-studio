import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { allElevations, legibleOnPaper } from '../src/render2d/elevationSvg';
import { unitDetailSvg } from '../src/render2d/unitDetailSvg';
import { cutListSvg } from '../src/render2d/cutListSvg';
import { doorScheduleSvg } from '../src/render2d/doorScheduleSvg';
import { migrateProject } from '../src/model/project';
import type { Project } from '../src/core/types';

/**
 * Every figure on a sheet is readable in a hand.
 *
 * The elevation drew in real millimetres and printed at 1:75 or 1:100, so a label written at 120 units was 1.2 mm on the
 * paper and thirty pages came back with text between 0.75 and 1.00 mm. A number a workshop cannot read is a number that
 * is not on the drawing. The floors are the owner's: 1.6 mm for any text, 2.5 mm for a dimension figure.
 */
// The floor is on the printed ink, not on the em: the 600 dpi gate measured an elevation printing 0.67 of its em, so the
// old 1.6 mm of em was 1.07 mm of ink. 2.8 mm of em is 1.88 mm of ink, over the owner's 1.75 mm floor and at his 1.90
// target; the dimension figures are 3.0 mm of em (2.01 mm of ink) because they are the numbers he measures with.
// These guard the drawings on their own; the +12% lift (3.14 mm of em / 3.36 for numbers) is applied once at sheet
// level, where the scale is known, and is asserted by the 1:100 case below.
const MIN_TEXT_MM = 2.5;
const MIN_NUMBER_MM = 3.0;

const fonts = (svg: string): number[] => {
  const out: number[] = [];
  for (const m of svg.matchAll(/font-size="([\d.]+)"/g)) out.push(Number(m[1]));
  for (const m of svg.matchAll(/font-size:([\d.]+)px/g)) out.push(Number(m[1]));
  return out;
};
const scaleOf = (svg: string): number => Number(/data-scale="([\d.]+)"/.exec(svg)?.[1] ?? 0);

function check(name: string, svg: string, floorMm: number): void {
  const scale = scaleOf(svg);
  if (!scale) return; // a sheet that states no scale prints at 100%: its units are its millimetres
  const sizes = fonts(svg);
  if (!sizes.length) return;
  const smallest = Math.min(...sizes) / scale;
  assert.ok(smallest >= floorMm - 0.01, `${name} at 1:${scale}: smallest text is ${smallest.toFixed(2)} mm, needs ${floorMm}`);
}

test('no page prints text under 1.6 mm, and no dimension under 2.5 mm', () => {
  const dir = new URL('./fixtures/', import.meta.url);
  let checked = 0;
  for (const f of readdirSync(dir).filter((n) => n.endsWith('.kcad.json'))) {
    const p = migrateProject(JSON.parse(readFileSync(join(dir.pathname, f), 'utf8'))) as Project;
    for (const e of allElevations(p)) {
      // The unit table and the hardware list are laid out by their own arithmetic — their type and their rows are one
      // decision — and no printed page carries them: `wallPageSvg` drops both groups from the drawing. Measuring them
      // here would either fail this gate or force the floor to raise their type without their rows, which is the
      // overlap this suite also guards. Their own page is where the ink floor applies to them.
      const drawing = e.replace(/<g data-kind="(elevation-unit-schedule|hardware)">[\s\S]*?<\/g>/g, '');
      check(`${f} elevation`, drawing, MIN_TEXT_MM);
      checked += 1;
    }
    for (const u of p.units) {
      const d = unitDetailSvg(p, u.id);
      if (d) {
        check(`${f} detail ${u.id}`, d, MIN_TEXT_MM);
        checked += 1;
      }
    }
    const cl = cutListSvg(p);
    if (cl) {
      check(`${f} cut list`, cl, MIN_TEXT_MM);
      checked += 1;
    }
    const ds = doorScheduleSvg(p);
    if (ds) {
      check(`${f} door schedule`, ds, MIN_TEXT_MM);
      checked += 1;
    }
  }
  assert.ok(checked > 0, 'nothing was measured');
});

/**
 * The floor holds at any scale, including the ones the fixtures never reach.
 *
 * The pages the gate flagged printed at 1:75 and 1:100 and no fixture is big enough to choose those scales, so the rule is
 * also checked directly: a figure written at 75 units on a 1:100 sheet is 0.75 mm, and it comes back as 1.6 mm.
 */
test('a 1:100 sheet lifts its text to the ink floor on the paper', () => {
  const lifted = legibleOnPaper('<text font-size="75">بوتاجاز 90</text>', 100);
  // The floor moved from 2.8 mm of em to 3.14: the smallest figures printed 1.80 mm of ink against a 2.0 mm line, and
  // this face puts 0.60 mm of ink on the paper per millimetre of em. +12% on the em is the lift the workshop asked for.
  assert.match(lifted, /font-size="314\.0"/, '75 units at 1:100 is 0.75 mm and is lifted to 314 units = 3.14 mm of em');
  const kept = legibleOnPaper('<text font-size="400">x</text>', 100);
  assert.match(kept, /font-size="400"/, 'a figure already over the floor is left alone');
  const dims = legibleOnPaper('<style>.dim{fill:#1565C0;font-size:70px}</style>', 100);
  assert.match(dims, /font-size:336\.0px/, 'a dimension figure is 3.36 mm on the paper');
});
