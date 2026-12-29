import { test } from 'node:test';
import { cutListRows } from '../src/render2d/cutListSvg';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { migrateProject } from '../src/model/project';
import { buildScene } from '../src/render3d/scene';
import { slabFor, WORKTOP_UPSTAND, worktopUpstands, worktopOf, worktopSlabs, SINK_OVERHANG_MM } from '../src/core/worktop';
import { planSvg } from '../src/render2d/planSvg';
import { elevationSvg } from '../src/render2d/elevationSvg';
import { newUnitOr } from '../src/ui/logic';
import { finishesOf } from '../src/core/finish';

/**
 * The stone details he listed: the upstand («البازة») 100 mm high on the wall, and a sink unit's slab reaching 15 mm
 * past its front instead of the run's 20. Both are numbers from his own kitchens, and both are part of the worktop.
 */
const room = () => migrateProject({
  version: 1, id: 'p10', name: 'stone', room: [{ x: 0, y: 0 }, { x: 4000, y: 0 }, { x: 4000, y: 3000 }, { x: 0, y: 3000 }],
  ceilingHeight: 2800, wallThickness: 100, openings: [], columns: [], points: [], units: [
    { shape: 'straight', id: 'b1', name: 'سفلي', category: 'base', wall: 0, along: 0, width: 900, depth: 600, height: 820, elevation: 80 },
    { shape: 'straight', id: 'b2', name: 'سفلي ٢', category: 'base', wall: 0, along: 900, width: 900, depth: 600, height: 820, elevation: 80 },
  ],
  settings: { windowClearance: 0, minUnitWidth: 200 },
} as never);

test('the upstand is one strip per run, 100 mm high, standing on the worktop', () => {
  const p = room();
  const spans = worktopUpstands(p, 0);
  assert.equal(spans.length, 1, 'two touching units make one upstand, not two with a joint');
  assert.equal(spans[0]!.from, 0);
  assert.equal(spans[0]!.to, 1800);
  // Bedded 2 mm into the slab: two faces on the same plane leave a hairline that reads as a gap at phone size.
  assert.equal(spans[0]!.z0, 80 + 820 + 30 - 2, 'it starts on the slab, bedded 2 mm into it');
  assert.equal(spans[0]!.z1 - spans[0]!.z0, WORKTOP_UPSTAND.heightMm, 'and is 100 mm high');
  const scene = buildScene(p);
  const ups = scene.polygons.filter((q) => q.cue === 'upstand');
  assert.equal(ups.length, 1, 'and it is drawn once, as one closed strip');
  assert.equal(ups[0]!.z1, spans[0]!.z1, 'right up to its full height');
});

test('a sink unit slab reaches 15 mm past the front, the run 20', () => {
  const p = room();
  const sink = newUnitOr(p, 'sinkUnit', 0, 'حوض').unit!;
  const withSink = { ...p, units: [sink] };
  const slab = slabFor(withSink, sink)!;
  const front = Math.max(...slab.points.map((q) => q.y)) - Math.min(...slab.points.map((q) => q.y));
  const sinkDepth = sink.shape === 'straight' ? sink.depth : 600;
  assert.ok(Math.abs(front - (sinkDepth + SINK_OVERHANG_MM)) < 1, `the sink slab is depth + 15, got ${front}`);
  const run = slabFor(p, p.units[0]!)!;
  const runFront = Math.max(...run.points.map((q) => q.y)) - Math.min(...run.points.map((q) => q.y));
  assert.ok(Math.abs(runFront - (600 + 20)) < 1, `a plain run keeps 20, got ${runFront}`);
});

