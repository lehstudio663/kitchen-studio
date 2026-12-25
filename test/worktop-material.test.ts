import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { migrateProject, serializeProject } from '../src/model/project';
import { finishesOf, WORKTOP_MATERIALS, worktopPreset } from '../src/core/finish';

/**
 * The stone a client picks is the whole surface — colour, veining and gloss — not a tint laid over one. His words,
 * 25 Dec: «هو مصمم مطابخ وبيختار الخامة لكل مطبخ على حدة», and the five he approved are the five that stay.
 */
const hisFile = (): unknown => JSON.parse(readFileSync(new URL('./fixtures/user-kitchen-4100x3600.kcad.json', import.meta.url), 'utf8'));

test('the five stones he approved are the five the app offers', () => {
  assert.deepEqual(
    WORKTOP_MATERIALS.map((m) => m.id),
    ['quartz_white', 'granite_black', 'marble_beige', 'matte_black', 'custom'],
  );
  for (const m of WORKTOP_MATERIALS) assert.match(m.colour, /^#[0-9A-Fa-f]{6}$/, `${m.id} carries a real colour`);
});

test('a stored stone decides its own colour, veining and gloss, whatever colour the file holds', () => {
  const p = migrateProject(hisFile());
  const fin = finishesOf(p);
  p.finishes = { ...fin, worktop: { ...fin.worktop, material: 'granite_black', colour: '#FFFFFF' } };
  const w = finishesOf(p).worktop;
  const preset = worktopPreset('granite_black')!;
  assert.equal(w.colour, preset.colour, 'the stone wins over a cream colour left in the file');
  assert.equal(w.kind, preset.kind);
  assert.equal(w.veinColour, preset.veinColour);
  assert.equal(w.veinDensity, preset.veinDensity);
});

test('a top that is none of the five keeps the colour he typed', () => {
  const p = migrateProject(hisFile());
  const fin = finishesOf(p);
  p.finishes = { ...fin, worktop: { ...fin.worktop, material: 'custom', colour: '#7A4B2A' } };
  assert.equal(finishesOf(p).worktop.colour, '#7A4B2A');
});

test('a top with no stone named is left exactly as it was, so old files open unchanged', () => {
  const p = migrateProject(hisFile());
  const fin = finishesOf(p);
  p.finishes = { ...fin, worktop: { ...fin.worktop, material: undefined, colour: '#EFEAE1' } };
  assert.equal(finishesOf(p).worktop.colour, '#EFEAE1');
  const saved = JSON.parse(serializeProject(p)) as { finishes: { worktop: { colour: string } } };
  assert.equal(saved.finishes.worktop.colour, '#EFEAE1');
});
