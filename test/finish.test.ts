import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { DEFAULT_FINISHES, FINISH_PRESETS, colourHex, finishFor, finishesOf } from '../src/core/finish';
import { createProject, deserializeProject, migrateProject } from '../src/model/project';
import { setFinish, setFinishes } from '../src/model/commands';
import { exportScene } from '../src/render3d/sceneExport';
import { elevationSvg } from '../src/render2d/elevationSvg';
import { sampleKitchen } from '../src/model/sample';

/**
 * Two-tone cabinetry (owner, 20 Dec 17:41): the base run and the upper run can wear different finishes, and
 * every view reads the same one reader. The plan stays schematic. A project written before this feature must
 * open looking identical, which is what the default test pins.
 */
test('a project with no finishes wears exactly today’s colours', () => {
  const f = finishesOf(createProject({ name: 'x', width: 3000, length: 2400 }));
  assert.deepEqual(f, DEFAULT_FINISHES);
  assert.equal(f.base.colour, '#8C7A55');
  assert.equal(f.wall.colour, '#FFFDF6');
});

test('an old project file opens with the default finishes', () => {
  const raw = JSON.parse(readFileSync('test/fixtures/user-kitchen-2400x2100.kcad.json', 'utf8'));
  const p = deserializeProject(JSON.stringify(raw));
  assert.equal(p.finishes, undefined, 'the file predates finishes');
  assert.deepEqual(finishesOf(p), DEFAULT_FINISHES);
  const migrated = migrateProject({ ...raw, schemaVersion: 0 });
  assert.deepEqual(finishesOf(migrated), DEFAULT_FINISHES);
});

test('the two runs can be set independently and the elevation shows both', () => {
  let p = sampleKitchen();
  p = setFinish('base', { colour: '#2F3E52', name: 'كحلي' })(p);
  p = setFinish('wall', { colour: '#C9A876', name: 'خشب فاتح' })(p);
  assert.equal(finishFor(p, 'floor').colour, '#2F3E52');
  assert.equal(finishFor(p, 'wall').colour, '#C9A876');
  const svg = elevationSvg(p, 0);
  assert.match(svg, /#2F3E52/i, 'the base run colour is in the elevation');
  assert.match(svg, /#C9A876/i, 'the upper run colour is in the elevation');
});

test('a colour becomes a 3D number, and a bad one falls back to today’s brown', () => {
  assert.equal(colourHex('#2F3E52'), 0x2f3e52);
  assert.equal(colourHex('2f3e52'), 0x2f3e52);
  assert.equal(colourHex('not a colour'), 0x8c7a55);
});

test('a finish named after a preset carries that preset colour, whatever the file stores', () => {
  // His own file: base «بنّي» stored #757575, wall «أوف وايت» stored #a6a6a6. A name he chose cannot mean a
  // colour he did not.
  const p = migrateProject(JSON.parse(readFileSync('test/fixtures/user-kitchen-4100x3600.kcad.json', 'utf8')));
  const f = finishesOf(p);
  const brown = FINISH_PRESETS.find((x) => x.name === 'بنّي')!;
  const offWhite = FINISH_PRESETS.find((x) => x.name === 'أوف وايت')!;
  assert.equal(f.base.colour.toLowerCase(), brown.colour.toLowerCase());
  assert.equal(f.wall.colour.toLowerCase(), offWhite.colour.toLowerCase());
});

test('a surface can be changed without dropping the others, and the export reads it', () => {
  const p = sampleKitchen();
  const marble = { ...finishesOf(p).worktop, colour: '#2B2B2B', kind: 'veined' as const };
  const next = setFinishes({ worktop: marble })(p);
  const fin = finishesOf(next);
  assert.equal(fin.worktop.colour, '#2B2B2B', 'the marble took the new colour');
  assert.equal(fin.floor.kind, finishesOf(p).floor.kind, 'the floor was left alone');
  assert.equal(fin.appliance.family, finishesOf(p).appliance.family, 'and the appliance family');
  // The file a render reads is the project's own finishes, so the change travels with it.
  assert.equal(exportScene(next).finishes.worktop.colour, '#2B2B2B');
  // Gloss is per surface: changing the fronts does not touch the marble.
  const glossy = finishesOf(setFinishes({ gloss: { ...fin.gloss, fronts: 'gloss' } })(next));
  assert.equal(glossy.gloss.fronts, 'gloss');
  assert.equal(glossy.gloss.worktop, fin.gloss.worktop);
});