test('an integrated fridge gets its ventilation grille and the door above it', () => {
  const p = migrateProject({
    version: 1, id: 'p11', name: 'fridge', room: [{ x: 0, y: 0 }, { x: 4000, y: 0 }, { x: 4000, y: 3000 }, { x: 0, y: 3000 }],
    ceilingHeight: 2800, wallThickness: 100, openings: [], columns: [], points: [], units: [{
      shape: 'straight', id: 'f1', name: 'تلاجة', category: 'appliance', wall: 0, along: 0, width: 900, depth: 700,
      height: 1800, elevation: 0, integration: { grille: true, topDoor: true },
    }],
    settings: { windowClearance: 0, minUnitWidth: 200 },
  } as never);
  const scene = buildScene(p);
  const grille = scene.polygons.find((q) => q.cue === 'grille');
  assert.ok(grille, 'a built-in fridge has a grille');
  assert.equal(grille!.z1, 1800 - 20, 'at the top of the housing');
  assert.equal(grille!.z1 - grille!.z0, 100, 'and 100 mm tall');
  const top = scene.polygons.filter((q) => q.unitId === 'f1' && q.cue === 'front').find((q) => q.z0 >= 1800);
  assert.ok(top, 'and a small door above it, so the run closes to the ceiling');
  assert.ok(scene.polygons.some((q) => q.id.includes('topdoor-box')), 'hung on a cabinet, not floating over the unit');
});

test('the ceiling hood is a choice beside the wall hood, with no chimney', () => {
  const mk = (hoodKind: 'wall' | 'ceiling') => migrateProject({
    version: 1, id: 'p12', name: 'hood', room: [{ x: 0, y: 0 }, { x: 4000, y: 0 }, { x: 4000, y: 3000 }, { x: 0, y: 3000 }],
    ceilingHeight: 2800, wallThickness: 100, openings: [], columns: [], points: [], units: [{
      shape: 'straight', id: 'h1', name: 'شفاط', category: 'appliance', wall: 0, along: 0, width: 900, depth: 500,
      height: 700, elevation: 1450, hoodKind,
    }],
    settings: { windowClearance: 0, minUnitWidth: 200 },
  } as never);
  const wall = buildScene(mk('wall')).polygons;
  const ceiling = buildScene(mk('ceiling')).polygons;
  assert.ok(wall.some((q) => (q.id ?? '').includes('chimney')), 'the wall hood has its chimney');
  assert.equal(ceiling.some((q) => (q.id ?? '').includes('chimney')), false, 'the ceiling hood has none');
  assert.ok(ceiling.some((q) => (q.id ?? '').includes('pull-down-glass')), 'and it pulls down a glass panel instead');
});

test('three vegetable baskets, and an open bay with a mesh panel instead of a door', () => {
  const mk = (open: boolean) => migrateProject({
    version: 1, id: 'p13', name: 'baskets', room: [{ x: 0, y: 0 }, { x: 4000, y: 0 }, { x: 4000, y: 3000 }, { x: 0, y: 3000 }],
    ceilingHeight: 2800, wallThickness: 100, openings: [], columns: [], points: [], units: [{
      shape: 'straight', id: 'v1', name: 'خضار', category: 'base', wall: 0, along: 0, width: 600, depth: 600,
      height: 820, elevation: 80, doors: 1, baskets: { count: 3, open },
    }],
    settings: { windowClearance: 0, minUnitWidth: 200 },
  } as never);
  const closed = buildScene(mk(false)).polygons;
  const open = buildScene(mk(true)).polygons;
  assert.equal(closed.filter((q) => q.cue === 'basket').length, 3, 'three baskets');
  assert.ok(closed.some((q) => (q.cue ?? '').includes('front')), 'with a door in front of them');
  assert.equal(open.some((q) => (q.cue ?? '') === 'front'), false, 'an open bay has no door');
  assert.ok(open.some((q) => q.cue === 'mesh-panel'), 'and it carries a mesh panel on the side');
});

test('the 45° corner can carry drawer fronts instead of a door', () => {
  const mk = (mech: 'diagonal' | 'drawers') => migrateProject({
    version: 1, id: 'p14', name: 'corner45', room: [{ x: 0, y: 0 }, { x: 4000, y: 0 }, { x: 4000, y: 3000 }, { x: 0, y: 3000 }],
    ceilingHeight: 2800, wallThickness: 100, openings: [], columns: [], points: [], units: [{
      shape: 'corner', id: 'c1', name: 'ركنة ٤٥', category: 'base', vertex: 1, cornerKind: 'chamfer135',
      legA: 900, legB: 900, depthA: 600, depthB: 600, height: 820, elevation: 80, doors: 1, mech,
    }],
    settings: { windowClearance: 0, minUnitWidth: 200 },
  } as never);
  const door = buildScene(mk('diagonal')).polygons.filter((q) => q.unitId === 'c1' && (q.cue ?? '').includes('front'));
  const drawers = buildScene(mk('drawers')).polygons.filter((q) => q.unitId === 'c1' && (q.cue ?? '').includes('front'));
  assert.ok(door.length >= 1, 'the diagonal door is there');
  assert.ok(drawers.length > door.length, `the drawer face carries more fronts than one door (${drawers.length} vs ${door.length})`);
});

