import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pickBootProject } from '../src/ui/boot';
import { createProject, serializeProject } from '../src/model/project';

/**
 * The rule a crash taught: a project that will not open must never stay the one the app boots into.
 *
 * Every reload would hit the same error, and the only way back would be clearing site data, which takes every other
 * project with it. The choice is a pure function so it can be tested without a browser.
 */
const row = (id: string, name: string, updated: number) => ({
  id, name, updated, json: serializeProject(createProject({ name, width: 4000, length: 3000 })),
});

test('the project marked current is the one that opens', () => {
  const rows = [row('a', 'أول', 1), row('b', 'تاني', 2)];
  const boot = pickBootProject(rows, 'a');
  assert.equal(boot.row?.id, 'a', 'the current one wins even though it is older');
  assert.equal(boot.broken, null);
});

test('a current project that will not open is dropped and the newest good one opens', () => {
  const rows = [row('a', 'قديم', 1), row('b', 'جديد', 5), { id: 'bad', json: '{ not json', updated: 9 }];
  const boot = pickBootProject(rows, 'bad');
  assert.equal(boot.broken?.id, 'bad', 'the broken one is reported so the current pointer can be dropped');
  assert.equal(boot.row?.id, 'b', 'and the newest project that opens is the one that loads');
  assert.ok(boot.project);
});

test('when nothing opens the app has no project to load, and says which one failed', () => {
  const boot = pickBootProject([{ id: 'bad', json: 'x', updated: 3 }], 'bad');
  assert.equal(boot.project, null);
  assert.equal(boot.broken?.id, 'bad');
});

test('no current pointer at all still opens the newest project', () => {
  const rows = [row('a', 'قديم', 1), row('b', 'جديد', 7)];
  const boot = pickBootProject(rows, undefined);
  assert.equal(boot.row?.id, 'b');
  assert.equal(boot.broken, null);
});
