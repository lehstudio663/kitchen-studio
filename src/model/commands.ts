import { finishesOf, nextFinish, type Finishes } from '../core/finish';
import type { Vec } from '../core/geometry';
import { normalizeRoom } from '../core/room';
import type { Column, Opening, Project, ServicePoint, StraightUnit, Unit } from '../core/types';
import { checkProject, runReports } from '../core/checks';
import { normalizeFrontCounts } from '../core/fronts';
import { layerOf, unitSpans } from '../core/units';
import { takesPlinth } from '../core/baseDetails';
import { setProjectWallLength, setRoomSize } from './project';

/** Every edit is a pure command: (project) => new project. Feed them to History.apply. */

export const addUnit =
  (u: Unit) =>
  (p: Project): Project => ({ ...p, units: [...p.units, u] });

export const updateUnit =
  (id: string, patch: Partial<Unit>) =>
  (p: Project): Project => ({
    ...p,
    // A count and its list are one edit: changing the drawer count drops the old heights with it, so the
    // app can never write a file that its own validator would refuse to open.
    units: p.units.map((u) => (u.id === id ? normalizeFrontCounts({ ...u, ...patch } as Unit) : u)),
  });

/**
 * One button, one plinth: every floor-standing base cabinet in the kitchen gets the strip, and nothing else does.
 *
 * He asked for it that way - «بضغطة زرار واحدة» - because doing it unit by unit is what left a seam under every
 * joint. Appliances stand on their own feet and are left alone: a fridge, a washer, a cooker or a dishwasher with a
 * kickboard across it is a kickboard you cannot open.
 */
export const setPlinthEverywhere =
  (height: number, colour: string) =>
  (p: Project): Project => ({
    ...p,
    // The plinth is a choice and its height is his to set (80 by default; 60, 100 and 120 are the common ones). The
    // BODY moves with it: a taller plinth under the same carcass lifts the worktop, and a worktop that climbs with
    // every plinth is a kitchen that no longer matches the drawing. So the top of the body stays where it was and the
    // body loses exactly what the plinth gained.
    units: p.units.map((u) => {
      if (!takesPlinth(u)) return u;
      const h = Math.max(40, Math.min(height, 200));
      const top = u.elevation + u.height;
      return { ...u, elevation: h, height: Math.max(300, top - h), plinth: { height: h, colour } } as Unit;
    }),
  });

/**
 * Take the plinth off, and put the body back on the floor.
 *
 * A kitchen with no plinth stands its carcass on the floor: elevation 0 and the height it had above the old plinth,
 * so the worktop stays at the same level it was drawn at.
 */
export const removePlinthEverywhere = (p: Project): Project => ({
  ...p,
  units: p.units.map((u) => {
    if (!u.plinth) return u;
    const top = u.elevation + u.height;
    return { ...u, elevation: 0, height: top, plinth: undefined } as Unit;
  }),
});


export const removeUnit =
  (id: string) =>
  (p: Project): Project => ({ ...p, units: p.units.filter((u) => u.id !== id) });

/** Thickness of a separator panel between an appliance and the units beside it. */
export const SEPARATOR_MM = 20;

/**
 * Stand a separator panel beside a straight unit (an appliance), on its `before` or `after` side.
 * The panel takes the unit's depth, height and elevation, and everything further along that wall moves
 * over by the panel's thickness so the run length still adds up. If the wall has no room left the move
 * shows up as an overrun in the project checks, with the exact millimetres.
 */
