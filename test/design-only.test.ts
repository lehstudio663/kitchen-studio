import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { designTakeoffCsv, DESIGN_ONLY_AR, type TakeoffLabels } from '../src/core/takeoff';
import { cutListSvg } from '../src/render2d/cutListSvg';
import { elevationSvg } from '../src/render2d/elevationSvg';
import { migrateProject } from '../src/model/project';
import { strings } from '../src/ui/strings';

/**
 * He sells design, not fabrication. Every sheet and every file that carries sizes has to say so on its own, because
 * a sheet reaches a workshop without him standing next to it.
 */
const fixture = JSON.parse(readFileSync(new URL('./fixtures/user-kitchen-4100x3600.kcad.json', import.meta.url), 'utf8'));
const project = migrateProject(fixture);
const date = new Date('2026-12-28T00:00:00Z');

test('every elevation says it is indicative and not for cutting', () => {
  for (let wall = 0; wall < project.room.length; wall += 1) {
    const svg = elevationSvg(project, wall, { date });
    assert.ok(svg.includes('data-kind="sheet-band"'), `wall ${wall} carries the mark`);
    assert.ok(svg.includes(DESIGN_ONLY_AR), `wall ${wall} states it in words`);
  }
});

test('the cut list page says it is indicative and not for cutting', () => {
  const svg = cutListSvg(project, { date });
  assert.ok(svg.includes(DESIGN_ONLY_AR), 'the page carries the mark');
  // and the mark sits above the table, not through it
  const band = /<text x="[\d.]+" y="([\d.]+)"[^>]*>استرشادي/.exec(svg);
  assert.ok(band, 'the mark is a line of its own');
  const firstRow = /<text x="[\d.]+" y="([\d.]+)"[^>]*>البار<\/text>/.exec(svg);
  if (firstRow) assert.ok(Number(band![1]) < Number(firstRow[1]), 'the mark is above the column headings');
});

test('the takeoff file opens with the mark and repeats it in every row', () => {
  const t = strings('ar');
  const labels: TakeoffLabels = {
    title: t.takeoff, disclaimer: t.takeoffDisclaimer, unit: t.takeoffUnit, part: t.takeoffPart, kind: t.takeoffKind,
    width: t.takeoffWidth, height: t.takeoffHeight, thickness: t.takeoffThick, nominal: t.takeoffNominal, total: t.takeoffTotal,
    omitted: t.takeoffOmitted, band: t.takeoffBand, usage: t.takeoffUsage,
    kinds: { leaf: t.takeoffLeaf, drawer: t.takeoffDrawer, panel: t.takeoffPanel, separator: t.takeoffSeparator },
  };
  const csv = designTakeoffCsv(project, labels);
  const lines = csv.replace(/^\ufeff/, '').split('\r\n').filter((l) => l.length > 0);
  assert.ok(lines[0]!.startsWith(`"${DESIGN_ONLY_AR}"`), 'the first line of the file is the mark');
  // The heading row names the column, and every row under it fills it: a row copied on its own still says what it is.
  assert.ok(lines.some((l) => l.includes(`"${t.takeoffUsage}"`)), 'the column has a heading');
  const rows = lines.filter((l) => l.includes(`"${DESIGN_ONLY_AR}"`));
  assert.ok(rows.length > 3, `the mark is on the first line and on every piece row (${rows.length} lines)`);
  const pieces = lines.filter((l) => /"(ضلفة|وش درج|وش ثابت|فاصل)"/.test(l));
  assert.ok(pieces.length > 0, 'the file has piece rows');
  for (const row of pieces) assert.ok(row.endsWith(`"${DESIGN_ONLY_AR}"`), `row without the mark: ${row}`);
});
