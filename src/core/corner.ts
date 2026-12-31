import { add, dot, insideOrOn, pointInPolygon, scale, sub, unit as unitVec, type Vec } from './geometry';
import { frameToWorld, wallFrames, type WallFrame } from './room';
import { unitFootprint } from './units';
import { plinthHeight, type BasePart } from './baseDetails';
import type { CornerMech, CornerUnit, DoorType, Layer } from './types';

/**
 * Corner units, as the trade builds them.
 *
 * A corner cabinet is not one thing: the corner is closed by a folding pair of leaves, a single diagonal door, or a
 * blind door with the mechanism behind it. Which one it is decides three things the app has to get right, and the
 * three are always answered together:
 *
 * 1. how the door opens (the motion, in plan and in 3D),
 * 2. where the handle — or, in a kitchen with no handles, the grip — sits on the leaf,
 * 3. what is inside, so the view can show it when the door is open.
 *
 * The mechanisms and their motion come from the manufacturers' own literature, not from a guess:
 *
 * - `fold`: two leaves joined by a bi-fold hinge at the corner. Blum's CLIP top 79T8500 joins the two panels at 60°
 *   and the inner panel hangs on the cabinet with a 155°/170° wide-angle hinge; the opening is two stage — the
 *   panels fold together first, then the pair swings out of the way (Blum catalogue 2024/2025, corner cabinet
 *   bi-fold hinge; Rockler's Blum pie-corner kit note on the two-stage action).
 * - `diagonal`: one leaf on the chamfer face, hinged at one end; a diagonal corner door takes its pull vertically
 *   on the opening-side stile, about 63 mm (2½") in from that edge (Knobs.co corner-hardware guide).
 * - `carousel`: two kidney trays on a central post that turn independently (Kesseböhmer Arena / Vauth-Sagel COR).
 * - `lemans`: two trays on a swivel arm; an 85° door opening lets the trays swing out one after the other
 *   (Hettich / Kesseböhmer LeMans II).
 * - `magic`: the front basket pulls out and swings aside, and the rear basket rides forward into its place
 *   (Kesseböhmer MagicCorner).
 * - `drawers`: a corner drawer bank; the fronts pull straight out of the diagonal face.
 *
 * Nothing here invents a dimension: the legs, depths and heights are the unit's own, and every part is derived
 * from them the way `fronts2` derives a straight unit's fronts.
 */

export type { CornerMech };

export interface CornerMechInfo {
  id: CornerMech;
  ar: string;
  en: string;
  /** The body the mechanism is built into. */
  body: 'lFold' | 'chamfer135';
  layers: Layer[];
  /** How many fronts the mechanism has, and on which face. */
  door: 'two' | 'face' | 'blind' | 'drawers';
  inside: 'shelves' | 'carousel' | 'trays' | 'baskets' | 'drawer-boxes';
  /** Where the knowledge comes from. Printed in the research note, never in the drawing. */
  source: string;
  howAr: string;
  howEn: string;
}

export const CORNER_MECHS: CornerMechInfo[] = [
  {
    id: 'fold',
    ar: 'ركنة بضلفتين متوصلين',
    en: 'Folding pair (bi-fold)',
    body: 'lFold',
    layers: ['floor', 'wall'],
    door: 'two',
    inside: 'shelves',
    source: 'Blum CLIP top 79T8500 60° bi-fold hinge + 155°/170° cabinet hinge (Blum catalogue 2024/25, p.116)',
    howAr: 'الضلفتين متوصلين بمفصلة في الركنة: أول حاجة بيتطووا على بعض 60°، وبعدها الضلفة المتوصلة بالجسم بتلف على مفصلة 155/170° فتفتح الركنة كلها بمقبض واحد.',
    howEn: 'The two leaves are joined at the corner: they fold together 60° first, then the carcass-hinged leaf swings on its 155°/170° hinge, so one handle opens the whole corner.',
  },
  {
    id: 'diagonal',
    ar: 'باب قطري واحد',
    en: 'Single diagonal door',
    body: 'chamfer135',
    layers: ['floor', 'wall'],
    door: 'face',
    inside: 'shelves',
    source: 'Diagonal corner cabinet, single angled door (Knobs.co corner-hardware guide; standard diagonal corner base/wall cabinet)',
    howAr: 'ضلفة واحدة على الوش القطري، مفصلة على ناحية، وبتفتح لبرّه. الجرّيب بيتحط رأسي على القائمة اللي بتفتح، على 6 سم من الحرف.',
    howEn: 'One leaf on the diagonal face, hinged on one end, opening out. The pull is vertical on the opening-side stile, about 60 mm in from the edge.',
  },
  {
    id: 'carousel',
    ar: 'كاروسيل (ليفي سوزان)',
    en: 'Carousel (lazy susan)',
    body: 'chamfer135',
    layers: ['floor', 'wall'],
    door: 'face',
    inside: 'carousel',
    source: 'Kesseböhmer Arena kidney trays / Vauth-Sagel COR: two trays on one post, turning independently (270°)',
    howAr: 'الباب القطري بيتفتح، وجوه صينيةين على عمود واحد بيلفوا مستقلين، فبتوصّل للركنة اللي ورا.',
    howEn: 'The diagonal door opens and two trays on one post turn independently, bringing the back of the corner forward.',
  },
  {
    id: 'lemans',
    ar: 'لو مانس',
    en: 'Le Mans swivel pull-out',
    body: 'lFold',
    layers: ['floor'],
    door: 'blind',
    inside: 'trays',
    source: 'Hettich / Kesseböhmer LeMans II: two trays on a swivel arm, an 85° door opening lets them swing out one after the other',
    howAr: 'باب واحد على الرجل اللي قدام، والرجل التانية مقفولة ورا الجار. الصينية الأولى بتخرج وتلف، والتانية بتاخد مكانها.',
    howEn: 'One door on the open leg, the other leg blind behind the neighbour. The first tray swings out and the second takes its place.',
  },
  {
    id: 'magic',
    ar: 'ماجيك كورنر',
    en: 'Magic Corner pull-out',
    body: 'lFold',
    layers: ['floor'],
    door: 'blind',
    inside: 'baskets',
    source: 'Kesseböhmer MagicCorner: the front basket pulls out and swings aside, the rear basket rides forward into the front',
    howAr: 'السلة اللي قدام بتتشد وتتحرك على جنب، والسلة اللي ورا بتيجي مكانها، فكل حاجة تبقى في إيدك.',
    howEn: 'The front basket pulls out and swings aside; the rear basket rides forward into the front, so everything is within reach.',
  },
  {
    id: 'drawers',
    ar: 'درج ركنة',
    en: 'Corner drawer bank',
    body: 'chamfer135',
    layers: ['floor'],
    door: 'drawers',
    inside: 'drawer-boxes',
    source: 'Corner drawer base cabinet: drawer fronts on the diagonal face pulling straight out (90° corner drawer cabinet)',
    howAr: 'أدراج على الوش القطري، كل درج بيتشد لبرّه زي أي درج، والجرّيب على حرف الدرج من فوق.',
    howEn: 'Drawers on the diagonal face, each pulling straight out like any drawer, with the grip along its top edge.',
  },
];

