import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkProject } from '../src/core/checks';
import { insideOrOn, pointInPolygon, type Vec } from '../src/core/geometry';
import {
  CAROUSEL_TRAY_MM, FOLD_DEG, carouselRadius, chamferLine, cornerGeom, cornerGrip, cornerInterior, cornerLeaves,
  cornerMechOf, cornerMechProblem, cornerMechsFor, cornerOpen, cornerPlanMarks, leafQuad, leafOutward,
} from '../src/core/corner';
import { hardwareRows } from '../src/core/hardware';
import { designTakeoff } from '../src/core/takeoff';
import { frontsOf } from '../src/core/fronts2';
import type { CornerUnit, FreeUnit, Project, StraightUnit, Unit } from '../src/core/types';
import { unitFootprint } from '../src/core/units';
import { addUnit } from '../src/model/commands';
import { createProject } from '../src/model/project';
import { buildScene } from '../src/render3d/scene';
import { overlaps } from '../src/core/leafSwing';
import { exportScene } from '../src/render3d/sceneExport';
import { elevationSvg } from '../src/render2d/elevationSvg';
import { planSvg } from '../src/render2d/planSvg';
import { newUnitOr } from '../src/ui/logic';

const room = (): Project => createProject({ name: 'corner', width: 4100, length: 3600 });

/** A 900 x 900 corner in the square corner at vertex 0: leg A runs along wall 0, leg B along wall 3. */
const corner = (over: Partial<CornerUnit> = {}): CornerUnit => ({
  shape: 'corner', id: 'c', name: 'ركنة', category: 'base', vertex: 0,
  legA: 900, legB: 900, depthA: 600, depthB: 600, height: 900, elevation: 0, ...over,
});
const lCorner = (over: Partial<CornerUnit> = {}): CornerUnit => corner({ cornerKind: 'lFold', ...over });
const chamfer = (over: Partial<CornerUnit> = {}): CornerUnit => corner({ cornerKind: 'chamfer135', ...over });

const all = (pts: Vec[], f: (p: Vec) => boolean): boolean => pts.every(f);
const centre = (pts: Vec[]): Vec => ({ x: pts.reduce((s, p) => s + p.x, 0) / pts.length, y: pts.reduce((s, p) => s + p.y, 0) / pts.length });

test('a leaf sits on its own leg: leg A starts where leg B ends, not inside it', () => {
  const p = room();
  const g = cornerGeom(p.room, lCorner());
  const leaves = cornerLeaves(lCorner());
  const a = leaves.find((l) => l.side === 'A')!;
  const b = leaves.find((l) => l.side === 'B')!;
  // Leg A's exposed front runs from the inner corner (x = depthB) to the leg's end; a leaf that started at the
  // corner itself would stand inside leg B's body, which is where it was before this fix.
  // CORNER_LEAF_GAP is 2.5 now (one gap for every leaf, the owner's 31 Dec answer), so the leaf starts at 602.5.
  assert.equal(a.along, 600 + 2.5, 'leaf A starts at the inner corner');
  assert.equal(a.width, 900 - 600 - 2.5);
  assert.equal(b.along, 600 + 2.5, 'leaf B starts at the inner corner on its own leg');
  const quadA = leafQuad(g, a);
  assert.ok(quadA.every((q) => q.y >= 599 && q.y <= 621), 'leaf A is on the front face of leg A');
  assert.ok(quadA.every((q) => q.x >= 600), 'leaf A never reaches into leg B');
  const quadB = leafQuad(g, b);
  assert.ok(quadB.every((q) => q.x >= 599 && q.x <= 621), 'leaf B is on the front face of leg B');
});

