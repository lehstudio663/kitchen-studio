import { Raycaster, Vector3 } from 'three';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { canPlinth, hasSinkBase, plinthHeight, plinthPart, sinkBandHeight, sinkModel, sinkTowelBar } from '../src/core/baseDetails';
import { frontProblems, frontsOf } from '../src/core/fronts2';
import { unitFootprint } from '../src/core/units';
import { worktopSlabs } from '../src/core/worktop';
import { createProject, deserializeProject, serializeProject } from '../src/model/project';
import { newUnitOr } from '../src/ui/logic';
import { planSvg } from '../src/render2d/planSvg';
import { elevationSvg } from '../src/render2d/elevationSvg';
import { buildScene } from '../src/render3d/scene';
import { sceneGroup } from '../src/render3d/glb';
import { exportScene } from '../src/render3d/sceneExport';

const demo = () => {
  const empty = createProject({name:'test',width:2600,length:2000});
  const u = newUnitOr(empty,'sinkUnit',1,'وحدة حوض').unit!;
  assert.ok(hasSinkBase(u));
  return { p:{...empty,units:[u]}, u };
};

test('sink base catalogue yields a base, 80 mm plinth, 65 mm fixed front and exactly two doors', () => {
  const {p,u}=demo();
  assert.equal(plinthHeight(u),80);
  // The strip is the 35 mm profile over the 30 mm face his own unit has, not a 200 mm blank band.
  assert.equal(sinkBandHeight(u),65);
  // PANEL_GAP 2.5 (it was 2): the strip at 897.5 - 65 = 832.5, the doors from 80 + 2.5 = 82.5 to 830 - 82.5 = 747.5.
  assert.deepEqual(frontsOf(u).map(f=>[f.kind,f.y,f.height]),[['panel',832.5,65],['leaf',82.5,747.5],['leaf',82.5,747.5]]);
  assert.deepEqual(frontProblems(u),[]);
  assert.equal(worktopSlabs(p)[0]?.z0,900);
  assert.equal(worktopSlabs(p)[0]?.z1,930);
  assert.equal(canPlinth({...u,category:'wall', elevation:1500}),false);
});

test('editing band, plinth height and colour persists without moving footprint or worktop', () => {
  const {p,u}=demo();
  const edited={...u,sinkUnit:{...u.sinkUnit,bandHeight:225},plinth:{height:95,colour:'#149977'}};
  const q=deserializeProject(serializeProject({...p,units:[edited]}));
  const qU=q.units[0]!;
  assert.deepEqual(unitFootprint(q.room,qU),unitFootprint(p.room,u));
  assert.equal(plinthPart(q,qU)?.colour,'#149977');
  assert.equal(sinkBandHeight(qU),225);
  // 95 plinth + PANEL_GAP 2.5 = 97.5 (was 97 at a 2 mm gap).
  assert.equal(frontsOf(qU)[1]?.y,97.5);
  assert.deepEqual(worktopSlabs(p),worktopSlabs(q));
});

test('the plan shows the real shape and tap; elevation shows fixed band, two doors and plinth', () => {
  const {p,u}=demo();
  const plan=planSvg(p);
  assert.match(plan,/data-kind="dedicated-sink"/);
  assert.match(plan,/data-cue="tap"/);
  assert.match(plan,/data-kind="plinth-plan"/);
  const elevation=elevationSvg(p,u.wall);
  assert.match(elevation,/height="65\.0"[^>]+data-kind="sink-fixed-panel"/);
  assert.equal((elevation.match(/data-kind="leaf"/g)??[]).length,2);
  assert.match(elevation,/height="80\.0"[^>]+data-kind="plinth"/);
  assert.match(elevation,/data-kind="sink-tap"/);
  assert.doesNotMatch(elevation.split('data-kind="elevation-unit-schedule"')[0]!, /وحدة حوض/, "no label drawn across the doors");
  assert.match(elevation.split('data-kind="elevation-unit-schedule"')[1]!, /وحدة حوض/, "unit name remains in the separate schedule");
});