export const cornerMechInfo = (id: CornerMech): CornerMechInfo => CORNER_MECHS.find((m) => m.id === id)!;

/**
 * The tray diameters a carousel is actually sold in: Kesseböhmer's Arena kidney trays and Vauth-Sagel's COR are
 * 24", 28" and 32" — 610, 710 and 810 mm. A kitchen buys one of those, so the app picks one of those and not a
 * fraction of the leg: a 900 corner takes the 810 tray, an 800 corner the 710.
 */
export const CAROUSEL_TRAY_MM = [810, 710, 610] as const;
/** Clearance kept between the tray's edge and the carcass side, mm. */
const TRAY_CLEAR = 45;

/** The radius of the carousel tray this unit takes, mm. */
export function carouselRadius(u: CornerUnit): number {
  // The tray turns inside the corner square: it needs its own diameter plus a clearance on each side of the leg.
  const room = Math.min(u.legA, u.legB) - 2 * TRAY_CLEAR;
  for (const d of CAROUSEL_TRAY_MM) {
    if (d <= room) return d / 2;
  }
  // A corner too small for the smallest tray: fall back to the corner square itself rather than a tray that does
  // not fit.
  return Math.max(60, 0.39 * Math.min(u.legA, u.legB));
}

/** Millimetres of front a leaf is cut back from the unit's own edges. */
/**
 * One gap for every leaf in the kitchen: the owner's answer to «الضلفة ٨١٤ ليه؟» was «٢٫٥ بالظبط», and it was about the
 * gap itself, not about a kind of leaf. A corner leaf is a leaf. This was 3, so a 900 x 900 corner carried 297 x 894
 * where a straight unit carried 297.5 x 895, and the chamfer's diagonal leaf was cut 1 mm narrower.
 */
export const CORNER_LEAF_GAP = 2.5;
/** A front is a 20 mm plate standing proud of the carcass, exactly like the straight fronts. */
export const CORNER_PLATE = 20;
/** How many drawers a corner drawer bank gets unless the unit says otherwise. */
export const CORNER_DRAWERS = 3;

const layerOf = (u: CornerUnit): Layer => (u.elevation >= 1000 ? 'wall' : 'floor');
const bodyOf = (u: CornerUnit): 'lFold' | 'chamfer135' => (u.cornerKind === 'lFold' ? 'lFold' : 'chamfer135');

/** The mechanisms this unit's body and layer can take. */
export function cornerMechsFor(u: CornerUnit): CornerMechInfo[] {
  return CORNER_MECHS.filter((m) => m.body === bodyOf(u) && m.layers.includes(layerOf(u)));
}

/**
 * The mechanism the unit is built with. A stored `mech` wins when it fits this body and layer; otherwise the
 * default is the one the trade builds in that body: the L body is the folding pair, a 135° base corner is a
 * carousel behind its diagonal door, and a 135° wall corner is a plain diagonal door.
 */
export function cornerMechOf(u: CornerUnit): CornerMech {
  const stored = u.mech;
  if (stored && cornerMechsFor(u).some((m) => m.id === stored)) return stored;
  if (bodyOf(u) === 'lFold') return 'fold';
  return layerOf(u) === 'wall' ? 'diagonal' : 'carousel';
}

/** Why a stored mechanism cannot be built here, or null. */
export function cornerMechProblem(u: CornerUnit): string | null {
  if (!u.mech) return null;
  const info = CORNER_MECHS.find((m) => m.id === u.mech);
  if (!info) return `unknown corner mechanism "${u.mech}"`;
  if (info.body !== bodyOf(u)) {
    return info.body === 'lFold'
      ? `${info.en} needs the L body; this unit is the 135° chamfer`
      : `${info.en} needs the 135° chamfer body; this unit is the L body`;
  }
  if (!info.layers.includes(layerOf(u))) {
    return `${info.en} is a ${info.layers.join('/')} unit; this one is at ${u.elevation} mm`;
  }
  return null;
}

