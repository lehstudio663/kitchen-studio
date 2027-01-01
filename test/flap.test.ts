import assert from 'node:assert/strict';
import { test } from 'node:test';
import { frontSpan, frontsOf } from '../src/core/fronts2';
import { elevationSvg } from '../src/render2d/elevationSvg';
import { azimuthArc } from '../src/ui/ThreeView';
import { hardwareRows } from '../src/core/hardware';
import { sampleKitchen } from '../src/model/sample';
import { createProject } from '../src/model/project';
import type { Project, StraightUnit } from '../src/core/types';

/**
 * The flap door (owner, 22 Dec 23:48): one leaf across the whole unit, hinged on the top edge, uppers only. It
 * reads like a drawer front and is not a drawer, and on the sheet it is marked with the existing hinge line
 * turned across the top edge plus the word «قلاب» in the schedule — no fourth vocabulary for the paper.
 */
const upper = (extra: Partial<StraightUnit> = {}): StraightUnit => ({
  shape: 'straight', id: 'f', name: 'علوي', category: 'wall', wall: 0, along: 0,
  width: 600, depth: 350, height: 800, elevation: 1500, ...extra,
});
const room = (units: StraightUnit[]): Project => ({ ...createProject({ name: 'flap', width: 3000, length: 2400 }), units });

test('a flap upper is one leaf across the whole front, hinged at the top', () => {
  const f = frontsOf(upper({ flap: true, doorType: 'glass' }));
  assert.equal(f.length, 1);
  assert.equal(f[0]!.kind, 'leaf');
  assert.equal(f[0]!.hinge, 'top');
  assert.equal(f[0]!.face, 'glass', 'the flap keeps the door face he chose');
  assert.equal(f[0]!.width, frontSpan(upper({ flap: true })), 'one leaf, never split by the width rule');
  // One FRONT_GAP at the top and one at the bottom, 2.5 each (795, was 796 under the old 2).
  assert.equal(f[0]!.height, 800 - 2.5 * 2);
});

test('a flap is uppers only: on a base unit the field is ignored, not half-applied', () => {
  const base = { ...upper({ flap: true, doors: 2 }), category: 'base' as const, elevation: 0, height: 900 };
  const f = frontsOf(base);
  assert.equal(f.length, 2);
  assert.ok(f.every((s) => s.hinge !== 'top'));
});

test('the sheet marks it with the hinge line across the top edge and the word in the schedule', () => {
  const svg = elevationSvg(room([upper({ flap: true }), upper({ id: 'g', name: 'علوي', along: 600 })]), 0);
  assert.ok(svg.includes('data-hinge="top"'), 'the flap carries the top hinge mark');
  const hinge = svg.match(/<line[^>]*data-hinge="top"[^>]*>/)?.[0] ?? '';
  const y = Number(/y1="([-\d.]+)"/.exec(hinge)?.[1]);
  assert.ok(Number.isFinite(y), 'the mark has a position');
  // The ordinary leaf beside it keeps the side mark, so the two read differently on the same wall.
  assert.ok(svg.includes('data-kind="hinge"') && !svg.match(/<line[^>]*data-kind="hinge"(?![^>]*data-hinge)[^>]*>/)?.[0]?.includes('data-hinge'), 'side marks are still side marks');
  assert.ok(svg.includes('قلاب'), 'the schedule names it in words');
});

test('the corner view may not swing behind the kitchen, and the limit comes from the units', () => {
  const c = { x: 0, z: 0 };
  // One wall of units to the north: the camera keeps the whole southern half.
  const one = azimuthArc([{ x: -1, z: 1 }, { x: 0, z: 1 }, { x: 1, z: 1 }], c);
  assert.ok(one, 'a one-wall kitchen is clamped');
  // The units' own 90-degree wedge is out, less a 10-degree margin at each end: 360 - 90 - 20 degrees left.
  assert.ok(Math.abs((one.max - one.min) - (Math.PI * 2 - Math.PI / 2 - (20 * Math.PI) / 180)) < 1e-6, 'the units side is excluded');
  // An L takes two sides, so the camera is left with the opposite quarter.
  const l = azimuthArc([{ x: -1, z: 1 }, { x: 0, z: 1 }, { x: 1, z: 1 }, { x: -1, z: 0 }, { x: -1, z: -1 }, { x: -1.4, z: -1.4 }], c);
  assert.ok(l, 'an L is clamped tighter than one wall');
  assert.ok(l.max - l.min < one.max - one.min, 'an L leaves less room than one wall');
  // No units, no limit.
  assert.equal(azimuthArc([], c), null);
  // Units round three sides: no view worth clamping to, so the camera is left alone.
  const round = [0, 60, 120, 180, 240, 300].map((d) => ({ x: Math.cos((d * Math.PI) / 180), z: Math.sin((d * Math.PI) / 180) }));
  assert.equal(azimuthArc(round, c), null, 'units all the way round: no side to stand on, so no limit');
});

