import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { CornerUnit, FreeUnit, StraightUnit } from '../src/core/types';
import { unitFootprint } from '../src/core/units';
import { createProject, deserializeProject } from '../src/model/project';
import { planSvg } from '../src/render2d/planSvg';
import { planAppliance } from '../src/render2d/unitSymbols';

const u = (extra: Partial<StraightUnit> = {}): StraightUnit => ({ shape: 'straight', id: 'a', name: 'تلاجه ', category: 'appliance', wall: 0, along: 700, width: 700, depth: 600, height: 900, elevation: 0, ...extra });
const room = (...units: (StraightUnit | FreeUnit | CornerUnit)[]) => ({ ...createProject({ name: 'x', width: 4400, length: 3600 }), units });
const fp = (u: StraightUnit | FreeUnit | CornerUnit) => unitFootprint(room().room, u).map(q => `${q.x.toFixed(1)},${q.y.toFixed(1)}`).join(' ');

test('legacy Arabic names resolve without mutating data; an overhead fridge cabinet remains a cabinet', () => {
  const p = deserializeProject(readFileSync(new URL('../scenes/his-kitchen.kcad.json', import.meta.url), 'utf8'));
  const before = JSON.stringify(p);
  const s = planSvg(p);
  assert.deepEqual([...s.matchAll(/data-appliance="([^"]+)"/g)].map(x => x[1]), ['sink', 'fridge', 'cooker', 'hood']);
  const upper = p.units.find(u => u.name.trim() === 'وحده تلاجه')!;
  assert.ok(s.includes(`data-kind="cabinet-fronts" data-id="${upper.id}"`));
  assert.equal(JSON.stringify(p), before);
});

test('legacy aliases, typed appliances and generic renamed units are distinguished conservatively', () => {
  assert.equal(planAppliance(u({ name: '  غسالة   أطباق ' })), 'dishwasher');
  assert.equal(planAppliance(u({name:'جهاز', applianceKind:'washer'})), 'washer');
  assert.equal(planAppliance(u({ name: 'place an unknown appliance', category: 'appliance' })), 'generic');
  assert.equal(planAppliance(u({ name: 'فاصل', panel: true })), null);
  assert.equal(planAppliance(u({ name: 'جزء فوق تلاجة', category: 'wall' })), null);
});

test('all named symbols emit visually meaningful marks, not empty groups', () => {
  const entries = [['تلاجة','illustrative-swing'],['غسالة','drum'],['بوتجاز','burner'],['حوض','drainer'],['غسالة أطباق','under-counter'],['شفاط','canopy'],['سخان','cylinder'],['ميكروويف','window'],['ديب فريزر','snowflake'],['دكت','duct']];
  for (const [name, cue] of entries) {
    const s = planSvg(room(u({name})));
    assert.ok(s.includes(`data-cue="${cue}"`), name);
  }
});

test('rotated and vertical-wall appliances preserve original footprints and move their symbols with the frame', () => {
  const { wall, along, shape, ...base } = u({ name: 'غسالة' });
  const free: FreeUnit = { ...base, shape: 'free', pos: {x: 1600, y: 1500}, rot: 36 };
  const vert = u({ id:'sink', name: 'حوض', wall: 1 });
  const s=planSvg(room(free, vert));
  assert.ok(s.includes(`points="${fp(free)}"`));
  assert.ok(s.includes(`points="${fp(vert)}"`));
  assert.match(s, /data-appliance="washer"/);
  assert.match(s, /data-appliance="sink"/);
  const outline = s.match(/<polygon points="([^\"]+)"[^>]*data-cue="bowl"/);
  assert.ok(outline);
  const x = outline[1]!.split(' ').map(pair => Number(pair.split(',')[0]));
  assert.ok(Math.max(...x) < 4400 && Math.min(...x) > 3800, 'the bowl sits inside the right-wall unit');
});

test('measured unequal leaves are drawn after fill; one leaf and L-corner marks stay visible', () => {
  const one = u({ id:'one', name:'باب واحد', category:'base', width:400, leaves:1 });
  // A stored width list is drawn as measured only when it adds up on the unit: 240 + 352.5 + the one reveal between
  // them = 595 = the span of a 600 unit. [246, 350] was written for the old 2 mm gap and no longer fits, so the unit
  // falls back to the computed split (defect 1, workshop review 31 Dec).
  const two = u({ id:'two', name:'بابين', category:'wall', width:600, leafWidths:[240,352.5], elevation:1440 });
  const corner: CornerUnit = { shape:'corner', cornerKind:'lFold', id:'corner', name:'ركنة', category:'base', vertex:0, legA:1000, legB:1000, depthA:500, depthB:500, height:900, elevation:0 };
  const s = planSvg(room(one,two,corner));
  const marks = (id: string) => s.split(`data-kind="cabinet-fronts" data-id="${id}"`)[1]?.split('</g>')[0] ?? '';
  assert.equal([...marks('one').matchAll(/data-kind="cabinet-leaf"/g)].length, 1);
  assert.deepEqual([...marks('two').matchAll(/data-width="([\d.]+)"/g)].map(x => Number(x[1])), [240,352.5]);
  assert.equal([...marks('corner').matchAll(/data-kind="cabinet-leaf"/g)].length, 2);
  assert.ok(s.indexOf(`points="${fp(two)}"`) < s.indexOf('data-kind="cabinet-fronts" data-id="one"'));
});

test('upper hidden mode hides its symbols; dimension groups are identical regardless of appliance type', () => {
  const config = u({ name:'شفاط', elevation:1500 });
  const hidden = planSvg(room(config), {showWallUnits:false});
  assert.ok(!hidden.includes('data-kind="appliance-symbol"'));
  const dim = (s: string) => [...s.matchAll(/<g class="dim"[\s\S]*?<\/g>/g)].map(x => x[0]);
  const a = planSvg(room(config, u({id: 'b', wall:2})));
  const b = planSvg(room({...config, name:'غسالة'}, u({id: 'b', wall:2})));
  assert.ok(dim(a).length > 0);
  assert.deepEqual(dim(a), dim(b));
});

test('a legacy 600 mm cabinet shows both leaves without editing the file; a 380 mm cabinet shows one', () => {
  const p = room(u({ id:'wide', name:'قاعدة', width:600, category:'base' }), u({ id:'narrow', name:'علوي', width:380, category:'wall', elevation:1500 }));
  const before = JSON.stringify(p.units);
  const s = planSvg(p);
  const counts = ['wide','narrow'].map(id => [...(s.split(`data-kind="cabinet-fronts" data-id="${id}"`)[1]?.split('</g>')[0] ?? '').matchAll(/data-kind="cabinet-leaf"/g)].length);
  assert.deepEqual(counts, [2,1]);
  assert.equal(JSON.stringify(p.units), before);
});