// ---------------------------------------------------------------------------------------------
// The corner frame
// ---------------------------------------------------------------------------------------------

export interface CornerGeom {
  /** Wall `vertex`: local x runs along it, local y along its inward normal. */
  f: WallFrame;
  /** The wall arriving at the corner. */
  prev: WallFrame;
  at: (x: number, y: number) => Vec;
  legA: number;
  legB: number;
  depthA: number;
  depthB: number;
}

/**
 * A corner needs two legs longer than the depths they meet at. `legA - depthB` is the length of the front on one
 * side: at zero there is no front to hang a door on, and the geometry that builds it has nothing to normalise.
 */
export const cornerIsValid = (u: CornerUnit): boolean => u.legA - u.depthB > 1 && u.legB - u.depthA > 1;

export const cornerSizeProblem = (u: CornerUnit): string | null =>
  cornerIsValid(u) ? null
    : `الركنة دي مقاسها غلط: الضلع ${u.legA}×${u.legB} مم والعمق ${u.depthA}×${u.depthB} مم — لازم كل ضلع يبقى أطول من العمق عشان يبقى له وش.`;

export function cornerGeom(room: Vec[], u: CornerUnit): CornerGeom {
  const frames = wallFrames(room);
  const f = frames[u.vertex];
  if (!f) throw new Error(`Unit ${u.id}: no corner ${u.vertex}`);
  const prev = frames[(u.vertex - 1 + frames.length) % frames.length];
  if (!prev) throw new Error(`Unit ${u.id}: no corner ${u.vertex}`);
  return {
    f,
    prev,
    at: (x: number, y: number) => frameToWorld(f, x, y),
    legA: u.legA,
    legB: u.legB,
    depthA: u.depthA,
    depthB: u.depthB,
  };
}

export interface Chamfer {
  /** The two ends of the diagonal in the corner frame. */
  a: Vec;
  b: Vec;
  /** The outward normal, pointing into the room. */
  n: Vec;
  length: number;
}

export function chamferLine(u: Pick<CornerUnit, 'legA' | 'legB' | 'depthA' | 'depthB'>): Chamfer {
  const a = { x: u.legA, y: u.depthA };
  const b = { x: u.depthB, y: u.legB };
  const d = unitVec(sub(b, a));
  return { a, b, n: { x: d.y, y: -d.x }, length: Math.hypot(b.x - a.x, b.y - a.y) };
}

// ---------------------------------------------------------------------------------------------
// Leaves
// ---------------------------------------------------------------------------------------------

export interface CornerLeafSpec {
  /** `face` is a leaf on the 135° chamfer. */
  side: 'A' | 'B' | 'face';
  face: DoorType;
  /** Width of the leaf, mm. */
  width: number;
  height: number;
  /** Its bottom above the unit's floor, mm. */
  y: number;
  /** Where the leaf starts along its own front line: from the corner on a leg, from the A end on the chamfer. */
  along: number;
  /** Drawer fronts only: the front is a drawer, not a leaf. */
  drawer?: boolean;
}

/**
 * The fronts of a corner unit, by mechanism.
 *
 * Leg A's front is the line y = depthA between x = depthB and x = legA; leg B's is x = depthB between y = depthA and
 * y = legB. They meet at the inner corner (depthB, depthA), and a door on either leg starts there and runs to its
 * leg's end — that is the only place a door can be, because the rest of the leg is the corner itself.
 */
export function cornerLeaves(u: CornerUnit, gap = CORNER_LEAF_GAP): CornerLeafSpec[] {
  if (u.shape !== 'corner') return [];
  const info = cornerMechInfo(cornerMechOf(u));
  // A corner's leaf fills the same opening as any other base unit: the height less the plinth it stands on, less one
  // reveal at the top and one at the bottom. This line measured `u.height - 2 * gap` with no plinth at all - the word
  // did not appear in the file - so `corner0` (900 on an 80 plinth) carried a 895 leaf beside a straight unit's 815,
  // and every corner in his kitchens was 80 mm too tall on the sheet. The upper corners were right by accident: their
  // plinth is 0.
  const plinth = plinthHeight(u);
  const h = Math.max(0, u.height - plinth - 2 * gap);
  const y = plinth + gap;
  const out: CornerLeafSpec[] = [];
  const faceA = u.leafTypes?.[0] ?? u.doorType ?? (u.glass ? 'glass' : 'panel');
  const faceB = u.leafTypes?.[1] ?? u.doorType ?? (u.glass ? 'glass' : 'panel');
  const wA = u.legA - u.depthB - gap;
  const wB = u.legB - u.depthA - gap;

  if (info.door === 'two') {
    if (wA > 0) out.push({ side: 'A', face: faceA, width: wA, height: h, y, along: u.depthB + gap });
    if (wB > 0) out.push({ side: 'B', face: faceB, width: wB, height: h, y, along: u.depthA + gap });
    return out;
  }
  if (info.door === 'face') {
    const width = chamferLine(u).length - 2 * gap;
    if (width > 0) out.push({ side: 'face', face: u.doorType ?? (u.glass ? 'glass' : 'panel'), width, height: h, y, along: gap });
    return out;
  }
  if (info.door === 'drawers') {
    const width = chamferLine(u).length - 2 * gap;
    if (width <= 0) return out;
    const count = Math.max(1, Math.min(3, Math.round(u.drawers ?? CORNER_DRAWERS)));
    const each = (h - (count - 1) * gap) / count;
    for (let i = 0; i < count; i++) {
      out.push({ side: 'face', face: u.doorType ?? 'panel', width, height: each, y: y + i * (each + gap), along: gap, drawer: true });
    }
    return out;
  }
  // A blind corner: one door on the leg that faces the room, the other leg closed by the neighbour.
  const side = u.doorSide ?? 'A';
  if (side === 'A' && wA > 0) out.push({ side: 'A', face: faceA, width: wA, height: h, y, along: u.depthB + gap });
  if (side === 'B' && wB > 0) out.push({ side: 'B', face: faceB, width: wB, height: h, y, along: u.depthA + gap });
  return out;
}

