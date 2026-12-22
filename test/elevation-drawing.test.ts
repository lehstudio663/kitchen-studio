import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { wallFrames } from '../src/core/room';
import { migrateProject } from '../src/model/project';
import { sampleKitchen } from '../src/model/sample';
import { elevationChain, elevationSvg } from '../src/render2d/elevationSvg';
import { labelBox } from '../src/render2d/labelPlace';

const his = () => migrateProject(JSON.parse(readFileSync(new URL('./fixtures/user-kitchen-4100x3600.kcad.json', import.meta.url), 'utf8')));
const countKind = (svg: string, kind: string): number => (svg.match(new RegExp(`data-kind="${kind}"`, 'g')) ?? []).length;

test('the chain under every elevation closes on the wall length it is printed under', () => {
  for (const p of [his(), sampleKitchen()]) {
    for (const f of wallFrames(p.room)) {
      const floor = elevationChain(p, f.index).filter((s) => s.layer === 'floor');
      const sum = floor.reduce((a, s) => a + (s.x1 - s.x0), 0);
      if (!floor.length) continue;
      assert.equal(Math.round(sum), Math.round(f.length), `${p.name} wall ${f.index}: ${floor.map((s) => Math.round(s.x1 - s.x0)).join('+')} must be ${f.length}`);
    }
  }
});

test('wall 3 carries the cleaner tall unit and the corner base leg, and the numbers add up to 3600', () => {
  const p = his();
  const floor = elevationChain(p, 3).filter((s) => s.layer === 'floor').sort((a, b) => a.x0 - b.x0);
  assert.deepEqual(floor.map((s) => Math.round(s.x1 - s.x0)), [400, 20, 640, 600, 20, 900, 20, 1000]);
  assert.equal(floor[0]!.kind, 'unit', 'the 400 cleaner tall unit');
  assert.equal(floor[floor.length - 1]!.kind, 'corner', 'the 1000 leg of the corner base');
  const svg = elevationSvg(p, 3);
  for (const n of ['400', '1000', '900', '640', '600']) assert.ok(svg.includes(`>${n}</text>`), `the chain prints ${n}`);
});

test('a corner upper that stops below the second tier is marked open, with its own size', () => {
  const p = his();
  for (const wall of [1, 3]) {
    const svg = elevationSvg(p, wall);
    assert.equal(countKind(svg, 'corner-void'), 1, `wall ${wall} marks the notch`);
    assert.ok(svg.includes('>فراغ</text>'), 'it says plainly that the corner is open');
    assert.ok(svg.includes('500×500'), 'and gives the size');
    assert.ok(svg.includes('فراغ أعلى الركنة 500×500 مم من منسوب 2300 مم'), 'the schedule carries it too');
  }
  assert.equal(countKind(elevationSvg(p, 0), 'corner-void'), 0, 'a wall with no notch marks none');
  assert.equal(countKind(elevationSvg(p, 2), 'corner-void'), 0);
});

