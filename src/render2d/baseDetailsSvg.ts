import type { Project, Unit } from '../core/types';
import { hasSinkBase, plinthPart, sinkModel } from '../core/baseDetails';
import { frameToWorld, wallFrames } from '../core/room';
import { centroid, type Vec } from '../core/geometry';
import { escapeSvg } from './unitSymbols';

const pts = (p: Vec[]) => p.map(q=>`${q.x.toFixed(1)},${q.y.toFixed(1)}`).join(' ');
const poly = (p: Vec[], fill: string, line: string, w: number, attrs = '') => `<polygon points="${pts(p)}" fill="${fill}" stroke="${line}" stroke-width="${w}" ${attrs}/>`;
export function sinkPlan(p: Project,u: Unit): string {
  // The plan keeps its approved appliance symbol for an older «حوض»: the bowl and the cut-out are the model's,
  // drawn in the elevation, the 3D and the export, and the plan is read for measurements.
  if (!hasSinkBase(u)) return '';
  const m = sinkModel(p,u);
  if (!m) return '';
  const q = m.at(m.w/2,(m.y0+m.y1)/2);
  const sw = Math.min(m.w,m.d)*.04;
  const end = m.at(m.w/2,m.d*.385);
  const t = m.at(m.w/2,m.d*.15);
  return `<g data-kind="dedicated-sink" data-id="${escapeSvg(u.id)}" pointer-events="none"><title>وحدة حوض. رموز تصميم وليست قالب قص.</title>${poly(m.shell,m.colour,'#22313d',sw,'data-cue="rim"')}${poly(m.cavity,'#76B1CD','#334c63',sw*.64,'data-cue="bowl"')}<circle cx="${q.x}" cy="${q.y}" r="${sw*.76}" fill="#e7f3fa" stroke="#334c63" stroke-width="${sw*.52}"/>${poly(m.tapFoot,'#DDE5EA','#26313d',sw*.68,'data-cue="tap"')}<line x1="${t.x}" y1="${t.y}" x2="${end.x}" y2="${end.y}" stroke="#293842" stroke-linecap="round" stroke-width="${sw*1.34}"/><line x1="${t.x}" y1="${t.y}" x2="${end.x}" y2="${end.y}" stroke="#E3EDF2" stroke-linecap="round" stroke-width="${sw*.45}"/></g>`;
}

/** Show a dashed under-cabinet colour strip in plan, not a new dimension outline. */
export function plinthPlan(p: Project,u: Unit): string {
  const part = plinthPart(p,u);
  if (!part) return '';
  const pairs: [Vec,Vec][] = [];
  if (u.shape === 'straight') {
    const w = wallFrames(p.room)[u.wall];
    if (!w) return '';
    const start = u.along + Math.min(u.width*.25, Math.max(32,u.endRadius?.start ?? 0));
    const end = u.along + u.width - Math.min(u.width*.25, Math.max(32,u.endRadius?.end ?? 0));
    const y = u.depth - Math.min(35,u.depth*.12);
    pairs.push([frameToWorld(w,start,y),frameToWorld(w,end,y)]);
  } else {
    const vertices = part.points;
    const c = centroid(vertices);
    const inset = (x: Vec, toward: Vec): Vec => ({x:x.x*.93+toward.x*.04+c.x*.03, y:x.y*.93+toward.y*.04+c.y*.03});
    for (const i of (u.shape === 'corner' && u.cornerKind === 'lFold' ? [2,3] : [2])) {
      const a=vertices[i], b=vertices[i+1];
      if (a&&b) pairs.push([inset(a,b),inset(b,a)]);
    }
  }
  return `<g data-kind="plinth-plan" data-id="${escapeSvg(u.id)}" pointer-events="none"><title>الثقل / السوكلو تحت الوحدة</title>${pairs.map(([a,b])=>`<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="#fdf5df" stroke-width="56" stroke-linecap="round"/><line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="${part.colour}" stroke-width="42" stroke-dasharray="74 36" stroke-linecap="round"/>`).join('')}</g>`;
}