/** A leaf's own four plan points, closed, before it is opened. Its outward face is quad[1] -> quad[2]. */
export function leafQuad(g: CornerGeom, leaf: CornerLeafSpec): Vec[] {
  const t = CORNER_PLATE;
  if (leaf.side === 'A') {
    const y0 = g.depthA, x0 = leaf.along, x1 = leaf.along + leaf.width;
    return [g.at(x0, y0), g.at(x1, y0), g.at(x1, y0 + t), g.at(x0, y0 + t)];
  }
  if (leaf.side === 'B') {
    const x0 = g.depthB, y0 = leaf.along, y1 = leaf.along + leaf.width;
    return [g.at(x0, y0), g.at(x0, y1), g.at(x0 + t, y1), g.at(x0 + t, y0)];
  }
  const c = chamferLine({ legA: g.legA, legB: g.legB, depthA: g.depthA, depthB: g.depthB });
  const d = unitVec(sub(c.b, c.a));
  const p0 = add(c.a, scale(d, leaf.along));
  const p1 = add(c.a, scale(d, leaf.along + leaf.width));
  return [g.at(p0.x, p0.y), g.at(p1.x, p1.y), g.at(p1.x + c.n.x * t, p1.y + c.n.y * t), g.at(p0.x + c.n.x * t, p0.y + c.n.y * t)];
}

/** The direction a leaf's face looks in, in world plan millimetres. */
export const leafOutward = (quad: Vec[]): Vec => unitVec(sub(quad[2]!, quad[1]!));

// ---------------------------------------------------------------------------------------------
// The grip
// ---------------------------------------------------------------------------------------------

export interface CornerGrip {
  side: 'A' | 'B' | 'face';
  /** mm from the leaf's start along its own front line (the corner end, or the chamfer's A end). */
  alongMm: number;
  /** mm from the leaf's bottom to the grip bar's bottom. */
  heightMm: number;
  /** A pull stands upright on a door; a drawer's grip runs along its top edge. */
  vertical: boolean;
  bar: { w: number; h: number };
  whyAr: string;
  whyEn: string;
}

const GRIP_BAR = { w: 160, h: 18 };

/**
 * Where the handle goes.
 *
 * His kitchens have no screwed-on hardware: a front is opened by the grip cut into its own rail, which is what the
 * aluminium section already draws on a straight leaf. On a corner the same grip has one correct home per mechanism,
 * and it is the home the trade puts it in:
 *
 * - a folding pair has ONE grip, on the leaf that is not on the carcass hinge, at its free end — that is the edge
 *   you pull, and the only one that opens both leaves;
 * - a diagonal door takes its pull vertically on the opening-side stile, about 63 mm (2½") from that edge, so the
 *   door clears the neighbouring cabinet when it swings (Knobs.co corner-hardware guide);
 * - a blind corner door is pulled on the edge away from its hinge, and the pull must clear the mechanism's travel
 *   (same guide, step 4);
 * - a drawer is pulled by the grip along its top edge, centred across the front.
 *
 * Height follows the body: a base front is grabbed near its top edge, an upper near its bottom edge, which is where
 * a hand already goes (the same rule the elevations use for a straight run).
 */