test('an open shelf column has no front, and a wall unit can carry a utensil rail', () => {
  const p = migrateProject({
    version: 1, id: 'p15', name: 'shelves', room: [{ x: 0, y: 0 }, { x: 4000, y: 0 }, { x: 4000, y: 3000 }, { x: 0, y: 3000 }],
    ceilingHeight: 2800, wallThickness: 100, openings: [], columns: [], points: [], units: [
      { shape: 'straight', id: 't1', name: 'عمود', category: 'tall', wall: 0, along: 0, width: 600, depth: 600, height: 2200, elevation: 0, openShelves: true },
      { shape: 'straight', id: 'w1', name: 'علوي', category: 'wall', wall: 1, along: 0, width: 900, depth: 350, height: 700, elevation: 1450, doors: 2, rail: true },
    ],
    settings: { windowClearance: 0, minUnitWidth: 200 },
  } as never);
  const scene = buildScene(p);
  assert.ok(scene.polygons.filter((q) => q.unitId === 't1' && q.cue === 'shelf').length >= 2, 'shelves up the column');
  assert.equal(scene.polygons.some((q) => q.unitId === 't1' && (q.cue ?? '') === 'front'), false, 'and no front on it');
  const rail = scene.polygons.find((q) => q.cue === 'utensil-rail');
  assert.ok(rail, 'the rail is on the wall under the unit');
  assert.ok(rail!.z1 < 1450, 'below the wall unit, where the tools hang');
});

test('the stone edge is round by default, square on request, and the 45° joint is on the plan', () => {
  const p = room();
  assert.equal(worktopOf(p).edge, 'round', 'his kitchens have an eased nose');
  const square = { ...p, worktop: { ...worktopOf(p), edge: 'square' as const } };
  assert.equal(worktopOf(square).edge, 'square');
  // A corner slab carries the 45° joint, a straight run does not.
  const withCorner = migrateProject({
    version: 1, id: 'p16', name: 'joint', room: [{ x: 0, y: 0 }, { x: 4000, y: 0 }, { x: 4000, y: 3000 }, { x: 0, y: 3000 }],
    ceilingHeight: 2800, wallThickness: 100, openings: [], columns: [], points: [], units: [{
      shape: 'corner', id: 'c1', name: 'ركنة', category: 'base', vertex: 1, cornerKind: 'chamfer135',
      legA: 900, legB: 900, depthA: 600, depthB: 600, height: 820, elevation: 80, doors: 1,
    }],
    settings: { windowClearance: 0, minUnitWidth: 200 },
  } as never);
  const svg = planSvg(withCorner, {});
  assert.ok(svg.includes('data-kind="stone-joint"'), 'the 45° cut is drawn on the corner slab');
  assert.ok(svg.includes('data-angle="45"'));
  const plain = planSvg(p, {});
  assert.equal(plain.includes('data-kind="stone-joint"'), false, 'a straight run has no joint');
});

test('the upstand stands ON the slab, with no gap, on his own kitchen', () => {
  const p = migrateProject(JSON.parse(readFileSync(new URL('./fixtures/user-kitchen-4100x3600.kcad.json', import.meta.url), 'utf8')));
  const slabs = new Map(worktopSlabs(p).map((s) => [s.unitId, s]));
  let checked = 0;
  for (const u of p.units) {
    if (u.shape !== 'straight' || u.wall === undefined) continue;
    const slab = slabs.get(u.id);
    if (!slab) continue;
    for (const sp of worktopUpstands(p, u.wall)) {
      assert.equal(sp.z0, slab.z1 - 2, `${u.name}: the upstand is bedded 2 mm into the slab, never floating above it`);
      checked += 1;
    }
  }
  assert.ok(checked > 0, 'the check ran on real units');
});

