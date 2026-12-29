import { test } from 'node:test';
import assert from 'node:assert/strict';
import { migrateProject } from '../src/model/project';
import { buildScene } from '../src/render3d/scene';
import { applianceKindOf } from '../src/core/applianceNames';
import { elevationSvg } from '../src/render2d/elevationSvg';
import { unitDetailSvg } from '../src/render2d/unitDetailSvg';
import { newUnitOr } from '../src/ui/logic';
import { applianceParts } from '../src/core/applianceParts';
import { frontsAreDrawn, frontsOf } from '../src/core/fronts2';
import { cutListRows } from '../src/render2d/cutListSvg';

/**
 * The glass display row, from his own kitchens: it sits ON TOP of the wall cabinet, never instead of it — a plain white
 * leaf, then a display row 350-400 mm with a black frame, dark glass and a warm LED at its top, then a thin box
 * 150-200 mm. The proportions are his: 2.25 : 2.25 : 1.
 */
const kitchen = (patch: Record<string, unknown> = {}) => migrateProject({
  version: 1, id: 'p9', name: 'display', room: [{ x: 0, y: 0 }, { x: 4000, y: 0 }, { x: 4000, y: 3000 }, { x: 0, y: 3000 }],
  ceilingHeight: 3000, wallThickness: 100, openings: [], columns: [], points: [], units: [{
    shape: 'straight', id: 'w1', name: 'علوي', category: 'wall', wall: 0, along: 0, width: 900, depth: 350,
    height: 700, elevation: 1450, doors: 2, displayRow: { heightMm: 380, led: true }, topBox: { heightMm: 180 },
    ...patch,
  }],
  settings: { windowClearance: 0, minUnitWidth: 200 },
} as never);

test('the display row and the box stand on top of the cabinet, not instead of it', () => {
  const scene = buildScene(kitchen());
  const cab = scene.polygons.filter((q) => q.unitId === 'w1' && (q.cue ?? '').includes('front'));
  assert.ok(cab.length > 0, 'the cabinet doors are still drawn');
  const box = scene.polygons.find((q) => q.cue === 'top-box');
  assert.ok(box, 'the thin box is in the scene');
  // The row is a glazed cabinet, not a solid band: a black frame as a section, a glass face, a bay behind and a
  // shelf. A solid block read as a painted strip and he could not see glass in it.
  const posts = scene.polygons.filter((q) => q.cue === 'display-frame');
  assert.equal(posts.length, 4, 'two posts and two rails, 40 mm each');
  const glass = scene.polygons.filter((q) => q.cue === 'display-glass');
  assert.equal(glass.length, 1, 'one glass face');
  assert.ok(scene.polygons.some((q) => q.cue === 'display-shelf-glass'), 'and a shelf inside');
  assert.ok(scene.polygons.some((q) => q.cue === 'display-bay'), 'and a pale bay behind the glass');
  const z0 = 1450 + 700, z1 = z0 + 380;
  const full = posts.filter((q) => q.z1 - q.z0 === 380);
  assert.equal(full.length, 2, 'two posts run the full height of the row');
  for (const part of full) {
    assert.equal(part.z0, z0, 'a post starts where the cabinet ends');
    assert.equal(part.z1, z1, 'and runs to the top of the row');
  }
  const rails = posts.filter((q) => q.z1 - q.z0 === 40).map((q) => [q.z0, q.z1]);
  assert.deepEqual(rails.sort(), [[z0, z0 + 40], [z1 - 40, z1]], 'a 40 mm rail at the bottom and at the top');
  assert.equal(glass[0]!.z0, z0 + 40, 'the pane sits between the two 40 mm rails');
  assert.equal(glass[0]!.z1, z1 - 40, 'and stops under the top rail');
  assert.equal(box!.z0, 1450 + 700 + 380, 'the box starts where the row ends');
  assert.equal(box!.z1, 1450 + 700 + 380 + 180, 'and is 180 tall');
  assert.ok(scene.polygons.some((q) => q.cue === 'led-strip'), 'the warm LED is in the row');
});

test('the display row and the box are on the elevation sheet, not only in the 3D', () => {
  const svg = elevationSvg(kitchen(), 0, { date: new Date('2026-12-29') });
  assert.ok(svg.includes('data-kind="display-row"'), 'the glazed row is drawn on the wall');
  assert.ok(svg.includes('data-kind="display-glass"'), 'with its glass face');
  assert.ok(svg.includes('data-kind="display-shelf"'), 'and its shelf');
  assert.ok(svg.includes('data-kind="top-box"'), 'and the thin box above it');
});

test('a cabinet with no display row has no row and no box', () => {
  const scene = buildScene(kitchen({ displayRow: undefined, topBox: undefined }));
  assert.equal(scene.polygons.filter((q) => q.cue === 'display-row').length, 0);
  assert.equal(scene.polygons.filter((q) => q.cue === 'top-box').length, 0);
});