export function cornerGrip(u: CornerUnit): CornerGrip | null {
  if (u.shape !== 'corner') return null;
  const mech = cornerMechOf(u);
  const leaves = cornerLeaves(u);
  if (!leaves.length) return null;
  const base = layerOf(u) === 'floor';
  const nearTop = (leafH: number, barH: number): number => Math.max(40, leafH - 60 - barH);

  if (mech === 'fold') {
    // The folding leaf is the one that is NOT on the carcass hinge.
    const carcass = u.doorSide ?? 'A';
    const folding = leaves.find((l) => l.side !== carcass) ?? leaves[leaves.length - 1]!;
    return {
      side: folding.side,
      alongMm: Math.max(30, folding.width - 70),
      // A vertical grip runs bar.w UP the leaf, so that is the height it needs above its bottom, not bar.h (its
      // thickness). Measured with the thickness, a base corner's grip ended 82 mm ABOVE the top edge of its own door.
      heightMm: base ? nearTop(folding.height, GRIP_BAR.w) : 60,
      vertical: true,
      bar: GRIP_BAR,
      whyAr: 'مقبض واحد على الضلفة اللي مش متوصلة بالجسم، عند طرفها الحر — هو الحرف اللي بيتشد فيفتح الضلفتين مع بعض.',
      whyEn: 'One grip on the leaf that is not on the carcass hinge, at its free end: the edge you pull to open both leaves.',
    };
  }
  if (mech === 'diagonal' || mech === 'carousel') {
    const leaf = leaves[0]!;
    const hingeAtCorner = (u.hinge ?? 'corner') === 'corner';
    return {
      side: leaf.side,
      alongMm: hingeAtCorner ? Math.max(30, leaf.width - 63) : 63,
      heightMm: Math.max(20, (leaf.height - GRIP_BAR.w) / 2),
      vertical: true,
      bar: GRIP_BAR,
      whyAr: 'جرّيب رأسي على القائمة اللي بتفتح، على 6 سم من الحرف، ومتوسّط بالطول — عشان الباب يعدّي من الجار وهو مفتوح.',
      whyEn: 'Vertical pull on the opening-side stile, 63 mm in from the edge and centred in height, so the door clears the neighbour when it swings.',
    };
  }
  if (mech === 'lemans' || mech === 'magic') {
    const leaf = leaves[0]!;
    const hingeAtCorner = (u.hinge ?? 'corner') === 'corner';
    return {
      side: leaf.side,
      alongMm: hingeAtCorner ? Math.max(30, leaf.width - 63) : 63,
      heightMm: base ? nearTop(leaf.height, GRIP_BAR.h) : 60,
      vertical: true,
      bar: GRIP_BAR,
      whyAr: 'المقبض على الحرف البعيد عن المفصلة، وبره مسار الصواني اللي بتخرج، عشان ما يحكش فيها.',
      whyEn: 'Grip on the edge away from the hinge, clear of the trays that swing out, so it never scrapes the mechanism.',
    };
  }
  // Corner drawers: one grip along the top edge of the top drawer, centred.
  const top = leaves[leaves.length - 1]!;
  return {
    side: top.side,
    alongMm: 0,
    heightMm: top.height - 30,
    vertical: false,
    bar: { w: Math.max(80, top.width - 120), h: 12 },
    whyAr: 'الدرج بيتشد من الجرّيب المقطع في حرفه العلوي، في النص.',
    whyEn: 'A drawer is pulled by the grip cut into its top edge, centred.',
  };
}

// ---------------------------------------------------------------------------------------------
// Opening
// ---------------------------------------------------------------------------------------------

/** How far a folding pair folds on its own hinge: Blum's bi-fold hinge is a 60° hinge. */
export const FOLD_DEG = 60;
/** The angles a swung leaf is tried at, widest first. A leaf that would hit something falls back down the list. */
export const SWING_TRIES = [110, 95, 75, 45, 25];

const rot = (p: Vec, c: Vec, deg: number): Vec => {
  const a = (deg * Math.PI) / 180;
  const dx = p.x - c.x, dy = p.y - c.y;
  return { x: c.x + dx * Math.cos(a) - dy * Math.sin(a), y: c.y + dx * Math.sin(a) + dy * Math.cos(a) };
};

export interface CornerOpenLeaf {
  id: string;
  side: 'A' | 'B' | 'face';
  face: DoorType;
  /** The leaf as it stands: closed, or turned out on its hinge. */
  points: Vec[];
  z0: number;
  z1: number;
  open: boolean;
  /** Degrees the leaf (or the pair it belongs to) turned. */
  turned: number;
  drawer?: boolean;
}

export interface CornerOpenResult {
  leaves: CornerOpenLeaf[];
  /** Degrees the pair folded on its own hinge, for the folding pair. */
  folded: number;
  /** True when the leaves could not be opened without hitting something and stand closed. */
  blocked: boolean;
}

/**
 * The corner with its door open, as plan polygons.
 *
 * `blocks` is the caller's collision test: the view passes the other units' footprints, so a leaf that would swing
 * through a cabinet stays shut at a smaller angle instead of being drawn through it. Nothing is opened wider than
 * the geometry allows — an open door drawn through a unit is a drawing that lies about the kitchen.
 */