test('each mechanism brings its own fronts, and the blind ones keep the second leg shut', () => {
  assert.deepEqual(cornerLeaves(lCorner()).map((l) => l.side), ['A', 'B'], 'the folding pair has a leaf on each leg');
  assert.deepEqual(cornerLeaves(chamfer()).map((l) => l.side), ['face'], 'the 135° corner has one leaf on the chamfer');
  const carousel = cornerLeaves(chamfer({ mech: 'carousel' }));
  assert.equal(carousel.length, 1);
  // The diagonal leaf is cut back by one gap at each end: 2 x 2.5 = 5, not the 6 of the old 3 mm corner gap.
  assert.ok(Math.abs(carousel[0]!.width - (Math.hypot(300, 300) - 5)) < 0.001, 'the leaf spans the diagonal, less a reveal');
  const drawers = cornerLeaves(chamfer({ mech: 'drawers', drawers: 3 }));
  assert.equal(drawers.length, 3, 'three drawer fronts on the diagonal face');
  assert.ok(drawers.every((l) => l.drawer));
  assert.ok(drawers[0]!.y < drawers[1]!.y && drawers[1]!.y < drawers[2]!.y, 'stacked bottom up');
  const lemans = cornerLeaves(lCorner({ mech: 'lemans' }));
  assert.deepEqual(lemans.map((l) => l.side), ['A'], 'one door, on the leg that faces the room');
  const lemansB = cornerLeaves(lCorner({ mech: 'lemans', doorSide: 'B' }));
  assert.deepEqual(lemansB.map((l) => l.side), ['B']);
  assert.equal(cornerMechOf(lCorner()), 'fold');
  assert.equal(cornerMechOf(chamfer()), 'carousel', 'a 135° base corner is a carousel behind its door');
  assert.equal(cornerMechOf(chamfer({ elevation: 1500 })), 'diagonal', 'a 135° wall corner is a plain diagonal door');
});

test('a mechanism that does not fit the body is reported, not silently built', () => {
  assert.ok(cornerMechProblem(lCorner({ mech: 'carousel' }))?.includes('135'));
  assert.ok(cornerMechProblem(chamfer({ mech: 'fold' }))?.includes('L body'));
  assert.ok(cornerMechProblem(lCorner({ mech: 'lemans', elevation: 1500, height: 800, category: 'wall' }))?.includes('floor'));
  assert.equal(cornerMechProblem(lCorner({ mech: 'lemans' })), null);
  assert.deepEqual(cornerMechsFor(chamfer({ elevation: 1500 })).map((m) => m.id), ['diagonal', 'carousel']);
  const p = addUnit(lCorner({ mech: 'carousel' }))(room());
  assert.ok(checkProject(p).some((i) => i.code === 'BAD_CORNER_UNIT' && i.unitIds.includes('c')));
});

test('the folding pair folds 60° on its own hinge and then swings out, both leaves ending in the room', () => {
  const p = room();
  const u = lCorner();
  const open = cornerOpen(p.room, u);
  assert.equal(open.blocked, false);
  assert.equal(open.folded, FOLD_DEG, 'Blum bi-fold hinge: 60°');
  assert.equal(open.leaves.length, 2);
  const body = unitFootprint(p.room, u);
  for (const leaf of open.leaves) {
    assert.ok(all(leaf.points, (q) => insideOrOn(q, p.room)), `${leaf.side} is inside the room`);
    assert.ok(leaf.open && leaf.turned > 60, `${leaf.side} is open`);
  }
  // The two leaves are joined: the leaf that folds turned further than the one on the carcass hinge.
  const turned = open.leaves.map((l) => l.turned).sort((a, b) => a - b);
  assert.equal(turned[1]! - turned[0]!, FOLD_DEG, 'the folded leaf turns its own 60° more');
  // Both leaves left the carcass: a door that opens inside the cabinet is not open.
  for (const leaf of open.leaves) {
    assert.ok(!pointInPolygon(centre(leaf.points), body), `${leaf.side} stands clear of the body`);
  }
  // The pair moved off the two front faces: the leaf on leg A is no longer on the line y = 600.
  const a = open.leaves.find((l) => l.side === 'A')!;
  assert.ok(Math.max(...a.points.map((q) => q.y)) > 700, 'the carcass leaf swung into the room');
});

test('a door that would swing into a cabinet stays shut, and the model says so', () => {
  const p = room();
  const u = lCorner();
  const blocker: FreeUnit = {
    shape: 'free', id: 'block', name: 'block', category: 'base', pos: { x: 1000, y: 900 },
    rot: 0, width: 300, depth: 300, height: 900, elevation: 0,
  };
  const body = unitFootprint(p.room, blocker);
  // The blocker is tested by OVERLAP, not by "is one of the leaf's corners inside the cabinet". A leaf whose edge
  // crosses the cabinet with none of its four corners inside it is a leaf cut in half, and the corner version of this
  // question said «no collision» to it (review, 31 Dec: the test was weaker than its own name).
  const open = cornerOpen(p.room, u, { blocks: (poly) => overlaps(poly, body, 0) });
  const clear = cornerOpen(p.room, u);
  assert.ok(clear.leaves[0]!.turned >= 75, 'with nothing in the way it opens wide');
  assert.ok(open.blocked || open.leaves[0]!.turned < clear.leaves[0]!.turned, 'a cabinet in the way stops it earlier, never through it');
  // and it is never drawn through the blocker
  for (const leaf of open.leaves) {
    assert.ok(!leaf.points.some((q) => pointInPolygon(q, body)), `${leaf.side} is not drawn inside the blocker`);
  }
});

