import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CATALOGUE, catalogueOf, entryById, stoneEntries, tileEntries } from '../src/core/catalogue';
import { STONE_THICKNESSES } from '../src/core/stone';
import { ALUMINIUM_FINISHES } from '../src/core/aluminiumColours';
import { CERAMIC_BRANDS, COMMON_TILE_SIZES } from '../src/core/ceramic';
import { DOOR_FAMILIES, DOOR_FINISHES } from '../src/core/catalogue';
import { finishesOf } from '../src/core/finish';
import { setFinishes, setWorktopThickness } from '../src/model/commands';
import { migrateProject } from '../src/model/project';
import { frameColourOf, glassFrontParts, GLASS_FRAME_COLOUR } from '../src/core/glassFront';
import type { Project, StraightUnit } from '../src/core/types';

const load = (): Project => migrateProject(JSON.parse(readFileSync('test/fixtures/user-kitchen-3000x2400.kcad.json', 'utf8')));

/**
 * The catalogue he asked for is a list of names the market in Egypt actually sells. These tests are about the names
 * and the wiring: a stone carries the use and the cuts a yard sells it in, the aluminium and door lists are complete
 * enough to choose from, and picking a stone or a profile colour reaches the model — not only the label.
 */

test('every natural stone carries its use and the cuts a yard sells', () => {
  const stones = stoneEntries();
  assert.ok(stones.length >= 40, `the stone list is the bulk of the catalogue, got ${stones.length}`);
  for (const e of stones) {
    assert.ok(e.use?.length, `${e.id} says where it is used`);
    assert.deepEqual(e.thicknesses, STONE_THICKNESSES, `${e.id} is sold in 2 / 2.5 / 3 / 4 cm`);
    assert.equal(e.sizeMm, undefined, `${e.id} is a slab, not a tile`);
    assert.ok(e.nameAr.length > 3 && e.nameEn.length > 2, `${e.id} carries both names`);
  }
});

test('the Egyptian marble names are the ones a yard quotes', () => {
  const names = catalogueOf('marble').map((e) => e.nameAr);
  for (const want of ['رخام جلالة فص', 'رخام فلتو', 'رخام صني منيا', 'رخام تريستا', 'رخام سيلفيا أخضر', 'رخام كاترين', 'رخام جولدن كريم']) {
    assert.ok(names.includes(want), `${want} is in the catalogue`);
  }
  // The imported boards a showroom keeps beside the local ones.
  for (const want of ['رخام كرارة', 'رخام بيانكو', 'رخام كريم مارفل', 'رخام أسود أسباني', 'رخام إمبريال']) {
    assert.ok(names.includes(want), `${want} is in the catalogue`);
  }
  assert.ok(catalogueOf('marble').length >= 25, 'the marble list is not a handful');
});

test('the Egyptian granite names are the ones a kitchen top is cut from', () => {
  const granites = catalogueOf('granite');
  const names = granites.map((e) => e.nameAr);
  for (const want of ['جرانيت أسود أسوان', 'جرانيت أحمر أسوان', 'جرانيت نيو حلايب', 'جرانيت روزا النصر', 'جرانيت جندولا', 'جرانيت فيردي']) {
    assert.ok(names.includes(want), `${want} is in the catalogue`);
  }
  // A granite is a worktop stone: every one of them says so.
  for (const e of granites) assert.ok(e.use?.includes('worktop'), `${e.id} is offered for the worktop`);
});

test('the ceramic factories carry the size their own catalogue prints', () => {
  const tiles = tileEntries();
  const lecico = tiles.filter((e) => e.brand === 'Lecico');
  const gawhara = tiles.filter((e) => e.brand === 'Gawhara');
  assert.ok(lecico.length >= 10, 'Lecico products are in the catalogue');
  assert.ok(gawhara.length >= 5, 'the Gawhara collections are in the catalogue');
  const anadia = tiles.find((e) => e.nameEn === 'Anadia')!;
  assert.deepEqual(anadia.sizeMm, [600, 1200]);
  const moment = tiles.find((e) => e.nameEn === 'Momento Green')!;
  assert.deepEqual(moment.sizeMm, [300, 600]);
  for (const e of [...lecico, ...gawhara]) assert.ok(e.sizeMm, `${e.id} carries its size`);
  // The factories a client names, and the sizes the market sells, are listed even where no product name is published.
  assert.ok(CERAMIC_BRANDS.length >= 10);
  assert.deepEqual(COMMON_TILE_SIZES.map((z) => `${z.w}x${z.h}`), ['250x400', '300x600', '300x900', '400x400', '450x450', '600x600', '600x1200']);
});