export function cornerOpen(room: Vec[], u: CornerUnit, opt: { blocks?: (poly: Vec[]) => boolean } = {}): CornerOpenResult {
  const g = cornerGeom(room, u);
  const mech = cornerMechOf(u);
  const leaves = cornerLeaves(u);
  const zOf = (leaf: CornerLeafSpec): [number, number] => [u.elevation + leaf.y, u.elevation + leaf.y + leaf.height];
  const fits = (poly: Vec[]): boolean => (opt.blocks ? !opt.blocks(poly) : true);

  const body = unitFootprint(room, u);
  /** How much a turned leaf looks like an opened door: in the room, out of the carcass, and moving the way it faces. */
  const turnScore = (quad: Vec[], turned: Vec[], hingeIndex: 0 | 1): number => {
    const outward = leafOutward(quad);
    const farIndex = hingeIndex === 0 ? 1 : 0;
    const far = quad[farIndex]!;
    const moved = sub(turned[farIndex]!, far);
    let s = 0;
    if (turned.every((p) => insideOrOn(p, room))) s += 4;
    if (!pointInPolygon(turned[farIndex]!, body)) s += 2;
    if (dot(moved, outward) > 0) s += 1;
    return s;
  };
  const bestTurn = (quad: Vec[], hinge: Vec, hingeIndex: 0 | 1, tries: number[]): { pts: Vec[]; deg: number } | null => {
    const cands: Array<{ pts: Vec[]; deg: number; score: number }> = [];
    for (const t of tries) {
      for (const sign of [1, -1]) {
        const pts = quad.map((p) => rot(p, hinge, sign * t));
        cands.push({ pts, deg: sign * t, score: turnScore(quad, pts, hingeIndex) });
      }
    }
    // Widest first: the first candidate at the best score wins, so a door opens as far as it can.
    const top = Math.max(...cands.map((c) => c.score));
    if (top < 6) return null;
    return cands.find((c) => c.score === top) ?? null;
  };

  if (mech === 'fold') {
    const a = leaves.find((l) => l.side === 'A');
    const b = leaves.find((l) => l.side === 'B');
    const quadA = a ? leafQuad(g, a) : null;
    const quadB = b ? leafQuad(g, b) : null;
    const carcass = u.doorSide ?? 'A';
    const corner = g.at(g.depthB, g.depthA);
    const carcassLeaf = carcass === 'A' ? a : b;
    const hinge = carcass === 'A'
      ? g.at(g.depthB + (carcassLeaf?.width ?? 0), g.depthA)
      : g.at(g.depthB, g.depthA + (carcassLeaf?.width ?? 0));
    const folding = carcass === 'A' ? quadB : quadA;
    const fixed = carcass === 'A' ? quadA : quadB;
    // The fold turns the folding leaf 60° about the corner (Blum's bi-fold hinge). Of the two possible turns the
    // one that leaves the leaf in the room and out of the carcass is the fold; the other folds it through the wall.
    // A leaf's own quad starts at the corner (index 0) and ends at the leg's far end (index 1); the carcass hinge
    // is at that far end, and the fold turns the other leaf about the corner.
    const foldTurn = folding ? bestTurn(folding, corner, 0, [FOLD_DEG]) : null;
    for (const swing of SWING_TRIES) {
      // The pair turns about the carcass hinge as ONE piece, at one angle: the fold is already in the folded leaf.
      const turnedFixed = fixed ? bestTurn(fixed, hinge, 1, [swing]) : null;
      if (fixed && !turnedFixed) continue;
      // The fixed leaf's turn was never put to the room: `bestTurn` picks the turn that LOOKS most like an open door,
      // and only the folding leaf was ever checked against what stands in the way. A corner leaf drawn across the door
      // beside it came from exactly here (his kitchen, 31 Dec).
      if (turnedFixed && !fits(turnedFixed.pts)) continue;
      const deg = turnedFixed?.deg ?? -swing;
      const turnedFolded = foldTurn ? { pts: foldTurn.pts.map((p) => rot(p, hinge, deg)), deg } : null;
      if (turnedFolded && (!turnedFolded.pts.every((p) => insideOrOn(p, room)) || !fits(turnedFolded.pts))) continue;
      const out: CornerOpenLeaf[] = [];
      const add1 = (leaf: CornerLeafSpec, quad: Vec[] | null, turned: number): void => {
        if (!quad) return;
        const [z0, z1] = zOf(leaf);
        out.push({ id: `${u.id}-front${leaf.side}`, side: leaf.side, face: leaf.face, points: quad, z0, z1, open: true, turned });
      };
      if (carcass === 'A') {
        if (a && turnedFixed) add1(a, turnedFixed.pts, swing);
        if (b && turnedFolded) add1(b, turnedFolded.pts, swing + FOLD_DEG);
      } else {
        if (b && turnedFixed) add1(b, turnedFixed.pts, swing);
        if (a && turnedFolded) add1(a, turnedFolded.pts, swing + FOLD_DEG);
      }
      return { leaves: out, folded: FOLD_DEG, blocked: false };
    }
    return {
      leaves: leaves.map((l) => {
        const [z0, z1] = zOf(l);
        return { id: `${u.id}-front${l.side}`, side: l.side, face: l.face, points: leafQuad(g, l), z0, z1, open: false, turned: 0 };
      }),
      folded: 0,
      blocked: true,
    };
  }

  if (mech === 'drawers') {
    const c = chamferLine(u);
    const nOut = { x: c.n.x, y: c.n.y };
    return {
      leaves: leaves.map((leaf, i) => {
        const [z0, z1] = zOf(leaf);
        const pull = 420 * (1 - 0.12 * i);
        return {
          id: `${u.id}-front${i}`,
          side: leaf.side,
          face: leaf.face,
          points: leafQuad(g, leaf).map((p) => ({ x: p.x + nOut.x * pull, y: p.y + nOut.y * pull })),
          z0,
          z1,
          open: true,
          turned: 0,
          drawer: true,
        };
      }),
      folded: 0,
      blocked: false,
    };
  }

  const leaf = leaves[0];
  if (!leaf) return { leaves: [], folded: 0, blocked: false };
  const quad = leafQuad(g, leaf);
  const hingeAtCorner = (u.hinge ?? 'corner') === 'corner';
  const hinge = hingeAtCorner ? quad[0]! : quad[1]!;
  for (const swing of SWING_TRIES) {
    const pick = bestTurn(quad, hinge, hingeAtCorner ? 0 : 1, [swing]);
    if (!pick) continue;
    const [z0, z1] = zOf(leaf);
    return {
      leaves: [{ id: `${u.id}-front${leaf.side}`, side: leaf.side, face: leaf.face, points: pick.pts, z0, z1, open: true, turned: Math.abs(pick.deg) }],
      folded: 0,
      blocked: false,
    };
  }
  const [z0, z1] = zOf(leaf);
  return { leaves: [{ id: `${u.id}-front${leaf.side}`, side: leaf.side, face: leaf.face, points: quad, z0, z1, open: false, turned: 0 }], folded: 0, blocked: true };
}

