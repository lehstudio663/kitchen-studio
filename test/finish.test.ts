import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { DEFAULT_FINISHES, colourHex, finishFor, finishesOf } from '../src/core/finish';
import { createProject, deserializeProject, migrateProject } from '../src/model/project';
import { setFinish } from '../src/model/commands';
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
