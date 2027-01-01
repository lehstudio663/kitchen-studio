import { frontsProblem, normalizeFrontCounts } from '../core/fronts';
import { reconcileFinishes, type Finishes } from '../core/finish';
import { boundingSize, normalizeRoom, rectRoom, setWallLength } from '../core/room';
import { DEFAULT_SETTINGS } from '../core/types';
import type { Project, ProjectSettings, Unit } from '../core/types';

export const SCHEMA_VERSION = 1;

export function newId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

export function createProject(opts: {
  name: string;
  width: number;
  length: number;
  ceilingHeight?: number;
  wallThickness?: number;
}): Project {
  return {
    schemaVersion: SCHEMA_VERSION,
    id: newId('prj'),
    name: opts.name,
    ceilingHeight: opts.ceilingHeight ?? 2700,
    wallThickness: opts.wallThickness ?? 100,
    room: normalizeRoom(rectRoom(opts.width, opts.length)),
    openings: [],
    columns: [],
    settings: { ...DEFAULT_SETTINGS },
    units: [],
    worktop: { thickness: 30, frontOverhang: 20, sideOverhang: 0 },
    points: [],
  };
}

/** Derived, never stored: the settings fields and the dimension labels read this. */
export function roomDimensions(p: Project): { width: number; length: number } {
  return boundingSize(p.room);
}

/** Resize a rectangular room (walls 0 and 1 define width and length). */
export function setRoomSize(p: Project, width: number, length: number): Project {
  if (p.room.length !== 4) throw new Error('تغيير مقاس الأوضة من هنا للأوضة المستطيلة بس — للأوضة اللي فيها ركنة مايلة غيّر طول كل حيطة لوحدها.');
  let room = setWallLength(p.room, 0, width);
  room = setWallLength(room, 1, length);
  return { ...p, room };
}

export function setProjectWallLength(p: Project, wall: number, newLength: number): Project {
  return { ...p, room: setWallLength(p.room, wall, newLength) };
}

/** Returns a list of human-readable problems; empty means the structure is valid. */
export function validateProject(x: unknown): string[] {
  const errs: string[] = [];
  if (typeof x !== 'object' || x === null) return ['project is not an object'];
  const p = x as Record<string, unknown>;
  const num = (k: string) => typeof p[k] === 'number' && Number.isFinite(p[k] as number);
  if (p.schemaVersion !== SCHEMA_VERSION) errs.push(`schemaVersion must be ${SCHEMA_VERSION}`);
  if (typeof p.id !== 'string') errs.push('id missing');
  if (typeof p.name !== 'string') errs.push('name missing');
  if (!num('ceilingHeight')) errs.push('ceilingHeight missing');
  if (!num('wallThickness')) errs.push('wallThickness missing');
  if (!Array.isArray(p.room) || p.room.length < 3) errs.push('room needs at least 3 corners');
  else if (!p.room.every((c) => c && Number.isFinite(c.x) && Number.isFinite(c.y))) errs.push('room has a bad corner');
  if (!Array.isArray(p.openings)) errs.push('openings missing');
  if (!Array.isArray(p.units)) errs.push('units missing');
  else {
    const ids = new Set<string>();
    for (const u of p.units as Array<Record<string, unknown>>) {
      if (typeof u.id !== 'string') errs.push('unit without id');
      else if (ids.has(u.id)) errs.push(`duplicate unit id ${u.id}`);
      else ids.add(u.id);
      if (u.shape !== 'straight' && u.shape !== 'corner' && u.shape !== 'free') errs.push(`unit ${String(u.id)}: unknown shape`);
      else {
        const bad = frontsProblem(u as unknown as import('../core/types').Unit);
        if (bad) errs.push(`unit ${String(u.id)}: ${bad}`);
      }
    }
  }
  return errs;
}

type Migration = (raw: Record<string, unknown>) => Record<string, unknown>;

/** migrations[n] upgrades schemaVersion n to n + 1. Add a function here whenever the schema changes. */
const migrations: Record<number, Migration> = {
  0: (raw) => ({ ...raw, schemaVersion: 1, openings: raw.openings ?? [], units: raw.units ?? [], points: raw.points ?? [] }),
};