// ---------------------------------------------------------------------------------------------
// Inside
// ---------------------------------------------------------------------------------------------

const DISC = 28;

/**
 * What the corner holds, as prisms the viewport and the export can both draw.
 *
 * Every part sits inside the unit's own footprint and is derived from its legs and depths: a tray is a fraction of
 * the corner square, never a fixed millimetre size from a catalogue, because the catalogue's tray belongs to a
 * 900 mm cabinet and his unit may be 800 or 1000.
 */
export function cornerInterior(room: Vec[], u: CornerUnit, opt: { open?: boolean } = {}): BasePart[] {
  if (u.shape !== 'corner' || u.panel) return [];
  const mech = cornerMechOf(u);
  const g = cornerGeom(room, u);
  const out: BasePart[] = [];
  const floorZ = u.elevation + 40;
  const topZ = u.elevation + u.height - 60;
  const levels = [floorZ + (topZ - floorZ) * 0.34, floorZ + (topZ - floorZ) * 0.68];
  const push = (id: string, points: Vec[], z0: number, z1: number, colour: string, metal: number, cue: string): void => {
    if (z1 > z0 && points.length >= 3) out.push({ id: `${u.id}-${id}`, unitId: u.id, points, z0, z1, colour, metal, cue });
  };
  const board = '#E7E3D8';
  const wire = '#9AA3A9';

  if (mech === 'carousel') {
    const r = carouselRadius(u);
    const c = { x: r, y: r };
    const disc = (cx: number, cy: number, rr: number, a0: number, a1: number): Vec[] => {
      const pts: Vec[] = [];
      for (let i = 0; i <= DISC; i++) {
        const a = a0 + ((a1 - a0) * i) / DISC;
        pts.push(g.at(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr));
      }
      return pts;
    };
    // The post, and two 270° trays: the missing quarter faces the diagonal door, which is where a carousel tray is
    // cut away so it can turn past the door's own edge.
    push('carousel-post', disc(c.x, c.y, Math.min(60, r * 0.2), 0, Math.PI * 2), u.elevation + 40, u.elevation + u.height - 40, wire, 0.6, 'corner-post');
    const start = Math.PI * 0.5;
    levels.forEach((z, i) => {
      const turn = opt.open ? (i === 0 ? Math.PI * 0.42 : Math.PI * 0.18) : 0;
      push(`carousel-tray-${i}`, disc(c.x, c.y, r * (i === 0 ? 1 : 0.94), start + turn, start + turn + Math.PI * 1.5), z, z + 22, board, 0.12, 'corner-tray');
    });
    return out;
  }

  if (mech === 'lemans' || mech === 'magic') {
    const side = u.doorSide ?? 'A';
    const wide = side === 'A' ? Math.min(g.legA - g.depthB, g.depthB) : Math.min(g.legB - g.depthA, g.depthA);
    const deep = Math.min(g.depthA, g.depthB);
    const w = Math.max(120, wide - 60);
    const d = Math.max(120, deep - 80);
    const baseX = side === 'A' ? g.depthB + 30 : 30;
    const baseY = side === 'A' ? 30 : g.depthA + 30;
    const rect = (x0: number, y0: number, x1: number, y1: number): Vec[] => [g.at(x0, y0), g.at(x1, y0), g.at(x1, y1), g.at(x0, y1)];
    const outward = side === 'A' ? { x: 0, y: 1 } : { x: 1, y: 0 };
    levels.forEach((z, i) => {
      const shift = opt.open ? (mech === 'lemans' ? (i === 0 ? 0.55 : 0.2) : i === 0 ? 0.5 : 0) : 0;
      const dx = outward.x * d * shift;
      const dy = outward.y * d * shift;
      push(
        `corner-${mech}-tray-${i}`,
        rect(baseX + dx, baseY + dy, baseX + dx + w, baseY + dy + d),
        z,
        z + (mech === 'lemans' ? 20 : 12),
        mech === 'lemans' ? board : wire,
        mech === 'lemans' ? 0.12 : 0.5,
        mech === 'lemans' ? 'corner-tray' : 'corner-basket',
      );
    });
    return out;
  }

  if (mech === 'drawers') {
    const c = chamferLine(u);
    const dir = unitVec(sub(c.b, c.a));
    const nOut = { x: c.n.x, y: c.n.y };
    leavesOf(u).forEach((leaf, i) => {
      // The box body sits INSIDE the cabinet behind the front; open, the whole box travels out by the pull.
      const pull = opt.open ? 380 * (1 - 0.12 * i) : 0;
      const along0 = CORNER_LEAF_GAP + 30;
      const along1 = c.length - CORNER_LEAF_GAP - 30;
      const p = (t: number, o: number): Vec => {
        const q = add(c.a, scale(dir, t));
        return g.at(q.x + nOut.x * o, q.y + nOut.y * o);
      };
      const boxDepth = Math.min(g.depthA, g.depthB) * 0.7;
      const o0 = -boxDepth + pull, o1 = pull;
      const yb = u.elevation + leaf.y;
      push(`corner-drawer-${i}-bottom`, [p(along0, o0), p(along1, o0), p(along1, o1), p(along0, o1)], yb + 14, yb + 30, board, 0.08, 'drawer-box');
      push(`corner-drawer-${i}-sideA`, [p(along0, o0), p(along0 + 16, o0), p(along0 + 16, o1), p(along0, o1)], yb + 14, yb + leaf.height - 14, board, 0.08, 'drawer-box');
      push(`corner-drawer-${i}-sideB`, [p(along1 - 16, o0), p(along1, o0), p(along1, o1), p(along1 - 16, o1)], yb + 14, yb + leaf.height - 14, board, 0.08, 'drawer-box');
    });
    return out;
  }

  // The folding pair and the single diagonal door are plain cabinets: a shelf in each leg.
  const shelf = (x0: number, y0: number, x1: number, y1: number): Vec[] => [g.at(x0, y0), g.at(x1, y0), g.at(x1, y1), g.at(x0, y1)];
  for (let z = u.elevation + 400; z < u.elevation + u.height - 120; z += 400) {
    push(`shelfA-${Math.round(z)}`, shelf(20, 20, g.legA - 20, g.depthA - 60), z, z + 20, board, 0.1, 'shelf');
    push(`shelfB-${Math.round(z)}`, shelf(20, g.depthA + 20, g.depthB - 60, g.legB - 20), z, z + 20, board, 0.1, 'shelf');
  }
  return out;
}

