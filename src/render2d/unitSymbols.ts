import { cornerFronts } from '../core/fronts';
import { endRadiusOf, frontsOf } from '../core/fronts2';
import { frameToWorld, type WallFrame } from '../core/room';
import type { Front, Unit } from '../core/types';
import type { Vec } from '../core/geometry';

export type PlanAppliance = 'fridge' | 'washer' | 'cooker' | 'sink' | 'dishwasher' | 'hood' | 'heater' | 'microwave' | 'freezer' | 'duct' | 'generic';

const alias: Record<Exclude<PlanAppliance, 'generic'>, string[]> = {
  fridge: ['تلاجه', 'ثلاجه', 'براد', 'fridge', 'refrigerator'],
  washer: ['غساله', 'غساله ملابس', 'washing machine', 'washer'],
  cooker: ['بوتاجاز', 'بوتجاز', 'موقد', 'بلاطه', 'cooker', 'hob', 'stove', 'range', 'cooktop'],
  sink: ['حوض', 'وحده حوض', 'حوض مطبخ', 'sink', 'sink unit', 'sink base', 'kitchen sink'],
  dishwasher: ['غساله اطباق', 'غساله صحون', 'dishwasher'],
  hood: ['شفاط', 'هود', 'شفاط مطبخ', 'range hood', 'extractor', 'hood'],
  heater: ['سخان', 'سخان مياه', 'سخان ميه', 'water heater', 'hot water tank'],
  microwave: ['ميكروويف', 'مايكروويف', 'ميكرويف', 'microwave'],
  freezer: ['فريزر', 'ديب فريزر', 'مجمد', 'ديب فريز', 'freezer', 'chest freezer'],
  duct: ['ماسوره شفاط', 'دكت', 'duct', 'extractor duct'],
};

