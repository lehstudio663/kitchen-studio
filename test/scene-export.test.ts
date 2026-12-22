import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { frontsOf } from '../src/core/fronts2';
import { setWallLength } from '../src/core/room';
import { unitFootprint, unitZ } from '../src/core/units';
import { createProject, migrateProject } from '../src/model/project';
import { sampleKitchen } from '../src/model/sample';
import { exportScene, sceneJson } from '../src/render3d/sceneExport';

const load = () => migrateProject(JSON.parse(readFileSync(new URL('./fixtures/user-kitchen-3000x2400.kcad.json', import.meta.url), 'utf8')));

test('the scene export carries every unit of his kitchen, with its fronts', () => {
  const p = load();
  const doc = exportScene(p);
  assert.equal(doc.format, 'kcad-scene');
  assert.equal(doc.units, 'mm');
  assert.equal(doc.units3d.length, p.units.length);
  for (const u of p.units) {
    const out = doc.units3d.find((q) => q.id === u.id);
    assert.ok(out, `${u.name} is exported`);
    assert.equal(out!.fronts.length, frontsOf(u).length, `${u.name} fronts`);
    const [z0, z1] = unitZ(u);
    assert.equal(out!.z0, z0);
    assert.equal(out!.z1, z1);
  }
});

test('a straight unit exports a frame and a size that reproduce its own footprint, within 0.1 mm', () => {
  const p = load();
  const doc = exportScene(p);
  for (const out of doc.units3d.filter((u) => u.frame)) {
    const pts = unitFootprint(p.room, p.units.find((u) => u.id === out.id)!);
    const xs = pts.map((q) => q.x);
    const ys = pts.map((q) => q.y);
    const extentX = Math.max(...xs) - Math.min(...xs);
    const extentY = Math.max(...ys) - Math.min(...ys);
    // the box the frame describes must cover exactly the polygon it came from
    const f = out.frame!;
    const corners = [
      { x: f.origin.x, y: f.origin.y },
      { x: f.origin.x + f.u.x * f.width, y: f.origin.y + f.u.y * f.width },
      { x: f.origin.x + f.u.x * f.width + f.n.x * f.depth, y: f.origin.y + f.u.y * f.width + f.n.y * f.depth },
      { x: f.origin.x + f.n.x * f.depth, y: f.origin.y + f.n.y * f.depth },
    ];
    const bx = corners.map((c) => c.x);
    const by = corners.map((c) => c.y);
    assert.ok(Math.abs(Math.max(...bx) - Math.min(...bx) - extentX) < 0.1, `${out.name} width`);
    assert.ok(Math.abs(Math.max(...by) - Math.min(...by) - extentY) < 0.1, `${out.name} depth`);
  }
});

test('the export follows the model: changing a wall length moves the exported units', () => {
  const p = load();
  const before = exportScene(p).units3d.map((u) => u.footprint[0]!.x + u.footprint[0]!.y);
  const p2 = { ...p, room: setWallLength(p.room, 0, 3600) };
  const after = exportScene(p2).units3d.map((u) => u.footprint[0]!.x + u.footprint[0]!.y);
  assert.notDeepEqual(before, after);
});

test('every opening is exported on its own wall, with the sill and head it has in the model', () => {
  const p = load();
  const doc = exportScene(p);
  assert.equal(doc.openings.length, p.openings.length);
  for (const o of p.openings) {
    const out = doc.openings.find((q) => q.id === o.id)!;
    assert.equal(out.wall, o.wall);
    assert.equal(out.sill, o.sill);
    assert.equal(out.head, o.head);
    assert.equal(out.rect.length, 4);
    const len = Math.hypot(out.rect[1]!.x - out.rect[0]!.x, out.rect[1]!.y - out.rect[0]!.y);
    assert.ok(Math.abs(len - o.width) < 0.1, `${o.kind} width`);
  }
});

test('a corner unit exports its polygon and its convex parts', () => {
  const p = load();
  const doc = exportScene(p);
  const corner = p.units.find((u) => u.shape === 'corner');
  assert.ok(corner, 'his kitchen has a corner unit');
  const out = doc.units3d.find((u) => u.id === corner!.id)!;
  assert.ok(out.footprint.length >= 5);
  if (corner!.shape === 'corner' && corner!.cornerKind === 'lFold') assert.equal(out.parts?.length, 2);
  else assert.ok(out.parts && out.parts.length >= 1);
});

test('the JSON file round-trips and declares its own units and axes', () => {
  const p = createProject({ name: 'Test', width: 4000, length: 3000 });
  const doc = JSON.parse(sceneJson(p)) as ReturnType<typeof exportScene>;
  assert.equal(doc.axes.up, 'z above the floor');
  assert.equal(doc.counts.walls, p.room.length);
  assert.equal(doc.counts.units, 0);
  assert.equal(doc.project.ceilingHeight, p.ceilingHeight);
  assert.equal(doc.room.width, 4000);
  assert.equal(doc.room.depth, 3000);
});

