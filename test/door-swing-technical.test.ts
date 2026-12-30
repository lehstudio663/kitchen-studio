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
