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

test('the app opens with the fronts shut, and no mode opens them behind his back', async () => {
  // «أنا عايز الوحدات تتقفل وتتفتح زي ما أنا عايز» (31 Dec): a default that opens by itself is the app deciding, and he
  // said twice that the decision is his. `closed` is where the tab starts; the control is what opens it.
  const { DEFAULT_VIEW_3D } = await import('../src/ui/viewMode');
  assert.equal(DEFAULT_VIEW_3D.swing, 'closed', 'the tab opens shut');
  assert.equal(swingModeFor('closed', true), 'closed', 'and the drawing does not open them');
  assert.equal(swingModeFor('closed', false), 'closed');
});
