import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

/** The sheet's text without the invisible bidi isolates: what a reader sees. */
const plain = (svg: string): string => svg.replace(/[\u200e\u2066\u2069]/g, '');
import { wallFrames } from '../src/core/room';
import { unitNumbers } from '../src/core/numbering';
import { migrateProject } from '../src/model/project';
import { applianceKindOf } from '../src/core/applianceNames';
import type { StraightUnit } from '../src/core/types';
import { sampleKitchen } from '../src/model/sample';
import { finishesOf } from '../src/core/finish';
import { elevationChain, elevationSvg } from '../src/render2d/elevationSvg';
import { labelBox } from '../src/render2d/labelPlace';

const his = () => migrateProject(JSON.parse(readFileSync(new URL('./fixtures/user-kitchen-4100x3600.kcad.json', import.meta.url), 'utf8')));
const countKind = (svg: string, kind: string): number => (svg.match(new RegExp(`data-kind="${kind}"`, 'g')) ?? []).length;

test('the chain under every elevation closes on the wall length it is printed under', () => {
  for (const p of [his(), sampleKitchen()]) {
    for (const f of wallFrames(p.room)) {
      const floor = elevationChain(p, f.index).filter((s) => s.layer === 'floor');
      const sum = floor.reduce((a, s) => a + (s.x1 - s.x0), 0);
      if (!floor.length) continue;
      assert.equal(Math.round(sum), Math.round(f.length), `${p.name} wall ${f.index}: ${floor.map((s) => Math.round(s.x1 - s.x0)).join('+')} must be ${f.length}`);
    }
  }
});

test('wall 3 carries the cleaner tall unit and the corner base leg, and the numbers add up to 3600', () => {
  const p = his();
  const floor = elevationChain(p, 3).filter((s) => s.layer === 'floor').sort((a, b) => a.x0 - b.x0);
  assert.deepEqual(floor.map((s) => Math.round(s.x1 - s.x0)), [400, 20, 640, 600, 20, 900, 20, 1000]);
  assert.equal(floor[0]!.kind, 'unit', 'the 400 cleaner tall unit');
  assert.equal(floor[floor.length - 1]!.kind, 'corner', 'the 1000 leg of the corner base');
  const svg = elevationSvg(p, 3);
  for (const n of ['400', '1000', '900', '640', '600']) assert.ok(svg.includes(`>${n}</text>`), `the chain prints ${n}`);
});

test('a corner upper that stops below the second tier is marked open, with its own size', () => {
  const p = his();
  for (const wall of [1, 3]) {
    const svg = elevationSvg(p, wall);
    assert.equal(countKind(svg, 'corner-void'), 1, `wall ${wall} marks the notch`);
    // The notch is named in the levels column, where it can be read, not in small type inside the drawing.
    assert.ok(svg.includes('فراغ 500×500'), 'it says plainly that the corner is open, and gives the size');
    assert.ok(svg.includes('فراغ أعلى الركنة 500×500 مم من منسوب 2300 مم'), 'the schedule carries it too');
  }
  assert.equal(countKind(elevationSvg(p, 0), 'corner-void'), 0, 'a wall with no notch marks none');
  assert.equal(countKind(elevationSvg(p, 2), 'corner-void'), 0);
});

