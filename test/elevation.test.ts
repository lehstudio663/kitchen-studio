import assert from 'node:assert/strict';
import { test } from 'node:test';
import { allElevations, elevationSvg } from '../src/render2d/elevationSvg';
import { sampleKitchen } from '../src/model/sample';
import type { StraightUnit } from '../src/core/types';

const count = (svg: string, kind: string) => (svg.match(new RegExp(`data-kind="${kind}"`, 'g')) ?? []).length;
const countOf = (svg: string, kind: string, id: string) => (svg.match(new RegExp(`data-kind="${kind}" data-id="${id}"`, 'g')) ?? []).length;

test('one elevation per wall, each with the wall length and the ceiling height on it', () => {
  const p = sampleKitchen();
  const all = allElevations(p);
  assert.equal(all.length, 4);
  assert.ok(all[0]!.includes('4100'), 'north wall length');
  assert.ok(all[0]!.includes('2700'), 'ceiling height');
});

test('leaves and drawers on the elevation come from frontLayout, so they match the model', () => {
  const p = sampleKitchen();
  const north = elevationSvg(p, 0);
  const sink = p.units.find((u) => u.id === 'sink') as StraightUnit;
  assert.equal(countOf(north, 'leaf', 'sink'), 2, 'the sink has two leaves');
  const drawers = p.units.find((u) => u.id === 'b600') as StraightUnit;
  assert.equal(drawers.drawers, 3);
  // A sink unit's front is the fixed strip at the top and its doors under it, never a drawer band: that is
  // how he builds every sink unit (a 200 mm section round the pipe, two doors below). Changed on his word,
  // 21 Dec, after he said the app had his own sink unit wrong.
  assert.equal(countOf(north, 'sink-fixed-panel', 'sink'), 1, 'the fixed strip is drawn at the top of the sink');
  const withDrawers = { ...p, units: p.units.map((u) => (u.id === 'sink' ? { ...u, leaves: 3, drawers: 2, drawerAt: 'bottom' as const } : u)) };
  const after = elevationSvg(withDrawers, 0);
  assert.equal(countOf(after, 'leaf', 'sink'), 3, 'three leaves on the sink');
  assert.equal(countOf(after, 'drawer', 'sink'), 0, 'no drawer band on a sink unit');
  assert.equal(countOf(after, 'drawer', 'b600'), 3, 'three drawers on the drawer unit');
  assert.ok(sink.width === 900);
});

test('a window is drawn between its sill and its head, a door from the floor', () => {
  const p = sampleKitchen();
  const north = elevationSvg(p, 0);
  assert.equal(count(north, 'opening'), 1);
  assert.ok(north.includes('1500 × 1200'), 'window 1500 wide, 1200 tall between its sill and head');
  const east = elevationSvg(p, 1);
  assert.ok(east.includes('900 × 2100'), 'door');
});

test('wall units are drawn above the base units, at their own elevation', () => {
  const p = sampleKitchen();
  const north = elevationSvg(p, 0);
  assert.ok(count(north, 'unit') >= 6);
  const u = p.units.find((x) => x.id === 'u800') as StraightUnit;
  // His ruling of 29 Dec 2026: 930 of worktop plus a 570 gap is 1500.
  assert.equal(u.elevation, 1500);
  // 1500 + 800 = 2300, under the 2700 ceiling
  assert.ok(u.elevation + u.height < p.ceilingHeight);
});

test('the corner unit shows on both walls it touches, and nowhere else', () => {
  const p = sampleKitchen();
  assert.equal(count(elevationSvg(p, 0), 'corner'), 2, 'the base and the wall corner both land on wall 1');
  assert.equal(count(elevationSvg(p, 3), 'corner'), 2, 'and both end on wall 4');
  assert.equal(count(elevationSvg(p, 2), 'corner'), 0);
});