test('the diagonal door opens outward, on the face that looks into the room', () => {
  const p = room();
  const u = chamfer();
  const g = cornerGeom(p.room, u);
  const closed = leafQuad(g, cornerLeaves(u)[0]!);
  const out = leafOutward(closed);
  const open = cornerOpen(p.room, u);
  assert.equal(open.blocked, false);
  const far = open.leaves[0]!.points[1]!;
  const farClosed = closed[1]!;
  const moved = { x: far.x - farClosed.x, y: far.y - farClosed.y };
  assert.ok(moved.x * out.x + moved.y * out.y > 100, 'the leaf turned the way its face looks');
  assert.ok(open.leaves[0]!.turned >= 75, 'a diagonal door opens well past square');
  assert.ok(all(open.leaves[0]!.points, (q) => insideOrOn(q, p.room)));
});

test('the grip sits where the mechanism puts it: one on the folding leaf, a vertical one on a diagonal door', () => {
  const fold = cornerGrip(lCorner())!;
  assert.equal(fold.side, 'B', 'the leaf that is not on the carcass hinge');
  assert.ok(fold.alongMm > 200, 'at its free end');
  assert.equal(fold.vertical, true);
  // A base front is grabbed near its top edge - but the grip is 160 mm of bar, and its TOP has to stay inside the
  // leaf. Measured with the bar's thickness instead of its length, the grip ended 82 mm above the door.
  const foldLeaf = cornerLeaves(lCorner()).find((l) => l.side === fold.side)!;
  assert.ok(fold.heightMm > 500, 'a base front is grabbed near its top edge');
  assert.ok(fold.heightMm + fold.bar.w <= foldLeaf.height - 55, 'and the whole bar stays on the leaf');
  const foldSwapped = cornerGrip(lCorner({ doorSide: 'B' }))!;
  assert.equal(foldSwapped.side, 'A', 'swap the carcass hinge and the grip moves to the other leaf');

  const diag = cornerGrip(chamfer())!;
  assert.equal(diag.side, 'face');
  assert.equal(diag.vertical, true);
  const leaf = cornerLeaves(chamfer())[0]!;
  assert.ok(Math.abs(leaf.width - diag.alongMm - 63) < 0.001, '63 mm in from the opening edge');
  assert.ok(Math.abs(diag.heightMm - (leaf.height - 160) / 2) < 0.001, 'centred in height');

  const drawers = cornerGrip(chamfer({ mech: 'drawers', drawers: 3 }))!;
  assert.equal(drawers.vertical, false, 'a drawer is pulled by the grip in its top edge');

  const wall = cornerGrip(lCorner({ elevation: 1500, height: 800, category: 'wall' }))!;
  assert.equal(wall.heightMm, 60, 'an upper is grabbed near its bottom edge');
});

test('what is inside is inside: trays, baskets and boxes all stay in the corner footprint', () => {
  const p = room();
  const cases: Array<[CornerUnit, string, number]> = [
    [chamfer({ mech: 'carousel' }), 'corner-tray', 2],
    [lCorner({ mech: 'lemans' }), 'corner-tray', 2],
    [lCorner({ mech: 'magic' }), 'corner-basket', 2],
    [chamfer({ mech: 'drawers', drawers: 3 }), 'drawer-box', 9],
    [lCorner(), 'shelf', 2],
  ];
  for (const [u, cue, count] of cases) {
    const parts = cornerInterior(p.room, u, { open: false });
    const of = parts.filter((q) => q.cue === cue);
    assert.equal(of.length, count, `${u.mech ?? 'fold'}: ${count} ${cue}`);
    const body = unitFootprint(p.room, u);
    for (const part of parts) {
      const inside = part.points.every((q) => pointInPolygon(q, body) || insideOrOn(q, body));
      assert.ok(inside, `${part.id} stands inside the corner body`);
    }
    assert.ok(parts.every((q) => q.z1 > q.z0 && q.z1 <= u.elevation + u.height), 'and inside the unit height');
  }
  // A carousel turns its trays when the door is open; shut, they face the door.
  const shut = cornerInterior(p.room, chamfer({ mech: 'carousel' }), { open: false });
  const open = cornerInterior(p.room, chamfer({ mech: 'carousel' }), { open: true });
  assert.notDeepEqual(shut.find((q) => q.cue === 'corner-tray')!.points, open.find((q) => q.cue === 'corner-tray')!.points);
});

