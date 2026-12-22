/**
 * The local version ring: the last few saves of a project, kept beside it in IndexedDB so a project that has been
 * damaged (a bad drag, a wrong import) can be rolled back one step without a file on the phone.
 *
 * The ring is pure data handling, kept out of the store so it can be tested without a browser.
 */
export interface VersionRow {
  key: string;
  projectId: string;
  ts: number;
  json: string;
}

/** How many versions of one project are kept. Five is a step back, not an archive. */
export const KEEP_VERSIONS = 5;

/**
 * Which rows are too old to keep. Newest `keep` stay; everything older goes, so the store cannot grow without
 * bound. Ties on `ts` fall back to the key, so the answer never depends on the order the rows arrived in.
 */
export function staleVersions(rows: VersionRow[], keep = KEEP_VERSIONS): string[] {
  const sorted = [...rows].sort((a, b) => b.ts - a.ts || a.key.localeCompare(b.key));
  return sorted.slice(Math.max(0, keep)).map((r) => r.key);
}

const pad = (n: number): string => String(n).padStart(2, '0');

/** Local date and time as `YYYY-MM-DD-HHMM`, in the phone's own clock, never UTC. */
export function backupStamp(d: Date = new Date()): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`;
}

/** The backup file name: the project, then the moment it was taken, so two backups never overwrite each other. */
export function backupFileName(name: string, d: Date = new Date()): string {
  const base = name.trim() || 'مطبخ';
  return `${base}-نسخة-${backupStamp(d)}.kcad.json`;
}
