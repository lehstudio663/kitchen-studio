/* The 3D tab's own rules, held as statements about its state rather than as button wiring.
 *
 * Three of these were reported to the owner as done and then came back: the ceiling's default in the technical
 * drawing, the way back to the fit after a drag, and the two display modes being exclusive. A test that reads the
 * state object is the only way to know a button still means what the note beside it says.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_VIEW_3D, withFlat, withFullShot, withTechnical } from '../src/ui/viewMode';

test('the tab opens on the technical drawing, with no ceiling over it', () => {
  assert.equal(DEFAULT_VIEW_3D.preset, 'paper', 'the fit is the preset the app opens on');
  assert.equal(DEFAULT_VIEW_3D.technical, true, 'a drawing, not the lit render');
  assert.equal(DEFAULT_VIEW_3D.flat, false);
  assert.equal(DEFAULT_VIEW_3D.ceiling, false, '«السقف مقفول افتراضي في العرض الهندسي»');
  assert.equal(DEFAULT_VIEW_3D.walls, true);
  assert.equal(DEFAULT_VIEW_3D.signal, 0);
});

test('the tab has two modes and no third one: turning the drawing off is the colouring', () => {
  // «التاب التفاعلي: technical و flat بس — مفيش حالة تالتة.» The lit render is not a state of this tab.
  const colour = withTechnical(DEFAULT_VIEW_3D, false);
  assert.equal(colour.technical, false);
  assert.equal(colour.flat, true, 'the only thing beside the drawing is the flat colouring');
  assert.equal(colour.ceiling, true, 'a coloured room keeps its ceiling: the slab is a surface, not a lid over a drawing');
  const back = withTechnical(colour, true);
  assert.equal(back.technical, true);
  assert.equal(back.flat, false);
  assert.equal(back.ceiling, false);
  // And the same from the other side: the colouring off is the drawing, never a lit render.
  const drawn = withFlat({ ...DEFAULT_VIEW_3D, flat: true, technical: false }, false);
  assert.equal(drawn.technical, true);
  assert.equal(drawn.flat, false);
});

test('a display mode never stacks on the other', () => {
  const flat = withFlat(DEFAULT_VIEW_3D, true);
  assert.equal(flat.flat, true);
  assert.equal(flat.technical, false, 'flat colour is not drawn on top of the technical drawing');
  // And the technical view turns flat off, not the other way round.
  const tech = withTechnical({ ...DEFAULT_VIEW_3D, flat: true }, true);
  assert.equal(tech.technical, true);
  assert.equal(tech.flat, false);
  // Turning a mode OFF leaves the other one alone.
  assert.equal(withFlat({ ...DEFAULT_VIEW_3D, technical: true, flat: true }, false).technical, true);
});

test('«لقطة كاملة» comes back to the fit from any preset, and again from the fit', () => {
  for (const preset of ['corner', 'top', 'eye', 'front0', 'front3'] as const) {
    const v = withFullShot({ ...DEFAULT_VIEW_3D, preset, signal: 4 });
    assert.equal(v.preset, 'paper', `from ${preset}`);
    assert.equal(v.signal, 5, 'the signal is what makes the view take the preset again');
  }
  // Already on the fit, after an orbit that moved the camera away from it: the signal must still move, or the button
  // is a no-op in the commonest case there is.
  const again = withFullShot({ ...DEFAULT_VIEW_3D, preset: 'paper', signal: 9 });
  assert.equal(again.preset, 'paper');
  assert.equal(again.signal, 10);
});

test('the full shot changes nothing else about the view', () => {
  const before = { ...DEFAULT_VIEW_3D, walls: false, technical: false, ceiling: true, swing: 'all' as const };
  const after = withFullShot(before);
  assert.deepEqual({ ...after, signal: before.signal }, before);
});
