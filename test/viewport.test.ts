import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clampView, fitToStage, MIN_OVERLAP, zoomAt, type Box } from '../src/render2d/viewport';

/** The drawing he measured: the whole plan with its dimension chains, on the phone's stage. */
const drawing: Box = { x: 0, y: 0, w: 6159, h: 4595 };
const phone = { w: 360, h: 352 };
const share = (v: Box, c: Box) => ({ w: c.w / v.w, h: c.h / v.h });

test('fit puts the drawing at 92% of the stage on its limiting axis and centres it', () => {
  const v = fitToStage(drawing, phone);
  const s = share(v, drawing);
  assert.ok(Math.abs(s.w - 0.92) < 0.001, `width share ${s.w.toFixed(3)}`);
  assert.ok(s.h >= 0.70, `height share ${s.h.toFixed(3)}`);
  // centred: the drawing's centre is the view's centre on both axes
  assert.ok(Math.abs(v.x + v.w / 2 - (drawing.x + drawing.w / 2)) < 0.01);
  assert.ok(Math.abs(v.y + v.h / 2 - (drawing.y + drawing.h / 2)) < 0.01);
  // and it holds on a tablet stage as well
  const tablet = fitToStage(drawing, { w: 512, h: 394 });
  const st = share(tablet, drawing);
  assert.ok(Math.abs(st.w - 0.92) < 0.001 || Math.abs(st.h - 0.92) < 0.001);
});

test('the plan is on the screen at five times zoom, wherever it is zoomed from', () => {
  const fitted = fitToStage(drawing, phone);
  for (const focus of [{ x: 0, y: 0 }, { x: 6159, y: 4595 }, { x: 3000, y: 2000 }, { x: -5000, y: 9000 }]) {
    let v = fitted;
    for (let i = 0; i < 5; i++) v = zoomAt(v, 0.7, focus, drawing);
    const overlapX = Math.min(v.x + v.w, drawing.x + drawing.w) - Math.max(v.x, drawing.x);
    const overlapY = Math.min(v.y + v.h, drawing.y + drawing.h) - Math.max(v.y, drawing.y);
    assert.ok(overlapX >= v.w * MIN_OVERLAP - 0.01, `x overlap ${(overlapX / v.w).toFixed(2)} of the view`);
    assert.ok(overlapY >= v.h * MIN_OVERLAP - 0.01, `y overlap ${(overlapY / v.h).toFixed(2)} of the view`);
  }
});

test('a pan cannot walk the kitchen off the screen', () => {
  const v = clampView({ x: 90000, y: 90000, w: 1000, h: 800 }, drawing);
  const overlapX = Math.min(v.x + v.w, drawing.x + drawing.w) - Math.max(v.x, drawing.x);
  assert.ok(overlapX >= 1000 * MIN_OVERLAP - 0.01);
  const back = clampView({ x: -90000, y: -90000, w: 1000, h: 800 }, drawing);
  const overlapBack = Math.min(back.x + back.w, drawing.x + drawing.w) - Math.max(back.x, drawing.x);
  assert.ok(overlapBack >= 1000 * MIN_OVERLAP - 0.01);
});

test('zoomed out past the drawing, the view stays centred on it', () => {
  const wide = { x: -5000, y: -5000, w: 40000, h: 30000 };
  const v = clampView(wide, drawing);
  assert.equal(v.x + v.w / 2, drawing.x + drawing.w / 2);
  assert.equal(v.y + v.h / 2, drawing.y + drawing.h / 2);
});

test('a zoom keeps the point under the finger still', () => {
  const v = { x: 0, y: 0, w: 1000, h: 1000 };
  const focus = { x: 250, y: 750 };
  const next = zoomAt(v, 0.5, focus);
  assert.equal((focus.x - next.x) / next.w, 0.25);
  assert.equal((focus.y - next.y) / next.h, 0.75);
});