test('the plan shows the mechanism inside the corner and marks the grip', () => {
  const p = addUnit(chamfer({ mech: 'carousel' }))(room());
  const svg = planSvg(p);
  assert.ok(svg.includes('data-kind="corner-tray"'), 'the trays are on the plan');
  assert.ok(svg.includes('data-kind="corner-grip"'), 'and so is the grip');
  assert.ok(svg.includes('data-kind="corner-post"'), 'the post holds them');
  const blind = addUnit(lCorner({ mech: 'magic', id: 'm' }))(room());
  assert.ok(planSvg(blind).includes('data-kind="corner-basket"'), 'baskets, for the Magic Corner');
});

test('the elevation draws the blind corner as one door and one closed leg', () => {
  const p = addUnit(lCorner({ mech: 'lemans' }))(room());
  const wall0 = elevationSvg(p, 0);
  const wall3 = elevationSvg(p, 3);
  assert.ok(wall0.includes('data-kind="leaf"'), 'the door is on wall 0');
  assert.ok(wall0.includes('data-kind="corner-grip"'), 'with its grip marked');
  assert.ok(!wall3.includes('data-kind="leaf"'), 'the blind leg carries no door');
  assert.ok(wall3.includes('data-kind="corner-blind"'), 'and says it is blind');
  assert.ok(wall0.includes('لو مانس'), 'the schedule names the mechanism');
});

test('the 3D draws the corner shut and open, and shows the mechanism when it opens', () => {
  const p = addUnit(chamfer({ mech: 'carousel' }))(room());
  const shut = buildScene(p);
  const open = buildScene(p, { swing: { mode: 'all' } });
  const shutFronts = shut.polygons.filter((q) => q.unitId === 'c' && (q.cue === 'front' || q.cue === 'front-glass'));
  const openFronts = open.polygons.filter((q) => q.unitId === 'c' && (q.cue === 'front' || q.cue === 'front-glass'));
  assert.equal(shutFronts.length, 1, 'one diagonal door, shut');
  assert.equal(openFronts.length, 1);
  assert.notDeepEqual(shutFronts[0]!.points, openFronts[0]!.points, 'and it has moved');
  assert.ok(open.polygons.some((q) => q.unitId === 'c' && q.cue === 'corner-tray'), 'the trays are drawn when it opens');
  assert.ok(!shut.polygons.some((q) => q.unitId === 'c' && q.cue === 'corner-tray'), 'and not when it is shut');
  assert.ok(shut.polygons.some((q) => q.unitId === 'c' && q.cue === 'grip'), 'the grip is on the leaf');
});

test('the export tells the render desk the mechanism, the leaves, the grip and the inside', () => {
  const p = addUnit(lCorner({ mech: 'magic' }))(room());
  const doc = exportScene(p);
  const out = doc.units3d.find((u) => u.id === 'c')!;
  assert.ok(out.corner, 'the corner block is there');
  assert.equal(out.corner!.mech, 'magic');
  assert.equal(out.corner!.leaves.length, 1);
  assert.equal(out.corner!.leaves[0]!.quad.length, 4, 'the leaf as a plan quad');
  assert.ok(out.corner!.grip && out.corner!.grip.whyEn.length > 10, 'and where the handle goes, with its reason');
  assert.equal(out.corner!.interior.filter((q) => q.cue === 'corner-basket').length, 2);
});