export const addSeparator =
  (unitId: string, side: 'before' | 'after', panelId: string, thickness: number = SEPARATOR_MM) =>
  (p: Project): Project => {
    const u = p.units.find((x) => x.id === unitId);
    if (!u || u.shape !== 'straight' || u.panel) return p;
    const after = side === 'after';
    const at = after ? u.along + u.width : u.along - thickness;
    const panel: Unit = {
      id: panelId,
      name: 'فاصل',
      category: u.category,
      panel: true,
      height: u.height,
      elevation: u.elevation,
      shape: 'straight',
      wall: u.wall,
      along: at,
      width: thickness,
      depth: u.depth,
    };
    const shift = after ? thickness : -thickness;
    const moved = p.units.map((x) => {
      if (x.shape !== 'straight' || x.wall !== u.wall || x.panel || layerOf(x) !== layerOf(u)) return x;
      const beyond = after ? x.along >= u.along + u.width : x.along + x.width <= u.along;
      return beyond ? { ...x, along: x.along + shift } : x;
    });
    const candidate: Project = { ...p, units: [...moved, panel] };
    // Never trade one fault for another. If moving the run over by the panel's thickness pushes it off
    // the wall, take those millimetres out of the run's own filler (the narrow end piece) instead.
    // Only when there is nothing to give does the command refuse, and the caller says there is no room.
    const faults = (proj: Project): number => checkProject(proj).length;
    const budget = faults(p);
    if (faults(candidate) <= budget) return candidate;
    const fillers = (candidate.units.filter(
      (x) => x.shape === 'straight' && x.wall === u.wall && !x.panel && layerOf(x) === layerOf(u) && x.width > thickness + 100 && x.along >= at,
    ) as StraightUnit[]).sort((a, b) => a.width - b.width);
    for (const f of fillers) {
      const trimmed: Project = {
        ...candidate,
        units: candidate.units.map((x) => (x.id === f.id ? ({ ...x, width: (x as StraightUnit).width - thickness } as Unit) : x)),
      };
      if (faults(trimmed) <= budget) return trimmed;
    }
    // Fallback on the after side, when the shift and the filler both failed: take the panel's thickness out of the
    // neighbour that stands where the panel goes and leave the rest of the run where it is. This is his kitchen's washer: shifting the run
    // there moves the cooker 20 mm out from under its hood, and trimming the filler leaves a 20 mm hole behind the
    // panel - so the command used to give up and hand back the project unchanged, with the appliance still short of a
    // filler and nothing said. The 600 cabinet beside the washer becomes 580 and the run still ends on the same mm.
    {
      // `after`: the panel takes the space the neighbour starts on, so the neighbour starts 20 mm later and loses 20.
      // `before`: the panel takes the last 20 mm of the neighbour, which keeps its start and loses the same 20.
      const straight = p.units.filter((x): x is StraightUnit =>
        x.shape === 'straight' && x.wall === u.wall && !x.panel && layerOf(x) === layerOf(u) && x.width > thickness + 100);
      // The after side only: that is the side the failure was reported on (his washer, with its door and its own side
      // panel), and the before side's contract is "shift, or refuse and change nothing" - a test holds that.
      const neighbour = after ? straight.find((x) => Math.abs(x.along - at) < 1) : undefined;
      if (neighbour) {
        const shrunkNeighbour = { ...neighbour, along: after ? neighbour.along + thickness : neighbour.along, width: neighbour.width - thickness } as Unit;
        const shrunk: Project = {
          ...p,
          units: [...p.units.map((x) => (x.id === neighbour.id ? shrunkNeighbour : x)), panel],
        };
        if (checkProject(shrunk).length <= checkProject(p).length) return shrunk;
      }
    }
    return p;
  };

/**
 * «الحشوة»: the millimetres left at the end of a run become a filler panel.
 *
 * Main's rule: a filler is standard workshop practice, not a design decision, and it changes no unit's size. The
 * check says RUN_REMAINDER with the number; this command turns that number into a `panel` unit at the end of the run,
 * so the check goes green and the gap closes on screen as well as in the message.
 */
export const addRunFiller =
  (wall: number, layer: 'floor' | 'wall', id: string) =>
  (p: Project): Project => {
    const report = runReports(p).find((r) => r.wall === wall && r.layer === layer);
    if (!report || report.free <= 0) return p;
    const members = p.units.filter((u): u is StraightUnit => u.shape === 'straight' && u.wall === wall && !u.panel && layerOf(u) === layer);
    if (!members.length) return p;
    // The gap is not always at the end of the run: this wall's 20 mm sits between two units, and a filler placed at
    // the far end overlapped its neighbour by exactly the gap. Find the hole the report is talking about.
    const spans: Array<[number, number]> = [];
    for (const u of members) for (const sp of unitSpans(p.room, u)) if (sp.wall === wall) spans.push([sp.from, sp.to]);
    spans.sort((a, b) => a[0] - b[0]);
    const merged: Array<[number, number]> = [];
    for (const [from, to] of spans) {
      const last = merged[merged.length - 1];
      if (last && from <= last[1] + 0.5) last[1] = Math.max(last[1], to);
      else merged.push([from, to]);
    }
    let at = merged.length ? merged[0]![1] : 0;
    for (let i = 1; i < merged.length; i += 1) {
      const gap = merged[i]![0] - merged[i - 1]![1];
      if (gap > 0.5) { at = merged[i - 1]![1]; break; }
    }
    const near = members.reduce((a, b) => (Math.abs(b.along - at) < Math.abs(a.along - at) ? b : a));
    const panel: Unit = {
      id,
      name: 'حشوة',
      category: near.category,
      panel: true,
      height: near.height,
      elevation: near.elevation,
      shape: 'straight',
      wall,
      along: at,
      width: Math.round(report.free),
      depth: near.depth,
    };
    const next: Project = { ...p, units: [...p.units, panel] };
    // Never trade one fault for another: if the filler itself raises a new issue, leave the project alone.
    return checkProject(next).length <= checkProject(p).length ? next : p;
  };

