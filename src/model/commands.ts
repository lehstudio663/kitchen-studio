import type { Vec } from '../core/geometry';
import { normalizeRoom } from '../core/room';
import type { Opening, Project, Unit } from '../core/types';
import { setProjectWallLength, setRoomSize } from './project';

/** Every edit is a pure command: (project) => new project. Feed them to History.apply. */

export const addUnit =
  (u: Unit) =>
  (p: Project): Project => ({ ...p, units: [...p.units, u] });

export const updateUnit =
  (id: string, patch: Partial<Unit>) =>
  (p: Project): Project => ({
    ...p,
    units: p.units.map((u) => (u.id === id ? ({ ...u, ...patch } as Unit) : u)),
  });

export const removeUnit =
  (id: string) =>
  (p: Project): Project => ({ ...p, units: p.units.filter((u) => u.id !== id) });

export const addOpening =
  (o: Opening) =>
  (p: Project): Project => ({ ...p, openings: [...p.openings, o] });

export const removeOpening =
  (id: string) =>
  (p: Project): Project => ({ ...p, openings: p.openings.filter((o) => o.id !== id) });

export const renameProject =
  (name: string) =>
  (p: Project): Project => ({ ...p, name });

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