test('the wall drawing reads each unit own fronts, the same list the export carries', async () => {
  const { exportScene } = await import('../src/render3d/sceneExport');
  const { frontsOf } = await import('../src/core/fronts2');
  const p = sampleKitchen();
  const unit = p.units.find((u) => u.shape === 'straight')! as StraightUnit;
  const W = unit.width, H = unit.height;
  const edited = {
    ...p,
    units: p.units.map((u) => (u.id === unit.id
      ? { ...u, fronts: [
          { kind: 'drawer' as const, x: 2, y: 2, width: W - 4, height: 200, handle: 'bar' as const },
          { kind: 'drawer' as const, x: 2, y: 204, width: W - 4, height: 200, handle: 'bar' as const },
          { kind: 'leaf' as const, x: 2, y: 406, width: W - 4, height: H - 408, face: 'glass' as const, hinge: 'left' as const, handle: 'bar' as const },
        ] }
      : u)),
  };
  const svg = elevationSvg(edited, unit.wall);
  assert.equal(countOf(svg, 'drawer', unit.id), 2, 'two drawers, as set on the unit');
  assert.equal(countOf(svg, 'leaf', unit.id), 1, 'one leaf, as set on the unit');
  assert.ok(svg.includes('class="glass"'), 'the glass leaf keeps its glass face');
  const scene = exportScene(edited);
  const exported = scene.units3d.find((u) => u.id === unit.id)!;
  assert.deepEqual(exported.fronts, frontsOf(edited.units.find((u) => u.id === unit.id)!), 'the drawing and the export read the same fronts');
});

test('the sheet states its scale, and its own width agrees with it', () => {
  const p = sampleKitchen();
  const svg = elevationSvg(p, 0);
  const vb = /viewBox="([-\d.]+) ([-\d.]+) ([\d.]+) ([\d.]+)"/.exec(svg);
  const sc = /data-scale="(\d+)"/.exec(svg);
  const w = /width="([\d.]+)mm"/.exec(svg);
  assert.ok(vb && sc && w, 'a sheet without a scale is a picture, not a drawing');
  const scale = Number(sc[1]);
  // The printed width must be the drawing's width divided by the scale: that is what makes a 100% print true.
  // The width is printed to a tenth of a millimetre, so the rounding is a tenth of a millimetre on PAPER, which is
  // `scale / 10` drawing units: a fixed tolerance passed at 1:40 and failed at 1:75 for a sheet that was correct.
  assert.ok(Math.abs(Number(w[1]) * scale - Number(vb[3])) <= scale / 10 + 0.5, 'width in mm does not match the scale');
  // The number is pinned in an isolate so the bidi algorithm cannot re-order it; the words are what the test reads.
  const flat = svg.replace(/[\u200e\u200f\u061c\u202a-\u202e\u2066-\u2069]/g, '');
  // The drawing states its own scale and the page frame prints it: the elevation no longer writes the number into the
  // drawing, because a number written there is a number the frame had to read back and rewrite.
  assert.ok(/data-scale="\d+"/.test(svg), 'the sheet states its scale, so the frame can print it');
  assert.ok(!flat.includes('مقياس الواجهة'), 'the frame prints the scale, not the drawing');
  assert.ok(/data-scale="\d+"/.test(svg), 'the sheet declares the scale it is drawn at');
});

test('the scale is the largest standard one that still fits an A3 page', () => {
  const p = sampleKitchen();
  const svg = elevationSvg(p, 0);
  const vb = /viewBox="([-\d.]+) ([-\d.]+) ([\d.]+) ([\d.]+)"/.exec(svg)!;
  const scale = Number(/data-scale="(\d+)"/.exec(svg)![1]);
  const wMm = Number(vb[3]) / scale, hMm = Number(vb[4]) / scale;
  assert.ok(wMm <= 400 && hMm <= 277, `sheet ${wMm}x${hMm} mm does not fit A3`);
  const bigger = [10, 15, 20, 25, 30, 40, 50, 75].filter((s) => s < scale).pop();
  if (bigger) assert.ok(Number(vb[3]) / bigger > 400 || Number(vb[4]) / bigger > 277, `could have used 1:${bigger}`);
});

test('the title block says which client the sheet is for, and when it was printed', () => {
  // Two sheets of the same kitchen for two clients look identical without the client line, and a workshop holding
  // yesterday's print cannot tell it is stale without the date.
  const p = { ...sampleKitchen(), client: 'مطعم النخيل' };
  // The sheet isolates every Latin run, so the text is read with the invisible isolates stripped.
  const svg = elevationSvg(p, 0, { date: new Date(2026, 11, 22) }).replace(/[\u200e\u2066\u2069]/g, '');
  assert.ok(svg.includes('العميل: مطعم النخيل'), 'the client is printed with its label');
  assert.ok(svg.includes('التاريخ: 2026-12-22'), 'the print date is printed, zero-padded');
  const bare = elevationSvg(sampleKitchen(), 0, { date: new Date(2026, 0, 5) }).replace(/[\u200e\u2066\u2069]/g, '');
  assert.ok(bare.includes('العميل: —'), 'a project with no client prints a dash, not a blank line');
  assert.ok(bare.includes('التاريخ: 2026-01-05'), 'the date is zero-padded');
});
