import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { elevationSvg } from '../src/render2d/elevationSvg';
import { worktopOf } from '../src/core/worktop';
import type { Project } from '../src/core/types';

const project = JSON.parse(readFileSync(new URL('./fixtures/user-kitchen-4100x3600.kcad.json', import.meta.url), 'utf8')) as Project;

test('every elevation carries a title block: project, wall, revision, worktop and the finishes by code', () => {
  const svg = elevationSvg(project, 0);
  assert.ok(svg.includes('data-kind="title-block"'), 'the block is on the sheet');
  assert.ok(svg.includes(project.name), 'the project name');
  assert.ok(svg.includes('مراجعة'), 'a revision line');
  assert.ok(svg.includes('أ'), 'the first issue is «أ» when the file has no revision');
  assert.ok(svg.includes(`${worktopOf(project).thickness}`), 'the worktop thickness');
  assert.ok(svg.includes('#8C7A55'), 'the base finish by its code, reconciled to the name');
  assert.ok(svg.includes('#FFFDF6'), 'the upper finish by its code');
  assert.ok(elevationSvg({ ...project, revision: 'ب' }, 1).includes('ب'), 'a revision in the file is printed');
});
