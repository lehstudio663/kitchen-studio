import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { elevationSvg } from '../src/render2d/elevationSvg';
import { worktopOf } from '../src/core/worktop';
import type { Project } from '../src/core/types';

const project = JSON.parse(readFileSync(new URL('./fixtures/user-kitchen-4100x3600.kcad.json', import.meta.url), 'utf8')) as Project;

test('every elevation carries a title block: project, wall, revision, worktop and the finishes by code', () => {
  // Invisible bidi isolates are stripped: what has to hold is the text a reader sees.
  const svg = elevationSvg(project, 0).replace(/[\u200e\u2066\u2069]/g, '');
  assert.ok(svg.includes('data-kind="title-block"'), 'the block is on the sheet');
  assert.ok(svg.includes(project.name), 'the project name');
  // A revision nobody wrote prints nothing at all: the old default «أ» printed as a bare bar after the colon.
  assert.ok(!svg.includes('مراجعة'), 'no revision line when the file has no revision');
  assert.ok(svg.includes('الأوضة: 4100×3600 مم'), 'the room size comes from the room, not from the project name');
  assert.ok(svg.includes(`${worktopOf(project).thickness}`), 'the worktop thickness');
  assert.ok(svg.includes('#8C7A55'), 'the base finish by its code, reconciled to the name');
  assert.ok(svg.includes('#FFFDF6'), 'the upper finish by its code');
  assert.ok(elevationSvg({ ...project, revision: 'ب' }, 1).includes('مراجعة: ب'), 'a revision in the file is printed');
});
