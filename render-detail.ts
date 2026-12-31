import { writeFileSync, mkdirSync } from 'node:fs';
import { unitDetailSvg, detailPageTitle } from './src/render2d/unitDetailSvg';
import { withHeading } from './src/export/sheet';
import type { CornerUnit, Project } from './src/core/types';
const outDir = process.argv[2] ?? '/tmp/detail';
mkdirSync(outDir, { recursive: true });
const base = (u: CornerUnit): Project => ({
  schemaVersion: 1, id: 'p', name: 'Kitchen', ceilingHeight: 2800, wallThickness: 100,
  room: [{ x: 0, y: 0 }, { x: 4100, y: 0 }, { x: 4100, y: 3600 }, { x: 0, y: 3600 }],
  openings: [], columns: [], settings: { windowClearance: 0, minUnitWidth: 200 }, units: [u],
  worktop: { thickness: 30, frontOverhang: 20, sideOverhang: 0 }, points: [],
} as Project);
const cases: Array<[string, CornerUnit]> = [
  ['lfold', { shape: 'corner', id: 'c1', name: 'ركنة L بضلفتين', category: 'base', vertex: 0, cornerKind: 'lFold', legA: 1000, legB: 1000, depthA: 600, depthB: 600, height: 820, elevation: 80, leaves: 2, doors: 2 } as CornerUnit],
  ['drawers', { shape: 'corner', id: 'c2', name: 'ركنة L بضلفتين', category: 'base', vertex: 0, cornerKind: 'chamfer135', mech: 'drawers', legA: 1200, legB: 1000, depthA: 600, depthB: 600, height: 900, elevation: 0, drawers: 3 } as CornerUnit],
];
for (const [name, u] of cases) {
  const p = base(u);
  const svg = unitDetailSvg(p, u.id)!;
  writeFileSync(`${outDir}/${name}.svg`, withHeading(svg, detailPageTitle(p, u.id)!));
  console.log(name, detailPageTitle(p, u.id), '| viewBox', /viewBox="[^"]*"/.exec(svg)![0]);
}
