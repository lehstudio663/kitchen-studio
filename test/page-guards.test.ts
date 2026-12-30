import test from 'node:test';
import assert from 'node:assert/strict';
import { frameStats, labelMismatch, pageVerdict, viewsMissingLabel } from '../src/export/pageGuards';
import { engineerPageVerdict } from '../src/export/sheet';

const canvas = (fill: number, w = 4, h = 4): Uint8ClampedArray => {
  const px = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i += 1) { px[i * 4] = fill; px[i * 4 + 1] = fill; px[i * 4 + 2] = fill; px[i * 4 + 3] = 255; }
  return px;
};

test('a white frame is blank and a black frame is black - neither is a page', () => {
  const white = frameStats(canvas(255), 4, 4);
  assert.equal(pageVerdict(white.mean, white.ink), 'blank');
  const black = frameStats(canvas(0), 4, 4);
  assert.equal(pageVerdict(black.mean, black.ink), 'black');
  const ink = canvas(255, 10, 10);
  for (let i = 0; i < 40; i += 1) { ink[i * 4] = 0; ink[i * 4 + 1] = 0; ink[i * 4 + 2] = 0; }
  const drawn = frameStats(ink, 10, 10);
  assert.equal(pageVerdict(drawn.mean, drawn.ink), 'ok');
});

test('a view at its own scale without a label is named', () => {
  const labels = [{ name: '', ratio: 2 }, { name: 'واجهة', ratio: 30 }];
  assert.deepEqual(viewsMissingLabel('', labels, 30), ['2'], 'the 1:2 view has no name of its own');
  assert.deepEqual(viewsMissingLabel('', [{ name: 'قطاع', ratio: 2 }], 30), [], 'a named view is labelled');
});

test('a label that disagrees with the drawing is caught', () => {
  assert.deepEqual(labelMismatch([{ name: 'قطاع الضلفة', ratio: 2, printed: 60 }]), ['قطاع الضلفة: printed 1:60, drawn 1:2']);
  assert.deepEqual(labelMismatch([{ name: 'مسقط', ratio: 40, printed: 40 }]), []);
  assert.deepEqual(labelMismatch([{ name: 'مسقط', ratio: 39.97, printed: 40 }]), [], 'a rounding is not a fault');
});

test('a sheet that lost its picture says so — and says why, in words he can act on', () => {
  assert.deepEqual(engineerPageVerdict(null, null), { keep: false, why: 'الكاميرا مرجعتش صورة أصلًا' });
  assert.deepEqual(engineerPageVerdict({ dataUrl: 'x' }, null), { keep: false, why: 'الصورة مفيهاش حبر' });
  assert.equal(engineerPageVerdict({ dataUrl: 'x' }, { mean: 0, ink: 1 }).keep, false, 'black is not a page');
  assert.equal(engineerPageVerdict({ dataUrl: 'x' }, { mean: 250, ink: 0 }).keep, false, 'blank is not a page');
  assert.equal(engineerPageVerdict({ dataUrl: 'x' }, { mean: 240, ink: 0.2 }).keep, true);
});
