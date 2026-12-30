import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cityRows } from '../src/render3d/city';
import { FRONT_BEVEL } from '../src/ui/ThreeView';

test('the door bevel stays small: at 3 mm it drew a bright line down every gap', () => {
  assert.ok(FRONT_BEVEL <= 0.0015, `bevel is ${FRONT_BEVEL}`);
});

test('every building behind the window has windows and shade under its roof', () => {
  const rows = cityRows();
  assert.equal(rows.length, 2, 'a far row and a near row: distance is a colour, not a size');
  for (const r of rows) {
    assert.ok(r.blocks.length > 4, 'a row is a street, not a board');
    for (const b of r.blocks) {
      assert.ok(b.windows.length >= 2 && b.windows.length <= 3, `a block has 2-3 windows, got ${b.windows.length}`);
      // A window inside its own building, never straddling the join with the next one.
      for (const w of b.windows) {
        assert.ok(w.x >= b.x && w.x + w.w <= b.x + b.w, 'window inside its block');
        assert.ok(w.y > b.y && w.y + w.h < b.y + b.h, 'window under the roof and above the ground');
      }
      // The shadow band sits just under the roof line, on the block's own width.
      assert.equal(b.shadow.x, b.x);
      assert.equal(b.shadow.w, b.w);
      assert.ok(b.shadow.y >= b.y && b.shadow.y <= b.y + 4, 'the shade starts at the roof line');
    }
  }
  // Deterministic: the same frame twice is the same picture.
  assert.deepEqual(cityRows(), cityRows());
});

test('the legend draws the plan\'s own symbols, not lookalikes, and covers what the plan draws', async () => {
  const { legendSvg } = await import('../src/render2d/legendSvg');
  const { createProject } = await import('../src/model/project');
  const p = createProject({ name: 'مطبخ', width: 4100, length: 3600 });
  const svg = legendSvg(p);
  // Ten rows, each one a miniature plan of one unit or opening: the shape in the key is the shape on the drawing.
  const rows = (svg.match(/data-kind="legend-row"/g) ?? []).length;
  assert.ok(rows >= 10, `ten rows, got ${rows}`);
  for (const label of ['وحدة سفلية', 'وحدة علوية', 'وحدة طويلة', 'بوتاجاز', 'شفاط', 'حوض', 'ركنة', 'فاصل', 'شباك', 'باب']) {
    assert.ok(svg.includes(label), `the key has a row for ${label}`);
  }
  // Every row is a nested plan, not a hand-drawn rectangle: the plan's own symbol groups are inside the page.
  assert.ok(/data-kind="appliance-symbol"|data-kind="dedicated-sink"/.test(svg), 'the symbols come from planSvg');
  // And the number rule is said out loud, once.
  assert.match(svg, /رقم الوحدة في جدول الوحدات/);
});