export const setFinish =
  (layer: 'base' | 'wall', patch: Partial<{ name: string; colour: string; face: 'panel' | 'glass' }>) =>
  (p: Project): Project => {
    const cur = finishesOf(p);
    return { ...p, finishes: { ...cur, [layer]: nextFinish(cur[layer], patch) } };
  };

/**
 * One surface at a time: the marble, the floor, the splashback, the carcass, the ceiling, the aluminium, the
 * appliance family or one of the four gloss values. Every patch is merged over what the project already has, so a
 * change to the marble never drops the floor.
 */
export const setFinishes =
  (patch: Partial<Finishes>) =>
  (p: Project): Project => ({ ...p, finishes: { ...finishesOf(p), ...patch } });

export const setSettings =
  (patch: Partial<Project['settings'] & object>) =>
  (p: Project): Project => ({ ...p, settings: { ...(p.settings ?? { windowClearance: 0, minUnitWidth: 100 }), ...patch } });

/** The worktop thickness, mm. Only the thickness is editable; the overhangs keep their defaults. */
export const setWorktopThickness =
  (thickness: number) =>
  (p: Project): Project => ({
    ...p,
    worktop: {
      thickness: Math.max(0, Math.round(thickness)),
      frontOverhang: p.worktop?.frontOverhang ?? 20,
      sideOverhang: p.worktop?.sideOverhang ?? 0,
    },
  });

/* ---- water, gas and electric points ---- */

/** Add a point to a wall. Its `along` is the only editable position; the distance from the far end is derived. */
export const addPoint =
  (pt: ServicePoint) =>
  (p: Project): Project => ({ ...p, points: [...(p.points ?? []), pt] });

export const updatePoint =
  (id: string, patch: Partial<ServicePoint>) =>
  (p: Project): Project => ({
    ...p,
    points: (p.points ?? []).map((x) => (x.id === id ? { ...x, ...patch, id: x.id } : x)),
  });

export const removePoint =
  (id: string) =>
  (p: Project): Project => ({ ...p, points: (p.points ?? []).filter((x) => x.id !== id) });

export const addOpening =
  (o: Opening) =>
  (p: Project): Project => ({ ...p, openings: [...p.openings, o] });

export const addColumn =
  (c: Column) =>
  (p: Project): Project => ({ ...p, columns: [...(p.columns ?? []), c] });

export const updateColumn =
  (id: string, patch: Partial<Column>) =>
  (p: Project): Project => ({ ...p, columns: (p.columns ?? []).map((c) => (c.id === id ? { ...c, ...patch } : c)) });

export const removeColumn =
  (id: string) =>
  (p: Project): Project => ({ ...p, columns: (p.columns ?? []).filter((c) => c.id !== id) });

export const removeOpening =
  (id: string) =>
  (p: Project): Project => ({ ...p, openings: p.openings.filter((o) => o.id !== id) });

export const renameProject =
  (name: string) =>
  (p: Project): Project => ({ ...p, name });

/** The client the sheet is drawn for. Printed on the sheet, so a workshop knows which kitchen it is holding. */
export const setClient =
  (client: string) =>
  (p: Project): Project => ({ ...p, client: client.trim() });

/* --- Added in phase 2 (UI shell). Each is covered by test/commands.test.ts. --- */

/** Replace the room outline (preset or edited). Units and openings are wall-relative, so they are cleared. */
export const replaceRoom =
  (room: Vec[]) =>
  (p: Project): Project => ({ ...p, room: normalizeRoom(room), units: [], openings: [] });

/** Rectangular rooms only: width = wall 0, length = wall 1. */
export const resizeRoom =
  (width: number, length: number) =>
  (p: Project): Project =>
    setRoomSize(p, width, length);

export const resizeWall =
  (wall: number, newLength: number) =>
  (p: Project): Project =>
    setProjectWallLength(p, wall, newLength);

export const updateOpening =
  (id: string, patch: Partial<Opening>) =>
  (p: Project): Project => ({
    ...p,
    openings: p.openings.map((o) => (o.id === id ? ({ ...o, ...patch } as Opening) : o)),
  });

/** The wall's own thickness. 100 is what the trade builds; 150 and 200 are the ones that come up. */
export const setWallThickness =
  (mm: number) =>
  (p: Project): Project => ({ ...p, wallThickness: Math.max(50, Math.round(mm)) });

export const setCeilingHeight =
  (h: number) =>
  (p: Project): Project => ({ ...p, ceilingHeight: h });

/** Rotate a free unit by `deg` (clockwise on screen). No-op for wall-relative units. */
export const rotateUnit =
  (id: string, deg: number) =>
  (p: Project): Project => ({
    ...p,
    units: p.units.map((u) => (u.id === id && u.shape === 'free' ? { ...u, rot: ((u.rot + deg) % 360 + 360) % 360 } : u)),
  });
