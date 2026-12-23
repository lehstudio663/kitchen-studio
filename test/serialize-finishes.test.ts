import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { deserializeProject, migrateProject, serializeProject } from '../src/model/project';
import { finishesOf } from '../src/core/finish';

const hisFile = (): unknown => JSON.parse(readFileSync(new URL('./fixtures/user-kitchen-4100x3600.kcad.json', import.meta.url), 'utf8'));

test('a saved file carries the colour the screen shows, not the grey it was stored with', () => {
  // His own file, as it stands on disk: base «بنّي» with #757575 and wall «أوف وايت» with #a6a6a6. The screen has
  // read #8C7A55 and #FFFDF6 since REQ-102, because the preset name wins on the way in — but every backup written
  // from that file carried the greys, and anything reading the file from outside the app (the render desk) drew
  // them. Saving now writes what is shown.
  const p = migrateProject(hisFile());
  const stored = JSON.parse(serializeProject(p)) as { finishes: { base: { colour: string }; wall: { colour: string } } };
  const shown = finishesOf(p);
  assert.equal(stored.finishes.base.colour.toLowerCase(), shown.base.colour.toLowerCase());
  assert.equal(stored.finishes.wall.colour.toLowerCase(), shown.wall.colour.toLowerCase());
  assert.equal(stored.finishes.base.colour.toLowerCase(), '#8c7a55', 'the grey the file held is gone');
  assert.equal(stored.finishes.wall.colour.toLowerCase(), '#fffdf6');
});

test('a colour he typed himself is kept, because no preset owns it', () => {
  const p = migrateProject(hisFile());
  p.finishes = { ...finishesOf(p), base: { name: 'أزرق خاص', colour: '#123456', face: 'panel' } };
  const stored = JSON.parse(serializeProject(p)) as { finishes: { base: { colour: string } } };
  assert.equal(stored.finishes.base.colour, '#123456', 'a hand-typed colour is not overwritten by a preset');
});

test('saving and opening again changes nothing the second time', () => {
  const once = serializeProject(migrateProject(hisFile()));
  const twice = serializeProject(deserializeProject(once));
  assert.equal(twice, once, 'a repaired file is a fixed point, so a backup of a backup is the same file');
});
