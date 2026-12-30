import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ceilingLightGrid } from '../src/ui/ThreeView';

/**
 * «عايز الشغل ده يتطبق على أي مطبخ أعمله»: six fixed spots were measured on his 2400x2100 room, and a 4100x3600
 * room would get the same six with a dark middle. The grid follows the floor it lights.
 */
const room = (w: number, d: number) => ({ minX: 0, maxX: w, minY: 0, maxY: d });

test('a small room gets the lamps it needs, a big one gets more of them', () => {
  const small = ceilingLightGrid(room(2400, 2100));
  const big = ceilingLightGrid(room(4100, 3600));
  assert.ok(big.cols * big.rows > small.cols * small.rows,
    `4100x3600 got ${big.cols * big.rows} lamps and 2400x2100 got ${small.cols * small.rows}`);
  assert.ok(small.cols >= 1 && small.rows >= 1);
  assert.ok(big.cols <= 4 && big.rows <= 4, 'never more than four a side: a phone renders this');
});

test('the lamps stand inside the room they light, evenly spaced', () => {
  const rooms: Array<[number, number]> = [[2400, 2100], [4100, 3600], [6000, 1500], [3000, 3000]];
  for (const [w, d] of rooms) {
    const g = ceilingLightGrid(room(w, d));
    for (const p of g.points) {
      assert.ok(p.x > 0 && p.x < w / 1000, `lamp x ${p.x} is outside a ${w} mm room`);
      assert.ok(p.z > 0 && p.z < d / 1000, `lamp z ${p.z} is outside a ${d} mm room`);
    }
    // One lamp per column and row, no two on top of each other.
    assert.equal(g.points.length, g.cols * g.rows);
    const xs = new Set(g.points.map((p) => p.x.toFixed(4)));
    assert.equal(xs.size, g.cols);
  }
});

test('a longer room does not get a brighter one — it gets more lamps', () => {
  const small = ceilingLightGrid(room(2400, 2100));
  const big = ceilingLightGrid(room(4800, 4200));
  // The floor moved with the share: at 22% of the old grid a lamp carries 0.4 cd, and the old 1.5 clamp held the
  // number above it whatever the share said - a value written and never reaching a lamp.
  assert.ok(big.intensity <= 5.4 && big.intensity >= 0.35);
  assert.ok(big.intensity >= small.intensity, 'a lamp carrying more floor is not dimmer');
});