test('the scene export carries the worktop: its own numbers and one slab per base unit', () => {
  const p = load();
  const doc = exportScene(p);
  assert.equal(doc.worktop.thickness, 30);
  assert.equal(doc.worktop.slabs.length, doc.counts.worktopSlabs);
  assert.ok(doc.worktop.slabs.length >= 3);
  for (const s of doc.worktop.slabs) {
    assert.equal(s.z1 - s.z0, doc.worktop.thickness);
    assert.ok(s.points.length >= 4);
  }
});

test('a project with a 40 mm top exports 40 mm, not the default', () => {
  const p = { ...load(), worktop: { thickness: 40, frontOverhang: 25, sideOverhang: 0 } };
  const doc = exportScene(p);
  assert.equal(doc.worktop.thickness, 40);
  assert.equal(doc.worktop.frontOverhang, 25);
  for (const s of doc.worktop.slabs) assert.equal(s.z1 - s.z0, 40);
});

test('the 3D group carries a slab per base unit and no handle at all', async () => {
  const { sceneGroup } = await import('../src/render3d/glb');
  const p = load();
  const g = sceneGroup(p);
  const names = g.children.map((c) => c.name);
  for (const slab of exportScene(p).worktop.slabs) assert.ok(names.includes(`worktop-${slab.unitId}`), `slab for ${slab.unitId}`);
  const handles = names.filter((n) => n.includes('-handle'));
  assert.equal(handles.length, 0, 'his rule: no visible hardware on any unit, so no handle mesh');
  const fronts = p.units.filter((u) => u.shape !== 'corner' && !u.panel).reduce((n, u) => n + frontsOf(u).length, 0);
  assert.ok(fronts > 0, 'the fronts themselves are still there');
  assert.ok(names.filter((n) => n.includes('-front')).length > 0, 'the front panels are exported');
});

test('the scene carries the cabinet finishes, so a render has his colours from the scene alone', async () => {
  const { finishesOf } = await import('../src/core/finish');
  const p = load();
  const doc = exportScene(p);
  assert.deepEqual(doc.finishes, finishesOf(p), 'the export and the model agree');
  assert.ok(doc.finishes.base.colour && doc.finishes.wall.colour, 'both runs have a colour');
});

test('the scene export carries how each unit is set up, so a renderer never has to guess', () => {
  // The Blender script guessed "no door type" as glass for every upper, and the guess spread to the base run. These
  // fields are the app's own answer, and they travel with the unit.
  const p = sampleKitchen();
  const target = p.units.find((x) => x.shape === 'straight' && x.category !== 'appliance')!;
  const withLeaves = {
    ...p,
    units: p.units.map((u) => (u.id === target.id
      ? { ...u, doorType: 'glass' as const, glass: true, leafTypes: ['glass', 'panel'] as Array<'glass' | 'panel'>, leafWidths: [300, 300], drawerAt: 'top' as const, drawerHeights: [200] }
      : u)),
  };
  const doc = exportScene(withLeaves);
  const u = doc.units3d.find((x) => x.id === target.id)!;
  assert.equal(u.doorType, 'glass');
  assert.equal(u.glass, true);
  assert.deepEqual(u.leafTypes, ['glass', 'panel']);
  assert.deepEqual(u.leafWidths, [300, 300]);
  assert.equal(u.drawerAt, 'top');
  assert.deepEqual(u.drawerHeights, [200]);
  // A cabinet is null, not a guess: the renderer must not read "missing" as an appliance.
  assert.equal(u.applianceKind, null);
  // An appliance says which one it is.
  const appliance = p.units.find((x) => x.category === 'appliance');
  if (appliance) {
    const found = doc.units3d.find((x) => x.id === appliance.id)!;
    assert.equal(found.applianceKind, appliance.applianceKind ?? null);
  }
});

test('the scene export carries every surface the renderer needs, so nothing is invented', () => {
  // The renderer used to build a palette from the two cabinet finishes and fill the rest with neutrals: the floor,
  // the marble, the carcass, the ceiling and the appliance family were all guesses. They travel in the file now.
  const doc = exportScene(sampleKitchen());
  const f = doc.finishes;
  for (const [name, surf] of Object.entries({ worktop: f.worktop, floor: f.floor, backsplash: f.backsplash, carcass: f.carcass, ceiling: f.ceiling, glassFrame: f.glassFrame })) {
    assert.match((surf as { colour: string }).colour, /^#[0-9A-Fa-f]{6}$/, `${name} has a real hex colour`);
  }
  assert.ok(['plain', 'veined'].includes(f.worktop.kind), 'the marble says whether it is veined');
  assert.ok(f.worktop.veinDensity >= 0 && f.worktop.veinDensity <= 1, 'and how dense the veins are');
  assert.ok(['tile', 'plain'].includes(f.floor.kind), 'the floor says whether it is tiled');
  assert.ok(f.floor.tileMm > 0, 'and the joint spacing');
  assert.ok(['steel_dark', 'steel_light', 'black', 'white'].includes(f.appliance.family), 'the appliance family is one of the four');
  for (const k of ['fronts', 'worktop', 'floor', 'wall'] as const) {
    assert.ok(['matt', 'satin', 'gloss'].includes(f.gloss[k]), `gloss.${k} is one of the three`);
  }
});
