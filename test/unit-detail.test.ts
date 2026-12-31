import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { migrateProject } from '../src/model/project';
import { unitRefs } from '../src/core/unitRef';
import { detailPageTitle, unitDetailNumbers, unitDetailSvg } from '../src/render2d/unitDetailSvg';
import { isSinkUnit } from '../src/core/baseDetails';
import { cornerFronts } from '../src/core/fronts';
import { frontsOf } from '../src/core/fronts2';

/**
 * One unit, detailed: the face with every front, the section through the depth, the plinth and the numbers a bench
 * needs. It reads the same model the elevation and the cut list read, so the three cannot disagree.
 */
const kitchen = () => migrateProject(JSON.parse(readFileSync(new URL('./fixtures/user-kitchen-4100x3600.kcad.json', import.meta.url), 'utf8')));

test('a unit detail draws the face, the fronts and the section', () => {
  const p = kitchen();
  const u = p.units.find((x) => x.shape === 'straight' && x.category === 'base')!;
  const svg = unitDetailSvg(p, u.id)!;
  assert.ok(svg.includes('data-kind="unit-detail"'));
  assert.ok(svg.includes('data-kind="detail-face"'), 'the face is drawn');
  assert.ok(svg.includes('data-kind="detail-section"'), 'and the section through the depth');
  assert.ok(svg.includes('الوش') && svg.includes('القطاع'));
  const n = unitDetailNumbers(p, u);
  assert.ok(n.widthMm > 0 && n.heightMm > 0 && n.depthMm > 0);
  assert.ok(n.fronts.length > 0, 'the fronts are listed with their own sizes');
});

test('every unit in his kitchen can be detailed', () => {
  const p = kitchen();
  let drawn = 0;
  for (const u of p.units) {
    // A separator is a board, not a cabinet: it is listed on the separators page instead of getting a sheet of its own.
    if (u.panel) { assert.equal(unitDetailSvg(p, u.id), null); continue; }
    const svg = unitDetailSvg(p, u.id);
    if (!svg) continue;
    drawn += 1;
    assert.ok(svg.includes(`data-id="${u.id}"`), `${u.name}: the sheet is the unit's own`);
  }
  assert.equal(drawn, p.units.filter((u) => !u.panel).length, 'no cabinet is left without a detail page');
});

test('a unit that is not in the project has no detail', () => {
  assert.equal(unitDetailSvg(kitchen(), 'nope'), null);
});

/**
 * The detail and the cut list must print the SAME door.
 *
 * The detail read `frontsOf()`, which answers an empty list for a corner, so it fell back to splitting the leg in two
 * and printed two 448×736 doors on a 135° corner whose one door is 418×814 — against every other page of the same PDF.
 */
test('a corner unit is detailed with its own leaves, the ones the cut list cuts', () => {
  const p = kitchen();
  const corner = p.units.find((u) => u.shape === 'corner' && u.elevation < 1000)!;
  const n = unitDetailNumbers(p, corner);
  const leaves = cornerFronts(corner);
  assert.equal(n.fronts.length, leaves.length, 'one detail row per real leaf');
  for (let i = 0; i < leaves.length; i += 1) {
    // The page carries the leaf's own size to a tenth of a millimetre: rounding it to a whole one made a 347.5 leaf
    // print as 348 and read as «the corner subtracts 2, not 2.5».
    assert.ok(Math.abs(n.fronts[i]!.widthMm - leaves[i]!.width) <= 0.05, 'the width the cut list cuts');
    assert.ok(Math.abs(n.fronts[i]!.heightMm - leaves[i]!.height) <= 0.05, 'and the height');
  }
});

test('every front is drawn where the unit draws it, inside the face', () => {
  const p = kitchen();
  for (const u of p.units) {
    const svg = unitDetailSvg(p, u.id);
    if (!svg) continue;
    const face = /<rect x="([\d.]+)" y="[\d.]+" width="([\d.]+)" height="[\d.]+" fill="#f6f3ec"/.exec(svg);
    assert.ok(face, `${u.name}: the face is drawn`);
    const faceX = Number(face[1]);
    const faceW = Number(face[2]);
    const n = unitDetailNumbers(p, u);
    const scale = faceW / Math.max(1, n.widthMm);
    const rects = [...svg.matchAll(/<rect x="([\d.]+)" y="[\d.]+" width="([\d.]+)" height="[\d.]+" fill="none" stroke="#5b6670"/g)];
    assert.equal(rects.length, n.fronts.length, `${u.name}: one rect per front`);
    const drawn = rects.map((m) => Number(m[1])).sort((a, b) => a - b);
    const expected = n.fronts.map((f) => faceX + f.xMm * scale).sort((a, b) => a - b);
    drawn.forEach((x, i) => assert.ok(Math.abs(x - expected[i]!) < 3, `${u.name}: front ${i} sits at its own offset (${x} vs ${expected[i]})`));
    // Nothing may be drawn outside the face: a leaf that lands on the section is off the sheet on paper.
    for (const m of rects) {
      const x = Number(m[1]);
      const w = Number(m[2]);
      assert.ok(x >= faceX - 1 && x + w <= faceX + faceW + 1, `${u.name}: a front stays inside the face (${x}..${x + w} vs ${faceX}..${faceX + faceW})`);
    }
  }
});