test('the trolley stands where he puts it, carries an appliance, and opens like a drawer', () => {
  // His ruling, 29 Dec 03:34, replaces the earlier voice note: «الترولي يبقى حر المكان ومش قاعدة ثابتة، وشكله علبة
  // بتتشد زي الدرج جواها جهاز». The earlier note («الترولي على الحيطة») is superseded, and this test records the change
  // instead of the old rule: a free body anywhere, never a base unit on a wall.
  const p = room();
  const made = newUnitOr(p, 'trolley', 1, 'ترولي');
  const u = made.unit as Unit;
  assert.ok(u, 'a trolley can be made');
  assert.equal(u.shape, 'free', 'free standing, not on a wall');
  assert.ok(u.pullout, 'it is a pull-out box');
  assert.equal(u.width, 450);
  const fronts = frontsOf(u);
  assert.equal(fronts.length, 1, 'one front, full height');
  assert.equal(fronts[0]!.kind, 'drawer', 'and it opens like a drawer');
  assert.ok(Math.abs(fronts[0]!.height - (u.height - 4)) < 6, 'the whole front is the box');

  const placed = addUnit(u)(p);
  assert.equal(unitFootprint(placed.room, placed.units[0]!).length, 4);
  assert.equal(checkProject(placed).filter((i) => i.unitIds.includes(u.id) && i.severity === 'error').length, 0);
});

test('the trolley in the 3D: the box comes out with the appliance inside it', () => {
  const p = room();
  const u = newUnitOr(p, 'trolley', 0, 'ترولي').unit!;
  const project = addUnit(u)(p);
  const shut = buildScene(project);
  const open = buildScene(project, { swing: { mode: 'all' } });
  const front = (sc: typeof shut): Vec[] => sc.polygons.find((q) => q.id === `${u.id}-front0`)!.points;
  assert.ok(!shut.polygons.some((q) => q.id.includes('-pull-appliance')), 'nothing is pulled out when it is shut');
  assert.ok(open.polygons.some((q) => q.id.includes('-pull-appliance')), 'the appliance comes out with the box');
  assert.ok(open.polygons.filter((q) => q.id.includes('-pull-')).length >= 5, 'the box has a bottom, sides and a back');
  const moved = centre(front(open));
  const at = centre(front(shut));
  assert.ok(Math.hypot(moved.x - at.x, moved.y - at.y) > 300, 'the front really came out');
});

test('the trolley pulled out shows its appliance at eye level, not a plate of the box', () => {
  // His ruling, 29 Dec 11:11: «لما الترولي مسحوب: وش الصندوق يبقى وش الجهاز نفسه — الجهاز باين من مستوى العين، مش
  // مخفي ورا لوح كامل. لما الترولي مقفول: الشكل يبقى زي أي وحدة — وش نضيف من بره، مفيش فراغات.» The first pass drew
  // the box's own full plate in front of the appliance, so the appliance could only be seen from directly above.
  const p = room();
  const u = newUnitOr(p, 'trolley', 0, 'ترولي').unit!;
  const project = addUnit(u)(p);
  const shut = buildScene(project);
  const open = buildScene(project, { swing: { mode: 'all' } });
  const boxWidth = (u as unknown as { width: number }).width;
  const face = (sc: typeof shut): { width: number; height: number; depth: number; colour: string | undefined } => {
    const q = sc.polygons.find((x) => x.id === `${u.id}-front0`)!;
    const xs = q.points.map((v) => v.x), ys = q.points.map((v) => v.y);
    return { width: Math.max(...xs) - Math.min(...xs), height: Math.max(...q.points.map((v) => v.y)) - Math.min(...q.points.map((v) => v.y)), depth: Math.max(...ys), colour: q.colour };
  };
  const s = face(shut), o = face(open);
  // Shut: one clean full face — the box's own front, no gaps.
  assert.ok(Math.abs(s.width - (boxWidth - 4)) < 2, `the shut front covers the box face (${s.width})`);
  assert.equal(s.colour, undefined, 'and it is the plain unit front, not an appliance face');
  // Pulled out: the box's own plate is gone; the appliance's face is the front, at the mouth.
  assert.ok(o.width < s.width - 60, `the pulled front is the appliance, not a full plate (${o.width} of ${s.width})`);
  assert.ok(o.colour !== undefined, 'and it carries the appliance face, not the board colour');
  const body = open.polygons.find((q) => q.id === `${u.id}-pull-appliance`)!;
  assert.ok(body, 'the appliance body is there');
  const bodyDepth = Math.max(...body.points.map((v) => v.y));
  assert.ok(bodyDepth > o.depth - 10, `the appliance stands in the box mouth, not behind it (${bodyDepth} vs ${o.depth})`);
  // The box keeps its sides and its back.
  for (const part of ['pull-left', 'pull-right', 'pull-back', 'pull-bottom']) {
    assert.ok(open.polygons.some((q) => q.id === `${u.id}-${part}`), `the box keeps its ${part}`);
  }
});

