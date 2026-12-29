import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { migrateProject, createProject } from '../src/model/project';
import { buildScene } from '../src/render3d/scene';
import { newUnitOr } from '../src/ui/logic';
import type { Project } from '../src/core/types';

/**
 * «بار الفوط مرسوم مرتين بنفس الـid».
 *
 * Two parts with one id is one part the renderer overwrites and one it never draws: the towel bar under a sink, the
 * duplicate, is the one a workshop looks for. The scene may not hand out an id twice, in any swing state, for a
 * kitchen with a dedicated sink base or with the older «حوض» item.
 */

const his = (): Project => migrateProject(JSON.parse(readFileSync(new URL('./fixtures/user-kitchen-4100x3600.kcad.json', import.meta.url), 'utf8')));

const ids = (p: Project, swing: 'closed' | 'all'): string[] => {
  const s = buildScene(p, { swing: { mode: swing } });
  return [...s.polygons.map((q) => q.id), ...s.boxes.map((b) => b.id)];
};

const duplicates = (list: string[]): string[] => {
  const seen = new Map<string, number>();
  for (const id of list) seen.set(id, (seen.get(id) ?? 0) + 1);
  return [...seen.entries()].filter(([, n]) => n > 1).map(([id, n]) => `${id} x${n}`);
};

test('no part id is handed out twice, shut or open', () => {
  for (const swing of ['closed', 'all'] as const) {
    assert.deepEqual(duplicates(ids(his(), swing)), [], `his kitchen, swing ${swing}`);
  }
});

test('a sink unit carries one towel bar, not two', () => {
  const p = createProject({ name: 'sink', width: 4100, length: 3600 });
  const sink = newUnitOr(p, 'sink', 0, 'حوض').unit!;
  const kitchen: Project = { ...p, units: [sink] };
  for (const swing of ['closed', 'all'] as const) {
    const list = ids(kitchen, swing);
    assert.deepEqual(duplicates(list), [], `sink unit, swing ${swing}`);
    assert.equal(list.filter((i) => i.endsWith('-towel')).length, 1, `one towel bar, swing ${swing}`);
  }
});
