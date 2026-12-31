import assert from 'node:assert/strict';
import { test } from 'node:test';
import { swingModeFor } from '../src/ui/ThreeView';

/**
 * «إغلاق الدرف ما بتتقفلش»: the technical view forced every door open, so the close control did nothing in the view
 * the app opens on. The inside of a carcass is a separate switch (`internals`); the swing is his.
 */
test('the technical view does not open the doors behind his back', () => {
  assert.equal(swingModeFor('closed', true), 'closed');
});

test('and an open swing is still the one he asked for', () => {
  assert.equal(swingModeFor('all', true), 'all');
  assert.equal(swingModeFor('one', false), 'one');
});

test('until he picks a swing, the drawing shows the inside and the render shows the kitchen', () => {
  // 30 Dec: «الأبواب والأدراج تفتح في العرض الهندسي، والداخل باين». The old forced-open drawing is what made «إغلاق
  // الدرف» a dead button; `auto` answers both — open where he reads the inside, shut where the client sees a kitchen —
  // and any choice of his own wins in both views, which is the test above.
  assert.equal(swingModeFor('auto', true), 'all');
  assert.equal(swingModeFor('auto', false), 'closed');
});

test('the app opens on the automatic swing, not on a closed one', async () => {
  const { DEFAULT_VIEW_3D } = await import('../src/ui/viewMode');
  assert.equal(DEFAULT_VIEW_3D.swing, 'auto', 'the tab opens with the fronts following the mode, not shut by default');
  assert.equal(DEFAULT_VIEW_3D.presentation, 'technical', 'and it opens on the drawing, which is where the inside shows');
});