test('a sink unit draws its two doors under the fixed strip, not beside the unit', () => {
  const p = kitchen();
  const sink = p.units.find((u) => isSinkUnit(u));
  if (!sink) return;
  const n = unitDetailNumbers(p, sink);
  const strip = n.fronts.find((f) => f.kind === 'panel' || f.kind === 'بانل')!;
  const doors = n.fronts.filter((f) => f.kind === 'leaf' || f.kind === 'ضلفة');
  assert.ok(strip && doors.length >= 2, `the sink has a strip and its doors (${doors.length})`);
  // The doors hang UNDER the strip: they start where the strip starts and sit side by side, they do not queue up
  // after it — which is what put them past the face and into the section on the old sheet.
  assert.equal(doors[0]!.xMm, strip.xMm, 'the first door starts with the strip');
  assert.ok(doors[1]!.xMm > doors[0]!.xMm, 'the second door stands beside the first');
  for (const d of doors) assert.ok(d.widthMm < n.widthMm, 'a door is narrower than the unit');
});

test('the detail page declares its scale, and the page frame is what prints it', () => {
  const p = kitchen();
  const svg = unitDetailSvg(p, p.units[0]!.id)!;
  assert.ok(/data-scale="[\d.]+"/.test(svg));
  // One title, one scale line. The drawing used to print «مقياس التفصيل: 1:20» at the bottom of its canvas — a number
  // that was not the scale the page was printed at, and the only ink down there, so it stretched the measured ink to
  // the full height of the canvas and the drawing printed in the top half of the paper. The frame prints the scale
  // the fit produced, in its own footer band.
  assert.ok(!svg.includes('مقياس التفصيل'));
  // The code comes first, then the name: the positions table, the door schedule and this page all carry it.
  const u0 = p.units[0]!;
  const ref0 = unitRefs(p).get(u0.id);
  assert.equal(detailPageTitle(p, u0.id), `تفصيل وحدة — ${ref0 ? `${ref0} · ` : ''}${u0.name} (${unitDetailNumbers(p, u0).widthMm}×${unitDetailNumbers(p, u0).heightMm})`);
});

test('the section carries the carcass: panel thickness, back, every shelf at its height and the hinges', () => {
  const p = kitchen();
  const u = p.units.find((x) => x.shape === 'straight' && !x.panel && (x.shelves ?? 0) >= 1)!;
  const n = unitDetailNumbers(p, u);
  assert.equal(n.panelMm, 18);
  assert.equal(n.backMm, 18);
  assert.equal(n.shelfHeightsMm.length, Math.round(u.shelves ?? 0), 'one height per shelf');
  const bottom = n.plinthMm + n.panelMm;
  const top = u.height - n.panelMm;
  for (const h of n.shelfHeightsMm) assert.ok(h > bottom && h < top, `shelf at ${h} sits in the clear opening ${bottom}..${top}`);
  for (let i = 1; i < n.shelfHeightsMm.length; i += 1) assert.ok(n.shelfHeightsMm[i]! > n.shelfHeightsMm[i - 1]!, 'bottom to top');
  const svg = unitDetailSvg(p, u.id)!;
  assert.equal((svg.match(/data-kind="detail-shelf"/g) ?? []).length, n.shelfHeightsMm.length);
  assert.match(svg, /data-kind="detail-back"/);
  assert.match(svg, /data-kind="detail-top-panel"/);
  assert.match(svg, /data-kind="detail-bottom-panel"/);
  assert.ok(n.hinges.length > 0, 'a leaf has hinges');
  const leaf = frontsOf(u).find((f) => f.kind === 'leaf')!;
  assert.ok(Math.abs(n.hinges[0]!.fromBottomMm - (leaf.y + 100)) < 1, 'the bottom hinge is 100 from the leaf bottom');
  assert.ok(Math.abs(n.hinges[0]!.fromTopMm - (leaf.y + leaf.height - 100)) < 1, 'the top hinge is 100 from the leaf top');
  assert.equal((svg.match(/data-kind="detail-hinge"/g) ?? []).length, 2);
});

test('the panel thickness is the unit\'s own, and the section prints it', () => {
  const p = kitchen();
  const u = p.units.find((x) => x.shape === 'straight' && !x.panel)!;
  assert.equal(unitDetailNumbers(p, u).panelMm, 18, 'a unit with no field is built from 18');
  const thick = { ...u, panelThickness: 25 };
  const p2 = { ...p, units: p.units.map((x) => (x.id === u.id ? thick : x)) };
  const n = unitDetailNumbers(p2, thick);
  assert.equal(n.panelMm, 25, 'the unit says 25');
  assert.equal(n.backMm, 25, 'the back follows the same board');
  const svg = unitDetailSvg(p2, u.id)!;
  assert.match(svg, /data-kind="detail-panel-label"/);
  assert.ok(svg.includes('25'), 'the section states 25 mm');
  assert.ok(!svg.includes('سمك البانل 18'), 'and not the old constant');
});

test('the hinge label states the hinge\'s own height on the leaf', () => {
  const p = kitchen();
  const u = p.units.find((x) => x.shape === 'straight' && !x.panel && frontsOf(x).some((f) => f.kind === 'leaf'))!;
  const n = unitDetailNumbers(p, u);
  const svg = unitDetailSvg(p, u.id)!;
  const printed = Math.round(n.hinges[0]!.fromBottomMm);
  // The label goes through bidi(), which puts invisible marks round the number: strip them before comparing.
  const plain = svg.replace(/[\u200e\u200f\u2066-\u2069]/g, '');
  // Two lines since 0052: the words were 35 mm wide in the callout column, and the column that had to hold them was
  // the widest thing on the page - it held every detail page a scale step below what the drawing needed. The hinge is
  // still named with its own height and still says which bottom it is measured from; the sentence is just set on two.
  assert.ok(plain.includes(`مفصلة ${printed}`), `the label says ${printed}, not the 100 it was placed at`);
  assert.ok(plain.includes('من قاع الوحدة'), 'and says which bottom the height is measured from');
});
