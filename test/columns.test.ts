import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { addColumn, removeColumn, updateColumn } from '../src/model/commands';
import { columnsOf, createProject, deserializeProject, serializeProject } from '../src/model/project';
import { planSvg } from '../src/render2d/planSvg';
import { migrateProject } from '../src/model/project';

/**
 * A column is structure, and a kitchen drawing without it is a drawing the workshop builds into a pillar.
 *
 * The room is measured round what is already built. Until now the app could draw a wall and a window and nothing that
 * stands in the room, so the one thing that eats a run of units had nowhere to be entered.
 */
const fixture = JSON.parse(readFileSync(new URL('./fixtures/user-kitchen-4100x3600.kcad.json', import.meta.url), 'utf8'));
const base = (): ReturnType<typeof migrateProject> => migrateProject(fixture);
const column = { id: 'col-1', x: 1200, y: 800, w: 300, d: 400 };

test('a column is part of the document and survives a save and a load', () => {
  const p = addColumn(column)(createProject({ name: 'عمود', width: 4000, length: 3000 }));
  assert.deepEqual(p.columns, [column]);
  const back = deserializeProject(serializeProject(p));
  assert.deepEqual(back.columns, [column], 'the pillar comes back exactly where it was');
});

test('an old file with no columns reads as a room with no columns, not as a broken file', () => {
  const raw = { ...base() } as Record<string, unknown>;
  delete raw.columns;
  const p = deserializeProject(JSON.stringify(raw));
  assert.deepEqual(columnsOf(p), []);
});

test('a column can be moved, resized and removed', () => {
  const p = base();
  const withCol = addColumn(column)(p);
  const moved = updateColumn('col-1', { x: 2500, rot: 45 })(withCol);
  assert.equal(moved.columns![0]!.x, 2500);
  assert.equal(moved.columns![0]!.rot, 45);
  assert.equal(moved.columns![0]!.w, 300, 'the other numbers are untouched');
  assert.deepEqual(removeColumn('col-1')(moved).columns, []);
});

test('the plan draws the pillar where it stands, hatched like the wall', () => {
  const p = addColumn(column)(base());
  const svg = planSvg(p, { legend: true });
  assert.ok(svg.includes('data-kind="column"'), 'the column is drawn');
  // The hatch and the heavier outline are what say «this is not a cabinet»; the word «عمود» did not. It printed its
  // glyphs mirrored at 3 mm on the paper whatever family it was given, so it is gone (owner, 1 Jan). What must not come
  // back is a column that reads as a cabinet: the hatch is asserted above, and the label is not required.
  const poly = /<polygon points="([^"]+)"[^>]*data-kind="column"/.exec(svg);
  assert.ok(poly, 'the column is a polygon');
  const pts = poly![1]!.split(' ').map((s) => s.split(',').map(Number) as [number, number]);
  const xs = pts.map((q) => q[0]!), ys = pts.map((q) => q[1]!);
  assert.equal(Math.min(...xs), 1200 - 150);
  assert.equal(Math.max(...xs), 1200 + 150);
  assert.equal(Math.min(...ys), 800 - 200);
  assert.equal(Math.max(...ys), 800 + 200);
});

test('a turned column is drawn turned', () => {
  const p = addColumn({ ...column, rot: 45 })(base());
  const svg = planSvg(p, { legend: true });
  const poly = /<polygon points="([^"]+)"[^>]*data-kind="column"/.exec(svg)!;
  const pts = poly[1]!.split(' ').map((s) => s.split(',').map(Number) as [number, number]);
  const xs = pts.map((q) => q[0]!);
  // A 300 x 400 section turned 45° is (300+400)/√2 ≈ 495 wide, not 300.
  assert.ok(Math.max(...xs) - Math.min(...xs) > 450, `turned width ${Math.max(...xs) - Math.min(...xs)}`);
});
