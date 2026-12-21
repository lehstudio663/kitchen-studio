import test from 'node:test';
import assert from 'node:assert/strict';
import { migrateProject } from '../src/model/project';
import { sinkModel, SINK_STANDARD, SINK_COLOUR } from '../src/core/baseDetails';
import type { Project, StraightUnit } from '../src/core/types';
import { readFileSync } from 'node:fs';

const load = (): Project => migrateProject(JSON.parse(readFileSync('test/fixtures/user-kitchen-4100x3600.kcad.json', 'utf8')));

/** A plain sink base of the given width, on wall 0 of the fixture, with nothing else in the way. */
function sinkUnit(p: Project, width: number): StraightUnit {
  return {
    id: 'sink-std', shape: 'straight', name: 'وحدة حوض', category: 'base', applianceKind: 'sink',
    wall: 0, along: 0, width, depth: 600, height: 900, elevation: 0, doors: 2, leaves: 2,
    sinkUnit: { bandHeight: 200, colour: SINK_COLOUR },
    plinth: { height: 80, colour: '#433C34' },
  } as StraightUnit;
}

test('the bowl is the standard size whatever the unit width', () => {
  const p = load();
  const seen = [700, 800, 900, 1200].map((w) => {
    const u = sinkUnit(p, w);
    p.units.push(u);
    const m = sinkModel(p, u)!;
    p.units.pop();
    assert.ok(m, `a ${w} sink base carries a bowl`);
    return { w, bw: Math.round(m.bw), bd: Math.round(m.bd), x0: m.x0, x1: m.x1 };
  });
  for (const s of seen) {
    assert.equal(s.bd, SINK_STANDARD.bowlDepth, `the bowl depth at ${s.w}`);
    assert.equal(s.bw, SINK_STANDARD.bowlWidth, `the bowl width at ${s.w}`);
    // centred along the unit
    assert.ok(Math.abs(s.x0 - (s.w - s.x1)) < 0.001, `the bowl is centred at ${s.w}`);
  }
});

test('a narrow unit keeps a bowl that fits, and never a bowl larger than the counter', () => {
  const p = load();
  for (const w of [300, 450]) {
    const u = sinkUnit(p, w);
    p.units.push(u);
    const m = sinkModel(p, u)!;
    p.units.pop();
    assert.ok(m.bw <= w - 120 + 0.001, `${w} unit: bowl ${m.bw} leaves a margin`);
    assert.ok(m.bw >= 180, `${w} unit: the bowl stays usable`);
    assert.equal(Math.round(m.bw), Math.min(520, Math.max(180, w - 120)), `${w} unit: the bowl is what fits`);
  }
});

test('the tap stands centred behind the bowl, clear of it', () => {
  const p = load();
  const u = sinkUnit(p, 900);
  p.units.push(u);
  const m = sinkModel(p, u)!;
  p.units.pop();
  assert.ok(m.tapY < m.y0, 'the tap is behind the bowl, not in it');
  assert.ok(m.y0 - m.tapY >= 30, 'and clear of its back edge');
  const cx = m.tapFoot.reduce((a, q) => a + q.x, 0) / m.tapFoot.length;
  const mid = (m.at(0, 0).x + m.at(m.w, 0).x) / 2;
  assert.ok(Math.abs(cx - mid) < 2, 'the tap sits on the middle of the unit');
});
