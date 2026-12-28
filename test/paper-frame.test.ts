import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { migrateProject } from '../src/model/project';
import { paperFrameFor, type PaperShot } from '../src/export/paperFrame';
import type { Project } from '../src/core/types';

const his = (): Project => migrateProject(JSON.parse(readFileSync(new URL('./fixtures/user-kitchen-4100x3600.kcad.json', import.meta.url), 'utf8')));
const shot = (tag: string): PaperShot => ({ dataUrl: `data:image/jpeg;base64,${tag}`, width: 3200, height: 2400 });

test('the sheet prints a frame rendered from the project as it is, not the one left on screen', async () => {
  const p = his();
  const stale = shot('OLD');
  let asked: Project | null = null;
  const { shot: used, source } = await paperFrameFor(p, async (project) => { asked = project; return shot('NEW'); }, () => stale);
  assert.equal(source, 'rendered');
  assert.equal(used?.dataUrl, shot('NEW').dataUrl, 'the fresh frame wins');
  assert.equal(asked, p, 'and it was rendered from the project handed to the export');
});

test('a design edited since the last screen frame still prints its own picture', async () => {
  const before = his();
  const edited: Project = { ...before, units: before.units.map((u, i) => (i === 0 ? { ...u, name: 'قاعدة معدّلة' } : u)) };
  let asked: Project | null = null;
  const { shot: used } = await paperFrameFor(edited, async (project) => { asked = project; return shot('EDITED'); }, () => shot('OLD'));
  assert.equal((asked as Project | null)?.units[0]?.name, 'قاعدة معدّلة', 'the render saw the edit');
  assert.equal(used?.dataUrl, shot('EDITED').dataUrl, 'so the page carries the edit');
});

test('a device that cannot render falls back to the stored frame, and says so', async () => {
  const { shot: used, source } = await paperFrameFor(his(), async () => null, () => shot('OLD'));
  assert.equal(source, 'stored');
  assert.equal(used?.dataUrl, shot('OLD').dataUrl);
});

test('a device that cannot render and has no stored frame prints no 3D page rather than an empty one', async () => {
  const { shot: used, source } = await paperFrameFor(his(), async () => { throw new Error('no webgl'); }, () => null);
  assert.equal(source, 'none');
  assert.equal(used, null);
});