test('a cabinet is cut whatever it is called; an appliance is skipped whatever it is called', () => {
  // Three units were on the drawing with doors and had no rows on the cut list: the list decided by the unit's NAME,
  // and a base called «قاعدة تحت الشباك» or a wall called «علوي قلاب» read as an appliance. The category decides.
  const base = newUnitOr(room(), 'base', 0, 'قاعدة تحت الشباك ٦٠٠').unit!;
  const wall = newUnitOr(room(), 'wall', 0, 'علوي قلاب ٤٠٠').unit!;
  const project = { ...room(), units: [base, wall] };
  const labels = cutListRows(project).map((r) => r.label).join(' | ');
  assert.ok(labels.includes('قاعدة تحت الشباك'), 'a base cabinet named after the window is still cut');
  assert.ok(labels.includes('علوي قلاب'), 'and so is a wall cabinet');
  // And an appliance stays out of the list, whatever it is called.
  const fridge = newUnitOr(room(), 'appliance', 0, 'تلاجة').unit!;
  const only = cutListRows({ ...room(), units: [fridge] });
  assert.equal(only.length, 0, 'an appliance has no aluminium front to cut');
});

test('every row of the cut list says which units its pieces go to', () => {
  // Identical sizes are one row — that is how a workshop orders — but the row used to name only the first unit, so
  // three cabinets with the same door looked like three cabinets nobody cuts.
  const a = newUnitOr(room(), 'base', 0, 'قاعدة تحت الشباك ٦٠٠').unit!;
  const b = newUnitOr(room(), 'base', 0, 'قاعدة تانية').unit!;
  const rows = cutListRows({ ...room(), units: [a, b] });
  const joined = rows.map((r) => r.units.join('|')).join(' || ');
  assert.ok(joined.includes('قاعدة تحت الشباك ٦٠٠'), 'the first unit is named');
  assert.ok(joined.includes('قاعدة تانية'), 'and so is the second, on the same row');
});

test('the stone carries up the wall to the wall cabinets above it', () => {
  const p = room();
  const base = p.units[0]!;
  const withSplash = { ...p, units: [base, newUnitOr(p, 'wall', 0, 'علوي').unit!].filter(Boolean) as never[] };
  const scene = buildScene({ ...withSplash, units: (withSplash.units as never[]).map((u) => ({ ...(u as object), stoneSplash: true })) as never });
  const splash = scene.polygons.find((q) => q.cue === 'stone-splash');
  assert.ok(splash, 'the stone is drawn up the wall');
  const wallUnit = (withSplash.units as Array<{ category?: string; elevation?: number }>).find((u) => u.category === 'wall')!;
  assert.equal(splash!.z1, wallUnit.elevation, 'and stops under the wall cabinet, not at the ceiling');
});

test("the rising stone on the sheet is the slab's stone, at the numbers the 3D uses", () => {
  const p = room();
  const base = p.units[0]!;
  const wallUnit = newUnitOr(p, 'wall', 0, 'علوي').unit!;
  const withSplash = {
    ...p,
    units: [base, wallUnit].map((u) => ({ ...(u as object), stoneSplash: true })),
  } as never;
  const svg = elevationSvg(withSplash, 0);
  // One stone on the sheet: the rising slab takes the worktop's own class, so it cannot carry a second colour.
  const row = /<rect[^>]*data-kind="stone-splash"[^>]*>/.exec(svg)?.[0];
  assert.ok(row, 'the stone is on the elevation');
  assert.ok(row!.includes('class="work"'), 'and it is drawn as the worktop stone, not as a colour of its own');
  assert.equal(/#e6e0d4/i.test(row!), false, 'no hardcoded stone colour survives on the sheet');
  assert.ok(svg.includes(`.work{fill:${finishesOf(withSplash as never).worktop.colour};`), 'the worktop class carries the project stone');
  // …and the sheet's stone is the same height the 3D gives it: on top of the upstand, not on the worktop's face.
  const scene = buildScene(withSplash as never);
  const poly = scene.polygons.find((q) => q.cue === 'stone-splash')!;
  const h = Number(/height="([-\d.]+)"/.exec(row!)![1]);
  assert.ok(Math.abs(h - (poly.z1 - poly.z0)) < 1, `the sheet draws ${h} mm of stone, the 3D draws ${poly.z1 - poly.z0}`);
});
