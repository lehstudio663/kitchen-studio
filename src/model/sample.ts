import type { Opening, Project, StraightUnit, CornerUnit } from '../core/types';
import { STD } from '../core/standards';
import { createProject } from './project';

/**
 * Sample kitchen, 4100 x 3600 mm: window on the north wall, door on the east wall,
 * 135-degree corner units in the north-west corner, fridge on the west wall.
 *
 * Walls: 0 = north (4100), 1 = east (3600), 2 = south (4100), 3 = west (3600).
 * Built with the same data shape a user project has: no special cases anywhere.
 */
export function sampleKitchen(): Project {
  const p = createProject({ name: 'مطبخ 4100×3600', width: 4100, length: 3600 });

  const base = (id: string, name: string, along: number, width: number, extra: Partial<StraightUnit> = {}): StraightUnit => ({
    shape: 'straight', id, name, category: 'base', wall: 0, along, width, depth: 600, height: 850, elevation: 0, ...extra,
  });
  const upper = (id: string, name: string, along: number, width: number, extra: Partial<StraightUnit> = {}): StraightUnit => ({
    shape: 'straight', id, name, category: 'wall', wall: 0, along, width, depth: 350, height: 800, elevation: STD.wallElevation, doors: 1, ...extra,
  });

  const cornerBase: CornerUnit = {
    shape: 'corner', id: 'c-base', name: 'ركنة 135 سفلي', category: 'base', vertex: 0,
    legA: 900, legB: 900, depthA: 600, depthB: 600, height: 850, elevation: 0,
  };
  const cornerUpper: CornerUnit = {
    shape: 'corner', id: 'c-upper', name: 'ركنة 135 علوي', category: 'wall', vertex: 0,
    legA: 600, legB: 600, depthA: 350, depthB: 350, height: 800, elevation: STD.wallElevation,
  };

  const openings: Opening[] = [
    { id: 'win-n', kind: 'window', wall: 0, along: 1400, width: 1500, sill: 1000, head: 2200 },
    { id: 'door-e', kind: 'door', wall: 1, along: 1400, width: 900, sill: 0, head: 2100, hinge: 'start', swing: 'in' },
  ];

  return {
    ...p,
    id: 'sample-4100x3600',
    openings,
    units: [
      cornerBase,
      base('wash', 'غسالة', 900, 600, { category: 'appliance' }),
      base('b600', 'قاعدة', 1500, 600, { drawers: 3 }),
      base('sink', 'حوض', 2100, 900, { doors: 2 }),
      base('cook', 'بوتاجاز', 3000, 900, { category: 'appliance', height: 900 }),
      base('fill', 'فاصل', 3900, 200),
      {
        shape: 'straight', id: 'fridge', name: 'تلاجة', category: 'tall', wall: 3, along: 1900,
        width: 700, depth: 700, height: 1800, elevation: 0,
      },
      cornerUpper,
      upper('u800', 'علوي زجاج', 600, 800, { glass: true }),
      upper('u600a', 'علوي', 2900, 600),
      upper('u600b', 'علوي', 3500, 600),
      {
        shape: 'straight', id: 'fridge-top', name: 'علوي تلاجة', category: 'wall', wall: 3, along: 1900,
        width: 700, depth: 600, height: 400, elevation: 1800, doors: 2,
      },
    ],
  };
}