const leavesOf = (u: CornerUnit): CornerLeafSpec[] => cornerLeaves(u);

/**
 * The corner carcass as a shell: bottom, top, the two walls it stands against and the two leg ends, with the front
 * left open. A solid prism behind an open door is a block of wood where the cabinet should be: the trays, the
 * baskets and the shelves are drawn inside it and never seen. The straight units are drawn the same way when they
 * are glazed, so an opened corner reads as a cabinet for the same reason a glazed bay does.
 */
export function cornerCarcassParts(room: Vec[], u: CornerUnit): BasePart[] {
  if (u.shape !== 'corner' || u.panel) return [];
  const g = cornerGeom(room, u);
  const t = 18;
  const z0 = u.elevation + 40;
  const z1 = u.elevation + u.height - 18;
  const out: BasePart[] = [];
  const rect = (x0: number, y0: number, x1: number, y1: number): Vec[] => [g.at(x0, y0), g.at(x1, y0), g.at(x1, y1), g.at(x0, y1)];
  const push = (id: string, points: Vec[], a: number, b: number, cue: string): void => {
    if (b > a) out.push({ id: `${u.id}-${id}`, unitId: u.id, points, z0: a, z1: b, colour: '#F4F1E8', metal: 0.05, cue });
  };
  // bottom and top, one slab across each leg
  push('shell-bottom-A', rect(0, 0, g.legA, g.depthA), z0, z0 + t, 'carcass');
  push('shell-bottom-B', rect(0, g.depthA, g.depthB, g.legB), z0, z0 + t, 'carcass');
  push('shell-top-A', rect(0, 0, g.legA, g.depthA), z1 - t, z1, 'carcass');
  push('shell-top-B', rect(0, g.depthA, g.depthB, g.legB), z1 - t, z1, 'carcass');
  // the two walls it stands against
  push('shell-back-A', rect(0, 0, g.legA, t), z0, z1, 'carcass');
  push('shell-back-B', rect(0, g.depthA, t, g.legB), z0, z1, 'carcass');
  // the ends of the two legs
  push('shell-end-A', rect(g.legA - t, 0, g.legA, g.depthA), z0, z1, 'carcass');
  push('shell-end-B', rect(0, g.legB - t, g.depthB, g.legB), z0, z1, 'carcass');
  /**
   * The corner post: the stile a joiner puts where the two doors meet. Without it the 3 mm reveal between the two
   * leaves opened straight into the dark inside of the carcass and the corner read as a black V cut down the front.
   * It stands behind the leaves, inside the carcass, so it closes the reveal and nothing more.
   */
  push('corner-post', rect(g.depthB - 45, g.depthA - 45, g.depthB - 3, g.depthA - 3), z0, z1, 'corner-post');
  return out;
}

// ---------------------------------------------------------------------------------------------
// Plan marks
// ---------------------------------------------------------------------------------------------

export interface CornerPlanMark {
  kind: 'tray' | 'basket' | 'post' | 'grip';
  points: Vec[];
}

/**
 * What the plan has to show inside a corner unit: the trays, the baskets, and where the grip is.
 * A corner drawn as an empty pentagon says nothing about the cabinet that is going in there, which is the one thing
 * a fitter looks at the plan to find out.
 */
export function cornerPlanMarks(room: Vec[], u: CornerUnit): CornerPlanMark[] {
  if (u.shape !== 'corner') return [];
  const marks: CornerPlanMark[] = cornerInterior(room, u, { open: false })
    .filter((p) => p.cue === 'corner-tray' || p.cue === 'corner-basket' || p.cue === 'corner-post')
    .map((p) => ({ kind: p.cue === 'corner-post' ? 'post' : p.cue === 'corner-basket' ? 'basket' : 'tray', points: p.points }));

  // The grip, in plan: a short bar on the leaf, at the spot the trade puts it.
  const grip = cornerGrip(u);
  const leaf = cornerLeaves(u).find((l) => l.side === grip?.side);
  if (grip && leaf) {
    const quad = leafQuad(cornerGeom(room, u), leaf);
    const dir = unitVec(sub(quad[1]!, quad[0]!));
    const at = add(quad[0]!, scale(dir, grip.alongMm));
    const half = Math.min(90, grip.bar.w / 2);
    marks.push({ kind: 'grip', points: [add(at, scale(dir, -half)), add(at, scale(dir, half))] });
  }
  return marks;
}
