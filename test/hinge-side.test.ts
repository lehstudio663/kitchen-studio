import assert from 'node:assert/strict';
import { test } from 'node:test';
import { elevationSvg } from '../src/render2d/elevationSvg';
import { createProject } from '../src/model/project';
import type { Project, StraightUnit } from '../src/core/types';

/**
 * «الورق بيطبع مواضع مفصلة على جهة مفترضة» — a straight unit's leaf has no hinge side unless the designer sets one, and
 * the elevation printed hinge positions anyway, alternating left/right by leaf index. A fitter who trusts that drills on
 * the wrong jamb, and the side is a design decision the designer makes with the client, not a guess the sheet makes.
 * (A corner's leaves are different: its own geometry fixes which side they fold from, and that is not a guess.)
 */
const unit = (over: Partial<StraightUnit> = {}): StraightUnit => ({
  shape: 'straight', id: 'u1', name: 'قاعدة', category: 'base', wall: 0, along: 100, width: 800, depth: 600,
  height: 850, elevation: 0, doors: 2, ...over,
});
const project = (u: StraightUnit): Project => ({ ...createProject({ name: 't', width: 3000, length: 2400 }), units: [u] });
const positions = (p: Project): number => (elevationSvg(p, 0, {}).match(/data-kind="hinge-pos"/g) ?? []).length;

test('no hinge side in the model means no hinge positions on the sheet', () => {
  const p = project(unit());
  assert.equal(positions(p), 0, 'not one hinge position is printed on a side nobody chose');
  assert.match(elevationSvg(p, 0, {}), /جهة الفتح غير محددة/, 'and the schedule says the side is not set');
});

test('a side that is set is drawn', () => {
  const p = project(unit({ leafHinges: ['left', 'right'] }));
  assert.ok(positions(p) > 0, 'the chosen side is drawn');
  assert.doesNotMatch(elevationSvg(p, 0, {}), /جهة الفتح غير محددة/, 'and the row does not call it undecided');
});
