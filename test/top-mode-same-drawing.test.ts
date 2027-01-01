/* م١: `top` is the plan, and it is the plan's own drawing.
 *
 * The 3D tab's first mode is not a camera and not a second plan renderer: it is `planSvg`'s string, mounted in the tab.
 * The point of the test is that the two cannot drift — a `top` that drew its own numbers would be the second set of
 * dimensions for one wall that the whole mode table exists to prevent, and nobody would notice until a customer read
 * two different lengths for the same wall.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { deserializeProject } from '../src/model/project';
import { planSvg } from '../src/render2d/planSvg';
import { PLAN_FONT_SCALE, topDrawing } from '../src/ui/three/topDrawing';

const project = () => deserializeProject(readFileSync(new URL('./fixtures/user-kitchen-4100x3600.kcad.json', import.meta.url), 'utf8'));

test('the top mode is the plan string, byte for byte, on his own kitchen', () => {
  const p = project();
  const plan = topDrawing(p);
  assert.equal(plan, planSvg(p, { fontScale: PLAN_FONT_SCALE }), 'the tab shows the plan the 2D tab shows');
  assert.ok(plan.startsWith('<svg'), 'it is an SVG document');
  assert.ok(plan.length > 5000, `the plan came out at ${plan.length} bytes, which is not a drawing`);
  // The two numbers the sheet is read by are in it: the room is 4100 x 3600 in the model and on the plan.
  assert.ok(plan.includes('4100') && plan.includes('3600'), 'the room\'s overall sizes are on the drawing');
});

test('the 2D tab and the 3D tab draw the plan at one scale, so a change in either is visible here', () => {
  const view = readFileSync(new URL('../src/ui/PlanView.tsx', import.meta.url), 'utf8');
  const m = /planSvg\(project, \{ fontScale: ([\d.]+)/.exec(view);
  assert.ok(m, 'PlanView still draws the plan with a font scale');
  assert.equal(Number(m![1]), PLAN_FONT_SCALE,
    'PlanView draws at one scale and the top mode at another: one of the two moved, and the plan is one drawing');
});

test('the tab mounts that string and puts the canvas out of the way', () => {
  const src = readFileSync(new URL('../src/ui/ThreeView.tsx', import.meta.url), 'utf8');
  assert.ok(src.includes("import { topDrawing } from './three/topDrawing'"), 'the view imports the plan passthrough');
  assert.ok(/data-testid="top-plan"/.test(src), 'the plan has its own mount point in the tab');
  assert.ok(/dangerouslySetInnerHTML=\{\{ __html: sheetSvg \}\}/.test(src), 'the sheet string is inserted untouched');
  assert.ok(/const sheetSvg = topSvg \?\? elevSvg;/.test(src), 'the plan is what the top mode shows, not a copy of it');
  assert.ok(/visibility: sheetSvg \? 'hidden' : 'visible'/.test(src), 'the canvas goes invisible behind the plan, not unmounted');
  assert.ok(/const topSvg = useMemo\(/.test(src), 'the plan is drawn once per project, not once per render');
});