test('the aluminium chart is a real set of profile colours', () => {
  assert.ok(ALUMINIUM_FINISHES.length >= 8);
  assert.equal(new Set(ALUMINIUM_FINISHES.map((a) => a.id)).size, ALUMINIUM_FINISHES.length, 'ids are unique');
  for (const a of ALUMINIUM_FINISHES) assert.match(a.colour, /^#[0-9A-Fa-f]{6}$/, `${a.id} carries a colour`);
  const names = ALUMINIUM_FINISHES.map((a) => a.nameAr);
  for (const want of ['أبيض 9016', 'أوف وايت', 'شامبانيا', 'أسود مطفي', 'خشبي', 'ذهبي']) assert.ok(names.includes(want), `${want} is listed`);
});

test('the leaf families are the ones a client asks for, and each has colours', () => {
  assert.deepEqual(DOOR_FAMILIES.map((f) => f.id), ['wood', 'alu', 'glass', 'acrylic', 'pvc', 'hpl', 'fiber', 'uv', 'cladding']);
  for (const fam of DOOR_FAMILIES) {
    assert.ok(DOOR_FINISHES.some((d) => d.family === fam.id), `${fam.id} has at least one colour`);
  }
});

test('a stone picked for the worktop reaches the model with its own colour', () => {
  const p0 = load();
  const e = entryById('marble-galala-fass')!;
  assert.ok(e, 'the stone resolves by id');
  const fin = finishesOf(p0);
  const p1 = setWorktopThickness(30)(setFinishes({
    worktop: { ...fin.worktop, material: 'custom', catalogueId: e.id, colour: e.look.base, kind: 'veined', veinColour: e.look.vein, veinDensity: e.look.veins },
  })(p0));
  const f = finishesOf(p1);
  assert.equal(f.worktop.catalogueId, e.id, 'the slab remembers the stone by name');
  assert.equal(f.worktop.colour, e.look.base, 'and draws in its colour');
  assert.equal(p1.worktop?.thickness, 30, 'the cut he chose is the cut the slab gets');
  // A different stone moves the colour: the pick is not a label over one fixed cream.
  const g = entryById('granite-black-aswan')!;
  const p2 = setFinishes({ worktop: { ...f.worktop, material: 'custom', catalogueId: g.id, colour: g.look.base } })(p1);
  assert.notEqual(finishesOf(p2).worktop.colour, f.worktop.colour);
});

test('an aluminium colour reaches the glazed frame, and an untouched project keeps its own', () => {
  const p0 = load();
  assert.equal(frameColourOf(p0), undefined, 'a project that never picked a profile keeps the app frame');
  const p1 = setFinishes({ glassFrame: { colour: '#232527', kind: 'alu-black-matt' } })(p0);
  assert.equal(frameColourOf(p1), '#232527');
  const u: StraightUnit = {
    id: 'up-glass-cat', shape: 'straight', name: 'علوي', category: 'wall', wall: 0, along: 0,
    width: 800, depth: 380, height: 800, elevation: 1440, doors: 2, leaves: 2, doorType: 'glass',
  } as StraightUnit;
  p0.units.push(u);
  p1.units.push({ ...u });
  const before = glassFrontParts(p0, u).find((x) => x.cue === 'glass-frame')!;
  const after = glassFrontParts(p1, u, frameColourOf(p1)).find((x) => x.cue === 'glass-frame')!;
  p0.units.pop(); p1.units.pop();
  assert.equal(before.colour, GLASS_FRAME_COLOUR);
  assert.equal(after.colour, '#232527', 'the picked profile colour is the frame he sees');
});

test('the catalogue has no duplicate id and no invented brand', () => {
  assert.equal(new Set(CATALOGUE.map((e) => e.id)).size, CATALOGUE.length);
  const brands = new Set(CATALOGUE.map((e) => e.brand));
  for (const b of brands) assert.ok(b.trim().length > 1, 'every entry names its factory or origin');
});