/** Settings always exist after loading, whatever the file was written with. */
/**
 * Record the owner's decision to export past a blocking rule, in the project.
 *
 * The button asks; this is where the answer is kept. A rule that is overridden once stays overridden for that project
 * until he says otherwise, and the sheet says so on every page — which is only honest if the decision is in the file
 * and not in one call's arguments.
 */
export function recordOverrides(p: Project, rules: number[], at = new Date()): Project {
  const stamp = at.toISOString();
  const had = p.settings?.overrides ?? [];
  const kept = had.filter((o) => !rules.includes(o.rule));
  return {
    ...p,
    settings: { ...(p.settings ?? DEFAULT_SETTINGS), overrides: [...kept, ...rules.map((rule) => ({ rule, at: stamp }))] },
  };
}

export function settingsOf(p: Project): ProjectSettings {
  return { ...DEFAULT_SETTINGS, ...(p.settings ?? {}) };
}

/**
 * Faults the editor used to write are repaired on load instead of refusing the file: a front list that no
 * longer matches its count is dropped, and a finish named after a palette colour wears that colour. A user
 * who loses a session's work to a refusal will not draw a second kitchen.
 */
export function repairProject(raw: Record<string, unknown>): Record<string, unknown> {
  const units = Array.isArray(raw.units)
    ? (raw.units as unknown[]).map((u) => (u && typeof u === 'object' ? normalizeFrontCounts(u as Unit) : u))
    : raw.units;
  const out: Record<string, unknown> = { ...raw, units };
  // A project that carries no finishes keeps none: the defaults are read, not written into his file.
  if (raw.finishes && typeof raw.finishes === 'object') out.finishes = reconcileFinishes(raw.finishes as Partial<Finishes>);
  return out;
}

export function migrateProject(raw: unknown): Project {
  if (typeof raw !== 'object' || raw === null) throw new Error('Not a project file');
  let cur = { ...(raw as Record<string, unknown>) };
  let v = typeof cur.schemaVersion === 'number' ? cur.schemaVersion : 0;
  if (v > SCHEMA_VERSION) throw new Error(`Project was saved by a newer app version (schema ${v})`);
  while (v < SCHEMA_VERSION) {
    const step = migrations[v];
    if (!step) throw new Error(`No migration from schema ${v}`);
    cur = step(cur);
    v = cur.schemaVersion as number;
  }
  cur = repairProject(cur);
  const errs = validateProject(cur);
  if (errs.length) throw new Error(`Invalid project: ${errs.join('; ')}`);
  return cur as unknown as Project;
}

export function serializeProject(p: Project): string {
  // The two named finishes are written reconciled, and only those two. A file that stores «بنّي» with #757575 is a
  // file every other reader draws grey — the screen looks right only because the preset's name wins on the way in
  // (REQ-102) — so saving is the moment the disagreement gets fixed on disk, and the backup he takes today carries
  // the colour he sees. The other surfaces have no name to disagree with, so they are written as they stand: a save
  // must not quietly change a file nobody asked to change.
  if (!p.finishes) return JSON.stringify(p);
  const fin = reconcileFinishes(p.finishes);
  const same = (a: { colour?: string } | undefined, b: { colour: string }) =>
    (a?.colour ?? '').trim().toLowerCase() === b.colour.trim().toLowerCase();
  if (same(p.finishes.base, fin.base) && same(p.finishes.wall, fin.wall)) return JSON.stringify(p);
  return JSON.stringify({ ...p, finishes: { ...p.finishes, base: fin.base, wall: fin.wall } });
}

export function deserializeProject(text: string): Project {
  return migrateProject(JSON.parse(text));
}

/**
 * The pillars in a room. A file written before columns existed has none, and every reader goes through here, so no
 * caller has to remember which fields are optional. Kept out of deserialize on purpose: adding a field on the way in
 * changes the key order of a saved file, and a save that is not a fixed point makes a backup of a backup differ.
 */
export function columnsOf(p: Project): import('../core/types').Column[] {
  return Array.isArray(p.columns) ? p.columns : [];
}