test('a niche has no front: shelves and a warm LED inside instead', () => {
  const scene = buildScene(kitchen({ niche: true, displayRow: undefined, topBox: undefined }));
  const fronts = scene.polygons.filter((q) => q.unitId === 'w1' && (q.cue ?? '').includes('front'));
  assert.equal(fronts.length, 0, 'an open bay has no doors');
  assert.ok(scene.polygons.some((q) => q.cue === 'led-strip'), 'and it is lit');
  assert.ok(scene.polygons.filter((q) => q.cue === 'shelf').length >= 1, 'with shelves inside');
});

test('a water cooler and an appliance column are appliances the app recognises by name', () => {
  // The kind is read off a unit of the appliance category, which is what an appliance is in the model.
  for (const name of ['مبرد مياه', 'كولر', 'water cooler']) {
    assert.equal(applianceKindOf({ name, category: 'appliance' } as never), 'cooler', `${name} is a water cooler`);
  }
  for (const name of ['عمود اجهزه', 'appliance column']) {
    assert.equal(applianceKindOf({ name, category: 'appliance' } as never), 'column', `${name} is an appliance column`);
  }
  // And a cooler is an appliance, not a cabinet: it is drawn as an appliance, with no kitchen door in front of it.
  assert.equal(applianceKindOf({ name: 'مبرد مياه', category: 'appliance' } as never), 'cooler');
});

test('a glazed cabinet is drawn as glass on its own detail page, with a shelf', () => {
  // The detail page is what the workshop builds from. It drew the face as a plain leaf whatever the door was, so a
  // display cabinet went to the bench as a painted door — and with no shelf in it at all.
  const p = kitchen({ displayRow: undefined, topBox: undefined, leafTypes: ['glass'] });
  const u = p.units[0]!;
  const svg = unitDetailSvg(p, u.id, { date: new Date('2026-12-29') })!;
  assert.ok(svg.includes('data-kind="detail-glass"'), 'the pane is drawn as glass, not as a leaf');
  assert.ok(svg.includes('زجاج'), 'and it says so');
  assert.ok(svg.includes('data-kind="detail-section-glass"'), 'the section carries the 4 mm glass at the face');
  const shelves = (svg.match(/data-kind="detail-shelf"/g) ?? []).length;
  assert.equal(shelves, 1, 'a display cabinet starts with one shelf, not none');
});

test('an appliance niche is an opening with a 20 mm reveal, not a door', () => {
  const base = kitchen({ category: 'base', elevation: 0, height: 800, displayRow: undefined, topBox: undefined, niche: true });
  const scene = buildScene(base);
  const reveal = scene.polygons.filter((q) => q.cue === 'niche-reveal');
  assert.equal(reveal.length, 4, 'four lips round the opening');
  assert.ok(scene.polygons.some((q) => q.cue === 'niche-interior'), 'and a dark space for the appliance');
  const fronts = scene.polygons.filter((q) => q.unitId === 'w1' && (q.cue ?? '').includes('front'));
  assert.equal(fronts.length, 0, 'no leaf is drawn over an open appliance bay');
  const svg = elevationSvg(base, 0, { date: new Date('2026-12-29') });
  assert.ok(svg.includes('data-kind="niche-opening"'), 'and the sheet shows the opening');
});

test('an integrated fridge carries its vent grille and the door above it', () => {
  const tall = kitchen({ name: 'تلاجة', category: 'tall', elevation: 0, height: 2000, doors: 0, leaves: 0, displayRow: undefined, topBox: undefined, integration: { grille: true, topDoor: true } });
  const scene = buildScene(tall);
  const grille = scene.polygons.find((q) => q.cue === 'grille');
  const topDoor = scene.polygons.find((q) => q.cue === 'front' && q.id.includes('topdoor'));
  assert.ok(grille, 'the vent grille is drawn at the top of the unit');
  assert.ok(topDoor, 'and the door above it');
  assert.equal(grille!.z1 - grille!.z0, 100, 'the grille is a 100 mm band, not a panel');
  assert.equal(topDoor!.z0, 2002, 'the door hangs on a cabinet that starts at the unit top');
  assert.ok(scene.polygons.some((q) => q.id.includes('topdoor-box')), 'and that cabinet is there, so the door is not a plate in the air');
});