test('the carousel tray is a size the trade sells, not a fraction of the leg', () => {
  // Kesseböhmer Arena / Vauth-Sagel COR: 24", 28", 32" — 610, 710, 810 mm.
  assert.deepEqual([...CAROUSEL_TRAY_MM], [810, 710, 610]);
  assert.equal(carouselRadius(corner({ mech: 'carousel' })) * 2, 810, 'a 900 corner takes the 32" tray');
  assert.equal(carouselRadius(corner({ mech: 'carousel', legA: 800, legB: 800 })) * 2, 710, 'an 800 corner the 28"');
  assert.equal(carouselRadius(corner({ mech: 'carousel', legA: 700, legB: 700 })) * 2, 610, 'a 700 corner the 24"');
  // and the tray that is drawn is that tray: 810 across, so 405 from the post to its rim
  const p = room();
  const parts = cornerInterior(p.room, corner({ mech: 'carousel' }), { open: false });
  const tray = parts.find((q) => q.cue === 'corner-tray')!;
  const post = parts.find((q) => q.cue === 'corner-post')!;
  const postCentre = centre(post.points);
  const rim = Math.max(...tray.points.map((q) => Math.hypot(q.x - postCentre.x, q.y - postCentre.y)));
  assert.ok(Math.abs(rim - 405) < 3, `the tray rim is 405 mm from the post (${Math.round(rim)})`);
});

test('the mechanism hardware is counted, and the list and the drawing order the same thing', () => {
  const fold = hardwareRows([
    { kind: 'leaf', height: 894, elevation: 3, flap: false, hardware: 'wide-angle' },
    { kind: 'leaf', height: 894, elevation: 3, flap: false, hardware: 'bifold' },
  ]);
  const byItem = (rows: ReturnType<typeof hardwareRows>, name: string) => rows.find((r) => r.item === name)?.count ?? 0;
  assert.equal(byItem(fold, 'مفصلة طيّة'), 2, 'two bi-fold hinges on a full-height leaf');
  assert.equal(byItem(fold, 'مفصلة واسعة'), 2, 'and two wide-angle hinges on the carcass leaf');
  assert.equal(byItem(fold, 'مفصلة'), 0, 'the pair is not also counted as two flat doors');
  const carousel = hardwareRows([{ kind: 'leaf', height: 0, elevation: 0, flap: false, hardware: 'carousel' }]);
  assert.equal(byItem(carousel, 'عمود كاروسيل'), 1);
  const magic = hardwareRows([{ kind: 'leaf', height: 0, elevation: 0, flap: false, hardware: 'swivel' }]);
  assert.equal(byItem(magic, 'دراع لف'), 1);
  // and the elevation of a folding corner carries them
  const p = addUnit(lCorner())(room());
  const svg = elevationSvg(p, 0);
  assert.ok(svg.includes('مفصلة واسعة'), 'wall 0 carries the carcass leaf, so its wide-angle hinge is counted');
  assert.ok(svg.includes('مفصلة طيّة'), 'and the bi-fold hinge of the pair');
  const magicSvg = elevationSvg(addUnit(lCorner({ mech: 'magic' }))(room()), 0);
  assert.ok(magicSvg.includes('دراع لف'), 'the Magic Corner orders its swivel arm');
});

test('the design takeoff counts the 135° corner leaf as well', () => {
  const p = addUnit(chamfer({ mech: 'carousel' }))(room());
  const { rows, omittedUnitNames } = designTakeoff(p);
  assert.equal(omittedUnitNames.length, 0);
  assert.equal(rows.length, 1, 'one leaf on the diagonal face');
  assert.ok(Math.abs(rows[0]!.width - (Math.hypot(300, 300) - 5)) < 0.001);
  assert.equal(rows[0]!.kind, 'leaf');
});