function plain(s: string): string {
  return s.trim().toLowerCase().replace(/[\u064b-\u065f\u0670ـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/\s+/g, ' ');
}

/** Legacy files predate applianceKind. Match whole names only, never e.g. “وحدة تلاجة” to a fridge. */
export function planAppliance(u: Unit): PlanAppliance | null {
  if (u.panel || u.shape === 'corner') return null;
  if (u.applianceKind && Object.prototype.hasOwnProperty.call(alias, u.applianceKind)) return u.applianceKind;
  const name = plain(u.name);
  if (u.category !== 'appliance') return u.category === 'base' && alias.sink.includes(name) ? 'sink' : null;
  for (const [kind, names] of Object.entries(alias)) if (names.includes(name)) return kind as PlanAppliance;
  return 'generic';
}

export const escapeSvg = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
interface Plane { w: number; d: number; at: (x: number, y: number) => Vec }

function plane(u: Exclude<Unit, { shape: 'corner' }>, frames: WallFrame[]): Plane | null {
  if (!(u.width > 0 && u.depth > 0)) return null;
  if (u.shape === 'straight') {
    const wall = frames[u.wall];
    return wall ? { w: u.width, d: u.depth, at: (x, y) => frameToWorld(wall, u.along + x, y) } : null;
  }
  const c = Math.cos(u.rot * Math.PI / 180), s = Math.sin(u.rot * Math.PI / 180);
  return { w: u.width, d: u.depth, at: (x, y) => ({ x: u.pos.x + (x - u.width / 2) * c - (y - u.depth / 2) * s, y: u.pos.y + (x - u.width / 2) * s + (y - u.depth / 2) * c }) };
}

const n = (x: number) => x.toFixed(1);
const point = ({ x, y }: Vec) => `${n(x)},${n(y)}`;
const line = (a: Vec, b: Vec, attrs = '') => `<line x1="${n(a.x)}" y1="${n(a.y)}" x2="${n(b.x)}" y2="${n(b.y)}"${attrs ? ' ' + attrs : ''}/>`;

/** Schematic cues, kept in the appliance footprint. The fridge's small arc is an icon, not a swing clearance. */
export function applianceSymbol(u: Unit, kind: PlanAppliance, frames: WallFrame[]): string {
  if (u.shape === 'corner') return '';
  const p = plane(u, frames);
  if (!p) return '';
  const scale = Math.min(p.w, p.d);
  const sw = Math.max(7, Math.min(26, scale * 0.043));
  const { at } = p;
  const v = (x: number, y: number) => at(x * p.w, y * p.d);
  const l = (x: number, y: number, X: number, Y: number, attrs = '') => line(v(x, y), v(X, Y), attrs);
  const poly = (a: [number, number][], attrs = '') => `<polygon points="${a.map(([x, y]) => point(v(x, y))).join(' ')}"${attrs ? ' ' + attrs : ''}/>`;
  const box = (x0: number, y0: number, x1: number, y1: number, attrs = '') => poly([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], attrs);
  const circle = (x: number, y: number, r: number, attrs = '') => { const c = v(x, y); return `<circle cx="${n(c.x)}" cy="${n(c.y)}" r="${n(r * scale)}"${attrs ? ' ' + attrs : ''}/>`; };
  const dash = `stroke-dasharray="${n(1.8 * sw)} ${n(1.15 * sw)}"`;
  let detail = '';
  switch (kind) {
    case 'sink':
      detail = box(.09, .21, .91, .82) + box(.14, .29, .59, .73, 'fill="#fffdf6" data-cue="bowl"') + circle(.36, .53, .042, 'fill="#1f2933"') +
        l(.36, .13, .36, .34) + [.66, .73, .8, .86].map(x => l(x, .32, x, .7, 'data-cue="drainer"')).join('');
      break;
    case 'cooker':
      detail = box(.1, .16, .9, .89) + [[.30, .34], [.70, .34], [.30, .68], [.70, .68]].map(([x,y]) => circle(x!, y!, .103, 'fill="#fffdf6" data-cue="burner"')).join('');
      break;
    case 'washer':
      detail = box(.13, .15, .87, .86) + circle(.5, .56, .225, 'fill="#fffdf6" data-cue="drum"') + l(.23, .25, .45, .25);
      break;
    case 'fridge': {
      // A reduced cue inside the footprint rather than a guessed full-size swing with a fitted hinge side.
      const h = v(.2, .61), r = .27 * scale;
      const rest = at(.2 * p.w + r, .61 * p.d), open = at(.2 * p.w, .61 * p.d - r);
      detail = box(.12, .14, .88, .78, 'data-cue="carcass"') + l(.12, .83, .88, .83, 'data-cue="closed-door"') +
        line(h, open, 'data-cue="open-door"') + `<path d="M ${point(open)} A ${n(r)} ${n(r)} 0 0 1 ${point(rest)}" ${dash} data-cue="illustrative-swing"/>`;
      break;
    }
    case 'dishwasher':
      detail = box(.12, .15, .88, .86, dash + ' data-cue="under-counter"') + l(.23, .76, .77, .76) +
        circle(.33, .49, .075) + circle(.53, .49, .075) + circle(.73, .49, .075);
      break;
    case 'hood':
      detail = poly([[.27,.12],[.73,.12],[.91,.7],[.09,.7]], dash + ' data-cue="canopy"') + l(.22, .8, .78, .8, dash);
      break;
    case 'heater':
      detail = circle(.5, .48, .31, 'fill="#fffdf6" data-cue="cylinder"') + l(.4, .76, .4, .92) + l(.6, .76, .6, .92);
      break;
    case 'microwave':
      detail = box(.12, .22, .88, .8) + box(.2, .32, .65, .7, 'data-cue="window"') + l(.75, .38, .75, .61) + circle(.75, .68, .033);
      break;
    case 'freezer':
      detail = box(.13, .16, .87, .86) + l(.34, .74, .66, .74) + l(.5, .28, .5, .63) + l(.33,.36,.67,.56) + l(.33,.56,.67,.36, 'data-cue="snowflake"');
      break;
    case 'duct':
      detail = box(.23, .16, .77, .79, dash + ' data-cue="duct"') + l(.25, .19, .75, .76, dash);
      break;
    case 'generic':
      detail = box(.15, .15, .85, .85, dash) + l(.28,.72,.72,.28) + l(.28,.28,.72,.72);
      break;
  }
  const title = kind === 'fridge' ? `${u.name.trim()} • رمز توضيحي، مش قياس فتحة الباب` : u.name.trim();
  return `<g data-kind="appliance-symbol" data-appliance="${kind}" data-id="${escapeSvg(u.id)}" stroke="#1f2933" stroke-width="${n(sw)}" stroke-linecap="round" stroke-linejoin="round" fill="none" pointer-events="none"><title>${escapeSvg(title)}</title>${detail}</g>`;
}

/** Cabinet front strips are painted after the carcasses. Drawer faces stacked at the same span read once. */
export function cabinetFrontSymbol(u: Unit, frames: WallFrame[]): string {
  if (u.panel || u.category === 'appliance') return '';
  const id = escapeSvg(u.id);
  const wrap = (marks: string) => marks ? `<g data-kind="cabinet-fronts" data-id="${id}" stroke="#1b2430" fill="#fff4d8" stroke-linejoin="round" pointer-events="none">${marks}</g>` : '';
  if (u.shape === 'corner') {
    const f = frames[u.vertex];
    if (!f) return '';
    return wrap(cornerFronts(u).map(leaf => {
      const s = leaf.side === 'A' ? u.depthB : u.depthA;
      const end = Math.min(s + leaf.width, leaf.side === 'A' ? u.legA : u.legB);
      const v = (x: number) => leaf.side === 'A' ? frameToWorld(f, x, u.depthA - 15) : frameToWorld(f, u.depthB - 15, x);
      const a = v(s + 24), b = v(end - 16);
      return line(a, b, 'stroke-width="56" stroke-linecap="round"') +
        line(a, b, 'stroke="#fff4d8" stroke-width="34" stroke-linecap="round" data-kind="cabinet-leaf"');
    }).join(''));
  }
  const p = plane(u, frames);
  if (!p) return '';
  // The same width-derived fallbacks as the elevation: absent counts split a clear front wider than 450 mm.
  const front = frontsOf(u);
  const leaves = front.filter(f => f.kind !== 'drawer');
  const visible = leaves.length ? leaves : front.filter((f, i) => front.findIndex(o => o.x === f.x && o.width === f.width) === i);
  const sw = Math.max(12, Math.min(29, p.d * .075));
  const min = endRadiusOf(u, 'start'), max = p.w - endRadiusOf(u, 'end');
  const strip = (f: Front) => {
    const x0 = Math.max(min, f.x), x1 = Math.min(max, f.x + f.width);
    const gap = Math.min(sw * 1.15, (x1 - x0) * .14);
    if (!(x1 > x0)) return '';
    const top = Math.max(0, p.d - sw * 3.65), bottom = p.d - sw * .6;
    return `<polygon data-kind="cabinet-leaf" data-front="${f.kind}" data-width="${n(x1 - x0)}" points="${[p.at(x0 + gap, top), p.at(x1 - gap, top), p.at(x1 - gap, bottom), p.at(x0 + gap, bottom)].map(point).join(' ')}" stroke-width="${n(sw * .96)}"/>` + (f.kind === 'drawer' ?
      line(p.at(x0 + gap + Math.min(sw, (x1 - x0) / 5), (top + bottom) / 2), p.at(x1 - gap - Math.min(sw, (x1 - x0) / 5), (top + bottom) / 2), `stroke-width="${n(sw * .59)}" data-kind="drawer-plan-mark"`) : '');
  };
  return wrap(visible.map(strip).join(''));
}