test('the unit number moves off a hinge mark instead of the hinge moving off the number', () => {
  const badge = (svg: string, id: string) => {
    const tag = svg.match(new RegExp(`<circle[^>]*data-kind="unit-number"[^>]*data-id="${id}"[^>]*>`))?.[0] ?? '';
    return { x: Number(/cx="([-\d.]+)"/.exec(tag)?.[1]), y: Number(/cy="([-\d.]+)"/.exec(tag)?.[1]) };
  };
  // A single left-hinged leaf: the tag goes to the far side of the front, not over the hinge.
  // The side has to be chosen for a hinge mark to be drawn at all: the sheet no longer prints one on an assumed side.
  const one = elevationSvg(room([upper({ id: 'a', width: 400, name: 'علوي', leafHinges: ['left'] })]), 0);
  const hingeTag = one.match(/<line[^>]*data-kind="hinge"[^>]*>/)?.[0] ?? '';
  const hinge = Number(/x1="([-\d.]+)"/.exec(hingeTag)?.[1]);
  const b1 = badge(one, 'a');
  assert.ok(b1.x > hinge + 150, `the number sits at ${b1.x}, the hinge at ${hinge}`);
  // A flap's hinge runs across the middle of the top edge, so its number drops below it.
  const two = elevationSvg(room([upper({ id: 'b', width: 400, name: 'علوي', flap: true })]), 0);
  const b2 = badge(two, 'b');
  const topHinge = two.match(/<line[^>]*data-hinge="top"[^>]*>/)?.[0] ?? '';
  const hy = Number(/y1="([-\d.]+)"/.exec(topHinge)?.[1]);
  assert.ok(Number.isFinite(hy), 'the flap mark is drawn');
  assert.ok(b2.y > hy + 100, `the number sits at ${b2.y}, the top-edge mark at ${hy}`);
});

/**
 * A flap is held up by something, and what holds it is ordered by name.
 *
 * His own design stays the default: a lift-up flap on a pair of stays. Lift-Up Stay and bi-fold are options beside it,
 * and the bi-fold is two leaves that fold once as it rises, because that is what gets made and what the hinge count
 * and the cut list have to see.
 */
test('his flap is still the default: one leaf, a pair of stays', () => {
  const u: StraightUnit = { shape: 'straight', id: 'f', name: 'قلاب', category: 'wall', wall: 0, along: 0, width: 700, depth: 350, height: 450, elevation: 1500, flap: true };
  const fronts = frontsOf(u);
  assert.equal(fronts.length, 1);
  assert.equal(fronts[0]!.hinge, 'top');
  const rows = hardwareRows([{ kind: 'leaf', height: fronts[0]!.height, elevation: u.elevation, flap: true }]);
  assert.ok(rows.some((r) => r.item === 'مسند قلاب' && r.count === 2), 'a pair of stays per flap');
});

test('a Lift-Up Stay is one per leaf, and it replaces the pair', () => {
  const rows = hardwareRows([{ kind: 'leaf', height: 450, elevation: 1500, flap: true, flapMechanism: 'stay' }]);
  assert.ok(rows.some((r) => r.item === 'Lift-Up Stay' && r.count === 1));
  assert.ok(!rows.some((r) => r.item === 'مسند قلاب'), 'the old stay is not ordered as well');
});

test('a bi-fold flap is two leaves and a double stay', () => {
  const u = { shape: 'straight' as const, id: 'f', name: 'قلاب', category: 'wall' as const, wall: 0, along: 0, width: 700, depth: 350, height: 450, elevation: 1500, flap: true, flapMechanism: 'biFold' as const };
  const fronts = frontsOf(u);
  assert.equal(fronts.length, 2, 'two leaves');
  assert.equal(fronts[0]!.height + fronts[1]!.height, 450 - 2.5 * 2, 'they fill the front between the gaps');
  const rows = hardwareRows(fronts.map((f) => ({ kind: 'leaf' as const, height: f.height, elevation: 1500, flap: true, flapMechanism: 'biFold' as const })));
  assert.ok(rows.some((r) => r.item === 'مسند قلاب مزدوج'));
});