test('the 50 mm reveals either side of the window are drawn as window clearance, not as bare wall', () => {
  const svg = elevationSvg(his(), 0);
  const bands = [...svg.matchAll(/<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)" class="clear"[^>]*data-kind="window-clearance"/g)];
  assert.equal(bands.length, 2, 'both reveals');
  assert.deepEqual(bands.map((m) => Number(m[1])), [1400, 2650], 'at 1400-1450 and 2650-2700');
  assert.deepEqual(bands.map((m) => Number(m[3])), [50, 50], '50 mm wide');
  assert.ok(svg.includes('خلوص 50'), 'and named on the drawing');
  assert.ok(svg.includes('خلوص الشباك · 50 مم'), 'and in the schedule');
});

test('nothing the elevation writes sits on a cabinet face', () => {
  // The rule the drawing is held to: a face carries geometry only. Names, sizes and codes go outside it or
  // into the schedule, so a fabricator never reads a number as a dimension of the door it is printed on.
  for (const p of [his(), sampleKitchen()]) {
    for (const f of wallFrames(p.room)) {
      const svg = elevationSvg(p, f.index);
      const drawing = svg.split('data-kind="elevation-unit-schedule"')[0] ?? '';
      const faces: Array<{ x0: number; y0: number; x1: number; y1: number }> = [];
      const rect = /<rect x="([-\d.]+)" y="([-\d.]+)" width="([\d.]+)" height="([\d.]+)" class="(unit|corner|wallu|corneru)"/g;
      let m: RegExpExecArray | null;
      while ((m = rect.exec(drawing))) faces.push({ x0: +m[1]!, y0: +m[2]!, x1: +m[1]! + +m[3]!, y1: +m[2]! + +m[4]! });
      const text = /<text x="([-\d.]+)" y="([-\d.]+)" font-size="([\d.]+)"[^>]*>([^<]*)<\/text>/g;
      const bad: string[] = [];
      while ((m = text.exec(drawing))) {
        const box = labelBox(+m[1]!, +m[2]!, m[4]!, +m[3]!);
        if (faces.some((f2) => box.x0 < f2.x1 && f2.x0 < box.x1 && box.y0 < f2.y1 && f2.y0 < box.y1)) bad.push(`${m[4]} on wall ${f.index}`);
      }
      assert.deepEqual(bad, [], `text printed on a face: ${bad.join(', ')}`);
    }
  }
});

test('every band of the chain tiles the wall, so its numbers add up to the length printed under it', () => {
  for (const p of [his(), sampleKitchen()]) {
    for (const f of wallFrames(p.room)) {
      const chain = elevationChain(p, f.index);
      const keys = [...new Set(chain.map((s) => `${s.layer}:${s.tier}`))];
      for (const k of keys) {
        const segs = chain.filter((s) => `${s.layer}:${s.tier}` === k).sort((a, b) => a.x0 - b.x0);
        const overlaps = segs.some((s, i) => i > 0 && s.x0 < segs[i - 1]!.x1 - 0.5);
        if (overlaps) continue; // two things stacked over one stretch: not one chain, and it says so
        const sum = segs.reduce((t, s) => t + (s.x1 - s.x0), 0);
        assert.ok(Math.abs(sum - f.length) < 1, `band ${k} on wall ${f.index} adds to ${sum}, not ${f.length}`);
        assert.ok(Math.abs(segs[0]!.x0) < 0.5 && Math.abs(segs[segs.length - 1]!.x1 - f.length) < 0.5, `band ${k} does not reach both ends`);
      }
    }
  }
});

test('two numbers in one row of the chain are never close enough to read as one', () => {
  for (const p of [his(), sampleKitchen()]) {
    for (const f of wallFrames(p.room)) {
      const svg = elevationSvg(p, f.index);
      const drawing = svg.split('data-kind="elevation-unit-schedule"')[0] ?? '';
      const rows = new Map<string, Array<{ x: number; half: number }>>();
      const re = /<text x="([-\d.]+)" y="([-\d.]+)" font-size="([\d.]+)" class="dim[^"]*"[^>]*>([^<]*)<\/text>/g;
      let m: RegExpExecArray | null;
      while ((m = re.exec(drawing))) {
        const size = Number(m[3]);
        const half = (m[4]!.length * size * 0.6) / 2;
        const key = m[2]!;
        rows.set(key, [...(rows.get(key) ?? []), { x: Number(m[1]), half }]);
      }
      for (const [y, items] of rows) {
        items.sort((a, b) => a.x - b.x);
        for (let i = 1; i < items.length; i++) {
          const gap = items[i]!.x - items[i]!.half - (items[i - 1]!.x + items[i - 1]!.half);
          assert.ok(gap > 60, `two numbers ${gap.toFixed(0)} mm apart in one row at y=${y} on wall ${f.index}`);
        }
      }
    }
  }
});

test('the wall length is printed as a total, not as one more number in the chain', () => {
  const svg = elevationSvg(his(), 0);
  assert.ok(svg.includes('data-kind="chain-total"'), 'the total is marked');
  assert.ok(/الإجمالي 4100 مم/.test(svg), 'and it says it is the total');
});

test('every dimension row on every sheet adds up to the wall, not just the row in the frame', () => {
  // The rule, applied to the drawing rather than to one example: a row of numbers printed under or over a wall is
  // a chain, so its numbers add up to that wall's length. Rows are marked with data-row by the renderer.
  for (const p of [his(), sampleKitchen()]) {
    for (const f of wallFrames(p.room)) {
      const svg = elevationSvg(p, f.index);
      const rows = new Map<string, number[]>();
      const re = /data-row="([^"]+)"[^>]*>([^<]*)</g;
      let m: RegExpExecArray | null;
      while ((m = re.exec(svg))) {
        const v = Number(m[2]!.replace(/[^\d.]/g, ''));
        if (!Number.isFinite(v) || v === 0) continue;
        rows.set(m[1]!, [...(rows.get(m[1]!) ?? []), v]);
      }
      if (!rows.size) continue; // a bare wall has nothing to dimension and says so by printing no row
      for (const [row, nums] of rows) {
        const sum = nums.reduce((a, b) => a + b, 0);
        assert.ok(Math.abs(sum - f.length) <= 1.5, `row ${row} on wall ${f.index} adds to ${sum}, not ${f.length} (${nums.join('+')})`);
      }
    }
  }
});
