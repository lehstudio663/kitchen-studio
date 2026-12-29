import { deserializeProject } from '../model/project';
import type { Project } from '../core/types';

/** One row as IndexedDB holds it. */
export interface StoredProject {
  id: string;
  json: string;
  updated: number;
}

export interface BootChoice {
  /** The project the app opens, or null when nothing on the device opens. */
  project: Project | null;
  /** The row it came from. */
  row: StoredProject | null;
  /** The row that was marked «current» and would not open: the app must not boot into it again. */
  broken: StoredProject | null;
}

/**
 * Which project the app opens on start.
 *
 * This is the rule that a crash taught us, pulled out where it can be tested without a browser: open the project
 * marked current; if it will not open, open the newest one that does, and report the broken one so the caller can drop
 * the «current» pointer. A project that will not open must never stay the one the app boots into — every reload would
 * hit the same error and the only way back would be clearing site data, which takes every other project with it.
 */
export function pickBootProject(rows: StoredProject[], currentId: string | undefined): BootChoice {
  const byNewest = [...rows].sort((a, b) => b.updated - a.updated);
  const current = currentId ? byNewest.find((r) => r.id === currentId) : undefined;
  const order = current ? [current, ...byNewest.filter((r) => r.id !== current.id)] : byNewest;
  let broken: StoredProject | null = null;
  for (const row of order) {
    try {
      return { project: deserializeProject(row.json), row, broken };
    } catch {
      if (row === current) broken = row;
    }
  }
  return { project: null, row: null, broken };
}