test('the three new units arrive from the catalogue with their own size and parts', () => {
  // He asked for them as units he drops from the list, not as a pile of switches.
  const p = migrateProject({ version: 1, id: 'p20', name: 'cat', room: [{ x: 0, y: 0 }, { x: 6000, y: 0 }, { x: 6000, y: 3000 }, { x: 0, y: 3000 }],
    ceilingHeight: 3000, wallThickness: 100, openings: [], columns: [], points: [], units: [], settings: { windowClearance: 0, minUnitWidth: 200 } } as never);
  const baskets = newUnitOr(p, 'basketColumn', 0, 'عمود سلات').unit!;
  assert.equal((baskets as { width: number }).width, 300, 'a basket column is 300 wide');
  assert.deepEqual(baskets.baskets, { count: 3, open: true }, 'three baskets, open, no door');
  const cooler = newUnitOr(p, 'cooler', 0, 'مبرد مياه').unit!;
  assert.equal(cooler.applianceKind, 'cooler', 'the cooler is an appliance, not a cabinet');
  assert.equal(cooler.height, 900);
  const column = newUnitOr(p, 'applianceColumn', 0, 'عمود أجهزة').unit!;
  assert.equal(column.category, 'tall', 'the appliance column is a tall carcass');
  assert.equal(column.height, 2200);
});

test('a water cooler is drawn as a cooler: a recess, two taps, a tray and a vent', () => {
  const p = migrateProject({ version: 1, id: 'p21', name: 'cooler', room: [{ x: 0, y: 0 }, { x: 4000, y: 0 }, { x: 4000, y: 3000 }, { x: 0, y: 3000 }],
    ceilingHeight: 3000, wallThickness: 100, openings: [], columns: [], points: [], settings: { windowClearance: 0, minUnitWidth: 200 },
    units: [{ shape: 'straight', id: 'c1', name: 'مبرد مياه', category: 'appliance', applianceKind: 'cooler', wall: 0, along: 0,
      width: 300, depth: 400, height: 900, elevation: 850 }] } as never);
  const parts = applianceParts(p, p.units[0]!);
  const cues = parts.map((q) => q.cue);
  assert.ok(cues.includes('cooler-recess'), 'the dispenser recess');
  assert.equal(cues.filter((c) => c === 'cooler-tap-l' || c === 'cooler-tap-r').length, 2, 'two taps');
  assert.ok(cues.includes('cooler-tray'), 'a drip tray');
  assert.ok(cues.includes('cooler-vent'), 'and a vent at the bottom');
});

test('an open bay is not cut: no leaf on the drawing means no leaf on the cut list', () => {
  // The 3D dropped the doors of a niche and an open basket column; the cut list still cut two full leaves, so the
  // workshop cut a door that is not on the drawing. One answer decides for both.
  for (const patch of [{ niche: true }, { baskets: { count: 3, open: true } }, { openShelves: true }]) {
    const p = migrateProject({ version: 1, id: 'p22', name: 'open', room: [{ x: 0, y: 0 }, { x: 4000, y: 0 }, { x: 4000, y: 3000 }, { x: 0, y: 3000 }],
      ceilingHeight: 3000, wallThickness: 100, openings: [], columns: [], points: [], settings: { windowClearance: 0, minUnitWidth: 200 },
      units: [{ shape: 'straight', id: 'o1', name: 'بيت مفتوح', category: 'base', wall: 0, along: 0, width: 600, depth: 600,
        height: 820, elevation: 80, doors: 2, leaves: 2, ...patch }] } as never);
    const u = p.units[0]!;
    assert.equal(frontsOf(u).length, 2, 'the model still carries two leaves');
    assert.equal(cutListRows(p).length, 0, `nothing is cut for ${JSON.stringify(patch)}`);
    assert.equal(frontsAreDrawn(u), false, 'and the one answer says the bay is open');
  }
});

test('an appliance column is stacked in his order, not left as an empty box', () => {
  const p = migrateProject({ version: 1, id: 'p23', name: 'col', room: [{ x: 0, y: 0 }, { x: 4000, y: 0 }, { x: 4000, y: 3000 }, { x: 0, y: 3000 }],
    ceilingHeight: 3000, wallThickness: 100, openings: [], columns: [], points: [], settings: { windowClearance: 0, minUnitWidth: 200 },
    units: [{ shape: 'straight', id: 'k1', name: 'عمود أجهزة', category: 'appliance', applianceKind: 'column', wall: 0, along: 0,
      width: 600, depth: 600, height: 2200, elevation: 0 }] } as never);
  const parts = applianceParts(p, p.units[0]!);
  const at = (cue: string) => parts.find((q) => q.cue === cue)!;
  assert.ok(parts.length >= 5, `the column has its bands, got ${parts.length} parts`);
  assert.equal(at('column-drawers').z0, 0, 'the drawer bank is at the bottom');
  assert.equal(at('column-drawers').z1, 296);
  assert.equal(at('column-oven').z0, 310, 'the oven above it');
  assert.equal(at('column-micro').z0, 940, 'and the microwave above the oven');
  assert.ok(at('column-door'), 'with a door above the appliances');
});