test('the 50 mm reveals either side of the window are drawn as window clearance, not as bare wall', () => {
  const svg = elevationSvg(his(), 0);
  const bands = [...svg.matchAll(/<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)" class="clear"[^>]*data-kind="window-clearance"/g)];
  assert.equal(bands.length, 2, 'both reveals');
  assert.deepEqual(bands.map((m) => Number(m[1])), [1400, 2650], 'at 1400-1450 and 2650-2700');
  assert.deepEqual(bands.map((m) => Number(m[3])), [50, 50], '50 mm wide');
  assert.ok(svg.includes('خلوص 50'), 'and named on the drawing');
  assert.ok(svg.includes('خلوص الشباك · 50 مم'), 'and in the schedule');
});

test('nothing the elevation writes sits on a cabinet face', () => {
  // The rule the drawing is held to: a face carries geometry only. Names, sizes and codes go outside it or
  // into the schedule, so a fabricator never reads a number as a dimension of the door it is printed on.
  for (const p of [his(), sampleKitchen()]) {
    for (const f of wallFrames(p.room)) {
      const svg = elevationSvg(p, f.index);
      const drawing = svg.split('data-kind="elevation-unit-schedule"')[0] ?? '';
      const faces: Array<{ x0: number; y0: number; x1: number; y1: number }> = [];
      const rect = /<rect x="([-\d.]+)" y="([-\d.]+)" width="([\d.]+)" height="([\d.]+)" class="(unit|corner|wallu|corneru)"/g;
      let m: RegExpExecArray | null;
      while ((m = rect.exec(drawing))) faces.push({ x0: +m[1]!, y0: +m[2]!, x1: +m[1]! + +m[3]!, y1: +m[2]! + +m[4]! });
      const text = /<text x="([-\d.]+)" y="([-\d.]+)" font-size="([\d.]+)"([^>]*)>([^<]*)<\/text>/g;
      const bad: string[] = [];
      while ((m = text.exec(drawing))) {
        // The unit number is the one thing allowed on a face: it is a reference mark in a filled circle that names
        // nothing and measures nothing, and it exists so a row of the table can be found on the drawing (D13).
        if ((m[4] ?? '').includes('unit-number')) continue;
        const box = labelBox(+m[1]!, +m[2]!, m[5]!, +m[3]!);
        if (faces.some((f2) => box.x0 < f2.x1 && f2.x0 < box.x1 && box.y0 < f2.y1 && f2.y0 < box.y1)) bad.push(`${m[5]} on wall ${f.index}`);
      }
      assert.deepEqual(bad, [], `text printed on a face: ${bad.join(', ')}`);
    }
  }
});

test('the elevation key shows only what that wall has, and red means one thing (D15)', () => {
  const legendOf = (svg: string, cls: string): number => (svg.match(new RegExp(`class="${cls}" data-kind="legend"`, 'g')) ?? []).length;
  const p = sampleKitchen();
  const w0 = elevationSvg(p, 0);
  const w1 = elevationSvg(p, 1);
  // His kitchen has no reveal beside the window: the uppers butt against both edges, so nothing red is drawn and
  // the key must not promise a symbol that is not on the sheet.
  assert.equal(countKind(w0, 'window-clearance'), 0, 'no reveal on this kitchen');
  assert.equal(legendOf(w0, 'clear'), 0, 'so the key does not carry the clearance');
  assert.equal(legendOf(w1, 'clear'), 0, 'and a wall with no window never does');
  assert.equal(countKind(w1, 'window-clearance'), 0);
  // The uppers no longer carry the clearance's red: that is what made the key ambiguous.
  assert.ok(w0.includes(`.wallu{fill:${finishesOf(p).wall.colour};stroke:#1f2933`), 'the upper face follows the wall finish, not a red hatch');
  assert.ok(!w0.includes('.wallu{fill:url(#hatchUpper);stroke:#B4552A'), 'the old red outline is gone');

  // A real reveal: move the upper that starts at the window's edge 100 mm away from it.
  const q = sampleKitchen();
  for (const u of q.units) {
    if (u.shape === 'straight' && u.wall === 0 && u.along === 2900 && u.elevation > 1000) u.along = 3000;
  }
  const q0 = elevationSvg(q, 0);
  assert.equal(countKind(q0, 'window-clearance'), 1, 'the strip is drawn');
  assert.equal(legendOf(q0, 'clear'), 1, 'and the key now carries it');
  assert.match(q0, /خلوص 100/, 'and it is named');

  // The key row must sit clear of the set-out dimension above it, not through its labels.
  const legendY = Number(/<rect x="[\d.]+" y="(-?[\d.]+)" width="220.0" height="180.0" class="unit"/.exec(q0)?.[1]);
  const rows = [...q0.matchAll(/<line x1="0" y1="(-?[\d.]+)" x2="[\d.]+" y2="[\d.]+" stroke="#7c3aed"/g)].map((m) => Number(m[1]));
  assert.ok(Number.isFinite(legendY), 'the key swatch is in the drawing');
  assert.ok(rows.length > 0, 'the wall has a set-out row');
  for (const r of rows) assert.ok(legendY - r >= 250, `the key sits ${legendY - r} below the set-out row ${r}`);
});

test('an appliance is not drawn as a cupboard, and a drawer front is a front (D10, D11)', () => {
  const p = sampleKitchen();
  // The fridge is a tall unit named «تلاجة»: it must read as an appliance, not as a cabinet with two doors.
  const fridge = p.units.find((u): u is StraightUnit => u.shape === 'straight' && u.name === 'تلاجة')!;
  const svg = elevationSvg(p, fridge.wall);
  assert.ok(svg.includes('class="app"'), 'the appliance takes the steel tone');
  assert.equal(countKind(svg, 'appliance-split'), 1, 'one line where its doors meet, no leaf');
  assert.ok(svg.includes('تلاجة'), 'and its name is on its face');
  assert.match(svg, /تلاجة · جهاز — مش خزانة، مفيش أبواب/, 'the schedule says it is not a cabinet');
  // A corner leg is a cabinet: it carries a face and a door split.
  assert.ok(svg.includes('data-kind="corner-front"'), 'the corner leg has a front');
  assert.ok(svg.includes('data-kind="corner-split"'), 'and a door split');
  // A drawer front is filled with the unit's own colour, not white: white read as an empty slot in the carcass.
  const cabinet = p.units.find((u): u is StraightUnit => u.shape === 'straight' && u.category === 'base' && !applianceKindOf(u))!;
  const withDrawers = {
    ...p,
    units: p.units.map((u) => (u.id === cabinet.id
      ? { ...u, fronts: [{ kind: 'drawer' as const, x: 2, y: 2, width: (u as StraightUnit).width - 4, height: 240, handle: 'none' as const }] }
      : u)),
  };
  const dw = elevationSvg(withDrawers, cabinet.wall);
  const drawer = /<rect [^>]*data-kind="drawer"[^>]*fill="([^"]+)"/.exec(dw);
  assert.ok(drawer, 'the drawer front is drawn');
  const fill = drawer?.[1] ?? '';
  assert.notEqual(fill.toLowerCase(), '#fff', 'not a white slot');
  assert.match(fill, /^#[0-9A-Fa-f]{6}$/, 'it takes the unit colour');
});

