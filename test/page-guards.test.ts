import test from 'node:test';
import assert from 'node:assert/strict';
import { frameStats, labelMismatch, pageVerdict, viewsMissingLabel } from '../src/export/pageGuards';
import { engineerPageVerdict } from '../src/export/sheet';
import { preflight } from '../src/core/preflight';
import { sampleKitchen } from '../src/model/sample';

const rule16 = (p: ReturnType<typeof sampleKitchen>, sheet?: Parameters<typeof preflight>[1]) => preflight(p, sheet).find((r) => r.rule === 16)!;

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

test('16: a page with no header fails the rule, by name; every page stamped passes', () => {
  const pages = (hasHeader: boolean[]) => ({ pages: hasHeader.map((h, i) => ({ name: `ص${i + 1}`, meanLuma: 240, ink: 0.2, pageScale: 40, labels: [], hasHeader: h })) });
  const missing = rule16(sampleKitchen(), pages([true, true, false]));
  assert.equal(missing.status, 'fail');
  assert.match(missing.messageAr, /ص3/, 'the page with no header is named');
  assert.equal(rule16(sampleKitchen(), pages([true, true, true])).status, 'pass');
  assert.equal(rule16(sampleKitchen()).status, 'nodata', 'with no sheet it says when, not «تمام»');
  // A photograph never goes through the header: it is exempt by name, and the exemption is printed, not silent.
  const withPicture = { pages: [
    { name: 'ص1', meanLuma: 240, ink: 0.2, pageScale: 40, labels: [], hasHeader: true },
    { name: 'المنظور', meanLuma: 240, ink: 0.2, pageScale: 0, labels: [], hasHeader: false, image: true },
  ] };
  const r16 = rule16(sampleKitchen(), withPicture);
  assert.equal(r16.status, 'pass', 'a clean sheet stays clean');
  assert.match(r16.messageAr, /صفحة صورة معفية/, 'and the exemption is said out loud');
});

test('15: a wall with no elevation page fails by name; every wall covered passes', () => {
  const p = sampleKitchen();
  const walls = 4;
  // The sheet numbers its wall pages from the model index, which starts at 0: «واجهة حيطة 0» is page one of the walls.
  const pages = (n: number) => ({ pages: Array.from({ length: n }, (_, i) => ({ name: `واجهة حيطة ${i + 1}`, meanLuma: 240, ink: 0.2, pageScale: 30, labels: [], hasHeader: true, wall: i })) });
  assert.equal(preflight(p, pages(walls)).find((r) => r.rule === 15)!.status, 'pass');
  const short = preflight(p, pages(walls - 1)).find((r) => r.rule === 15)!;
  assert.equal(short.status, 'fail');
  assert.match(short.messageAr, /حيطة 4/, 'the wall that lost its page is named, counting from one like the sheet');
  assert.equal(preflight(p).find((r) => r.rule === 15)!.status, 'nodata');
});
