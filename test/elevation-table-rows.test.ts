import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { elevationSvg, LINE_BOX, rowPitch } from '../src/render2d/elevationSvg';
import { deserializeProject } from '../src/model/project';

/**
 * «كل سطر بيركب على اللي تحته» — the elevation's unit table and hardware list were laid out with a fixed row height
 * (118 and 120) while `legibleOnPaper` raised their type to the paper floor (157 units): every row printed through the
 * next one, 73 overlapping pairs in the unit table and 29 in the hardware list on wall 1 of the owner's kitchen.
 *
 * The rows now take their height from the text in them. This reads the drawn geometry back and fails if any two rows in
 * a column are closer than one line box of the taller of the two — the check the pixel measurement does, in Node.
 */
const fixture = (): string => join(process.cwd(), 'test', 'fixtures', 'user-kitchen-4100x3600.kcad.json');

/** The `<text>` rows of one block, grouped by their column (x) and sorted down it. */
function rowsOf(svg: string, kind: string): Array<{ size: number; y: number }>[] {
  const g = new RegExp(`<g data-kind="${kind}">([\\s\\S]*?)</g>`).exec(svg);
  if (!g) return [];
  const cols = new Map<string, Array<{ size: number; y: number }>>();
  for (const m of g[1]!.matchAll(/<text x="([\d.]+)" y="([\d.]+)"[^>]*font-size="([\d.]+)"/g)) {
    const x = Number(m[1]);
    const entry = { size: Number(m[3]), y: Number(m[2]) };
    const key = String(Math.round(x));
    if (!cols.has(key)) cols.set(key, []);
    cols.get(key)!.push(entry);
  }
  return [...cols.values()].map((c) => c.sort((a, b) => a.y - b.y));
}

test('no two rows of the elevation tables sit closer than a line box', () => {
  const p = deserializeProject(readFileSync(fixture(), 'utf8'));
  let checked = 0;
  for (let wall = 0; wall < 4; wall += 1) {
    const svg = elevationSvg(p, wall, {});
    for (const kind of ['elevation-unit-schedule', 'hardware']) {
      for (const col of rowsOf(svg, kind)) {
        for (let i = 1; i < col.length; i += 1) {
          const above = col[i - 1]!;
          const here = col[i]!;
          const need = Math.max(above.size, here.size) * LINE_BOX;
          assert.ok(here.y - above.y >= need, `wall ${wall + 1} ${kind}: a row at y=${here.y} is ${(here.y - above.y).toFixed(1)} under the one above it, and a ${Math.max(above.size, here.size).toFixed(0)}-unit line needs ${need.toFixed(1)}`);
          checked += 1;
        }
      }
    }
  }
  assert.ok(checked > 20, `the check must actually look at rows (saw ${checked})`);
});

test('a row is as tall as the text in it, from one number', () => {
  // 72 units is the unit table's cell size: its box measured 119.1 units on the page, and a row must clear that.
  assert.ok(rowPitch(72) > 72 * LINE_BOX, 'a row clears its own line box');
  assert.ok(rowPitch(72) > 119.1, 'and clears the box the face actually draws for 72 units');
  assert.equal(rowPitch(0), 0);
});
