import assert from 'node:assert/strict';
import { test } from 'node:test';
import { technicalSurface } from '../src/ui/ThreeView';

/**
 * The technical view is a display mode over the same 3D geometry, not a second drawing: every surface either
 * keeps what it is or loses its colour to the drawing. His reference (the engineering image he sent) is grey on
 * white with a black hob, so the rule is pinned here rather than left to the renderer.
 */

test('an appliance keeps its own face in the technical view', () => {
  assert.equal(technicalSurface('unit', true), 'keep');
});

test('a window keeps its glass', () => {
  assert.equal(technicalSurface('opening', false), 'keep');
});

test('walls stay solid: the cutaway, not a transparency, is what lets you see inside', () => {
  // A see-through wall shows its own back face through its front and reads as two planes, not a room.
  assert.equal(technicalSurface('wall', false), 'solid');
});

test('the ceiling is not drawn at all: the reference drawing is open-topped', () => {
  // Not even in outline: floating lines across the top read as geometry that failed to load.
  assert.equal(technicalSurface('ceiling', false), 'hide');
});

test('carcasses, fronts and the floor lose their colour', () => {
  for (const k of ['unit', 'corner', 'floor', 'frame', 'sill'] as const) {
    assert.equal(technicalSurface(k, false), 'solid', k);
  }
});