test('app 3D and GLB have actual worktop cutout, hollow basin, water representation, tap and base', () => {
  const {p,u}=demo();
  const cut=worktopSlabs(p)[0]?.holes?.[0];
  assert.deepEqual(cut,sinkModel(p,u)?.hole);
  const scene=buildScene(p);
  const parts=scene.polygons.filter(g=>g.unitId===u.id);
  // Four side strips, not one block with a hole: the bowl cannot be filled by a renderer that ignores holes.
  assert.equal(parts.filter((g)=>(g.cue??'').startsWith('sink-basin-side')).length, 4);
  assert.ok(parts.some(g=>g.cue==='sink-water' && g.z1<900));
  // The tap: a post on the worktop, a bend, and a spout that ends INSIDE the bowl — not behind it, where the water
  // would have landed on the stone.
  const post = parts.find((g) => g.cue === 'sink-tap-post');
  assert.ok(post, 'the tap post is in the scene');
  assert.ok(Math.abs(post!.z0 - 930) < 1, 'the post stands on the worktop');
  const tip = parts.find((g) => g.cue === 'sink-tap-tip');
  assert.ok(tip, 'the spout is drawn');
  const hole = sinkModel(p, u)!.hole;
  const xs = hole.map((q) => q.x);
  const ys = hole.map((q) => q.y);
  const cx = tip!.points.reduce((a, q) => a + q.x, 0) / tip!.points.length;
  const cy = tip!.points.reduce((a, q) => a + q.y, 0) / tip!.points.length;
  assert.ok(cx > Math.min(...xs) && cx < Math.max(...xs) && cy > Math.min(...ys) && cy < Math.max(...ys), 'the spout hangs over the bowl');
  assert.ok(parts.some(g=>g.cue==='plinth' && g.z1===80));
  assert.ok(!scene.boxes.some(g=>g.id===u.id),'an opaque unit box must not block the basin');
  const group=sceneGroup(p);
  // The plinth is one strip per RUN now, not a box per unit: it is named for the wall it follows.
  const plinthName = scene.polygons.find((g) => g.cue === 'plinth' && g.unitId === u.id)!.id;
  for(const k of [`worktop-${u.id}`, plinthName, `${u.id}-sink-water`, `${u.id}-sink-tap-tip`]) assert.ok(group.getObjectByName(k),k);
  const model=sinkModel(p,u)!;
  const centre=model.at(model.w/2, model.d*.55);
  group.updateMatrixWorld(true);
  const ray=new Raycaster(new Vector3(centre.x/1000,1.05,-centre.y/1000),new Vector3(0,-1,0));
  assert.equal(ray.intersectObject(group.getObjectByName(`worktop-${u.id}`)!).length,0,'top triangulation has an open hole');
  assert.ok(ray.intersectObject(group.getObjectByName(`${u.id}-sink-water`)!).length>0,'the open hole reaches the illustrated water');
  assert.equal(exportScene(p).worktop.slabs[0]?.holes?.length,1);
});

test('an older «حوض» keeps its own symbol and carcass, and still gets a bowl and a real cut-out', () => {
  const {p,u}=demo();
  const legacy={...u,sinkUnit:undefined,plinth:undefined};
  const old={...p,units:[legacy]};
  // The plan keeps the approved appliance symbol; the bowl belongs to the elevation, the 3D and the export.
  assert.match(planSvg(old),/data-appliance="sink"/);
  assert.doesNotMatch(planSvg(old),/dedicated-sink/);
  // The plinth is no longer conditional on a record: an older sink gets the 80 like every base unit, because its fixed
  // front sits ABOVE the plinth and not instead of it (owner's correction, 31 Dec). So `plinth-plan` is expected here
  // where it used to be absent.
  assert.match(planSvg(old),/plinth-plan/);
  // Build 88: a hole in his counter is the app's fault, whichever catalogue row the sink came from.
  assert.equal(worktopSlabs(old)[0]?.holes?.length,1,'the worktop is cut for the older sink too');
  const scene=buildScene(old);
  assert.ok(scene.polygons.some(g=>(g.cue??'').startsWith('sink-rim')),'the rim is in the model');
  assert.ok(scene.polygons.some(g=>g.cue==='sink-water'),'and the water under it');
  assert.ok(scene.boxes.some(b=>b.unitId===legacy.id),'the carcass is still drawn, so the unit cannot vanish');
  // The plinth is drawn for this unit now: the absence of a record means 80 (owner's correction, 31 Dec), and the
  // fixed front sits above it rather than in its place.
  assert.ok(scene.polygons.some(g=>g.cue==='plinth'), 'the plinth is drawn like every base unit');
});

test('base and upper names and curve notes go into the separate elevation schedule', () => {
  const {p,u}=demo();
  const base={...u,id:'plain',name:'Base caption',sinkUnit:undefined,plinth:undefined,along:800,endRadius:{end:100}};
  const upper={...base,id:'upper',name:'Upper caption',category:'wall' as const,elevation:1500,endRadius:undefined};
  const svg=elevationSvg({...p,units:[u,base,upper]},u.wall);
  const [drawing,schedule]=svg.split('data-kind="elevation-unit-schedule"');
  assert.doesNotMatch(drawing!,/Base caption|Upper caption|R100|وحدة حوض/);
  assert.match(schedule!, /Base caption/);
  assert.match(schedule!, /Upper caption/);
  assert.match(schedule!, /R100/);
  assert.match(schedule!, /وحدة حوض/);
  assert.match(drawing!,/data-kind="curve"/);
});

/**
 * The towel bar, from his own sink unit: across the cabinet LESS 10 mm at each end, 85 mm under the worktop and 45 mm
 * above the doors, standing proud of the face. It is not the full unit width and it is not a groove.
 */
test('the towel bar is the unit width less 20 mm, 85 mm under the worktop, and it is on the drawing', () => {
  const { p, u } = demo();
  const bar = sinkTowelBar(p, u);
  assert.ok(bar, 'a sink unit carries a towel bar');
  assert.equal(bar!.widthMm, u.width - 20, 'the bar is 10 mm short at each end, not the full width');
  const top = u.elevation + u.height;
  assert.equal(bar!.z1, top - 85, '85 mm under the worktop');
  assert.equal(bar!.z0, top - 85 - 30, 'and 30 mm of bar');
  const scene = buildScene(p);
  assert.ok(scene.polygons.some((q) => q.cue === 'towel-bar'), 'it is in the 3D');
  const svg = elevationSvg(p, u.wall);
  assert.ok(svg.includes('data-kind="towel-bar"'), 'and on the elevation');
  assert.ok(svg.includes(`data-w="${u.width - 20}"`), 'at the length it is built');
});