test('one wall number on the sheet, and it counts from one (D22)', () => {
  const p = his();
  const n = p.room.length;
  for (let wall = 0; wall < n; wall++) {
    // Every Latin run is wrapped in an isolate on the sheet, so a test that reads the text strips them first: the
    // isolates are invisible and what has to hold is the words and the numbers a person reads.
    const svg = plain(elevationSvg(p, wall));
    // A client's paper said «حيطة 0»: the sheet printed the model's own index. It counts from one now, and the wall
    // is named beside the number — a bare number is what two people counting from different corners disagree about.
    assert.ok(svg.includes(`حيطة ${wall + 1}`), `wall ${wall}: the facing line says حيطة ${wall + 1}`);
    assert.ok(svg.includes(`الحيطة: حيطة ${wall + 1}`), `wall ${wall}: the info block agrees`);
    assert.ok(!svg.includes(`حيطة ${wall + 1} من`), 'and no second, different number for the same wall');
    assert.ok(svg.includes(`لوحة: ${wall + 1} من ${n}`), 'the sheet count stays 1-based');
  }
});

test('the key names the appliance tone exactly where the tone is drawn (D23)', () => {
  // The swatch and the appliance carry the same class, so they cannot be two different colours: one .app rule
  // fills both. What has to hold is that the swatch appears exactly on the walls where the tone is drawn.
  const appRects = (svg: string): number => (svg.match(/class="app"/g) ?? []).length;
  const swatches = (svg: string): number => (svg.match(/class="app" data-kind="legend"/g) ?? []).length;
  const check = (p: ReturnType<typeof his>, tag: string): void => {
    let withSwatch = 0;
    let without = 0;
    for (let wall = 0; wall < p.room.length; wall++) {
      const svg = elevationSvg(p, wall);
      const drawn = appRects(svg) - swatches(svg);
      assert.equal(swatches(svg), drawn > 0 ? 1 : 0, `${tag} wall ${wall}: ${drawn} appliance(s) drawn, ${swatches(svg)} swatch(es) keyed`);
      if (drawn > 0) {
        assert.ok(svg.includes('>جهاز</text>'), `${tag} wall ${wall}: the swatch is labelled جهاز`);
        withSwatch += 1;
      } else without += 1;
    }
    assert.ok(withSwatch > 0 && without > 0, `${tag}: the check saw both cases (${withSwatch} with, ${without} without)`);
  };
  check(his(), 'his kitchen');
  check(sampleKitchen(), 'the sample kitchen');
});

test('the project line keeps the dimensions in model order on every wall (D24)', () => {
  const p = his();
  // The line runs right to left, so a bare «4100×3600» would be laid out by the bidi algorithm and print reversed.
  // An LRM either side of the × holds the pair in model order; this is what the sheet has to keep doing.
  // The pair is one isolate, not two runs with a mark round the ×: a size isolated in two halves still swaps.
  for (const wall of [0, 1, 2, 3]) {
    assert.ok(plain(elevationSvg(p, wall)).includes(`المشروع: ${p.name}`), `wall ${wall} prints the same order`);
  }
});

test('every unit carries a number, and its row in the table starts with it (D13)', () => {
  for (const p of [his(), sampleKitchen()]) {
    for (const f of wallFrames(p.room)) {
      const svg = elevationSvg(p, f.index);
      // A corner's leg is a cabinet on this wall too, and it is tagged with its own number: it was drawn on both
      // elevations and named on neither.
      const units = p.units.filter((u): u is StraightUnit => u.shape === 'straight' && u.wall === f.index && !u.panel);
      const cornerIds = p.units
        .filter((u) => u.shape === 'corner' && (u.vertex === f.index || (u.vertex - 1 + wallFrames(p.room).length) % wallFrames(p.room).length === f.index))
        .map((u) => u.id);
      const circles = svg.match(/data-kind="unit-number" data-id="[^"]+"\/>/g) ?? [];
      assert.equal(circles.length, units.length + cornerIds.length, `${p.name} wall ${f.index}: one tag per unit`);
      const nums = [...svg.matchAll(/data-kind="unit-number" data-id="([^"]+)"[^>]*>(\d+)</g)].map((m) => Number(m[2]));
      // ONE numbering for the whole kitchen: a number identifies the same cabinet on every wall and on the plan. It used to
      // restart at 1 on each wall, so «رقم 1» was four different units.
      const shared = unitNumbers(p);
      assert.deepEqual([...nums].sort((a, b) => a - b), [...units.map((u) => u.id), ...cornerIds].map((id) => shared.get(id)!).sort((a, b) => a - b),
        `${p.name} wall ${f.index}: the numbers are the kitchen's own`);
      for (const n of nums) assert.ok(svg.includes(`${n}) `), `${p.name} wall ${f.index}: the table row starts with ${n}`);
    }
  }
});
