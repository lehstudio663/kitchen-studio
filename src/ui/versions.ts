/* ---------- the version ring ----------
 * The last few saves of a project, kept beside it in IndexedDB so a project that has been damaged (a bad drag, a
 * wrong import) can be rolled back without a file on the phone. The pure part lives here so it can be tested
 * without a browser.
 *
 * The ring used to be "the last five saves". A drag is dozens of saves, so five seconds of dragging emptied it and
 * the work from an hour earlier was gone while the list still looked like protection. It is now two different
 * things: one row that always holds the state just before the current one (a real one-step-back), and five
 * snapshots spaced in time, so the ring covers a stretch of work instead of a stretch of seconds.
 */

export interface VersionRow {
  key: string;
  projectId: string;
  ts: number;
  json: string;
  /** `prev` is the one-step-back row and is not part of the five; `snap` is a spaced snapshot. */
  kind?: 'prev' | 'snap';
}

/** How many spaced snapshots are kept. Five is a step back, not an archive. */
export const KEEP_VERSIONS = 5;

/** The least time between two snapshots. The row that always holds the previous save is what covers this gap. */
export const SNAPSHOT_GAP_MS = 3 * 60 * 1000;

/** A change big enough to be worth a snapshot even inside the gap: a run of units, the room's shape, an opening. */
export const BIG_UNIT_DELTA = 3;

/** How far a wall or the ceiling has to move before the change counts as structural rather than fine-tuning, mm. */
export const BIG_ROOM_MM = 200;

export function prevKey(projectId: string): string {
  return `${projectId}:prev`;
}

export function snapKey(projectId: string, ts: number): string {
  return `${projectId}:${ts}`;
}

export function isPrev(row: VersionRow): boolean {
  return row.kind === 'prev' || row.key.endsWith(':prev');
}

/** Which snapshots are too old to keep. The one-step-back row is never counted and never dropped here. */
export function staleVersions(rows: VersionRow[], keep = KEEP_VERSIONS): string[] {
  const snaps = rows.filter((r) => !isPrev(r));
  const sorted = [...snaps].sort((a, b) => b.ts - a.ts || a.key.localeCompare(b.key));
  return sorted.slice(Math.max(0, keep)).map((r) => r.key);
}

interface Point {
  x: number;
  y: number;
}

interface Shape {
  units?: unknown[];
  room?: Point[];
  ceilingHeight?: number;
  openings?: unknown[];
}

function shape(json: string): Shape | null {
  try {
    return JSON.parse(json) as Shape;
  } catch {
    return null;
  }
}

/** The walls of the room as lengths, so two rooms can be compared by how big each wall is. */
function wallLengths(room: Point[] | undefined): number[] {
  if (!Array.isArray(room) || room.length < 2) return [];
  const out: number[] = [];
  for (let i = 0; i < room.length; i++) {
    const a = room[i];
    const b = room[(i + 1) % room.length];
    if (!a || !b) return [];
    out.push(Math.round(Math.hypot(b.x - a.x, b.y - a.y)));
  }
  return out;
}

/**
 * Did enough change to deserve a snapshot now, even if the gap has not passed? Adding a run of units, moving a wall
 * or adding a window is work the user would hate to lose, and it does not wait three minutes to happen. Nudging the
 * ceiling by ten millimetres is not that: the thresholds are what keep fine-tuning from filling the ring.
 */
export function bigChange(before: string, after: string): boolean {
  const a = shape(before);
  const b = shape(after);
  if (!a || !b) return false;
  const au = Array.isArray(a.units) ? a.units.length : 0;
  const bu = Array.isArray(b.units) ? b.units.length : 0;
  if (Math.abs(bu - au) >= BIG_UNIT_DELTA) return true;
  const ao = Array.isArray(a.openings) ? a.openings.length : 0;
  const bo = Array.isArray(b.openings) ? b.openings.length : 0;
  if (ao !== bo) return true;
  const aw = wallLengths(a.room);
  const bw = wallLengths(b.room);
  if (aw.length !== bw.length) return true;
  for (let i = 0; i < aw.length; i++) {
    if (Math.abs((aw[i] ?? 0) - (bw[i] ?? 0)) > BIG_ROOM_MM) return true;
  }
  if (Math.abs((a.ceilingHeight ?? 0) - (b.ceilingHeight ?? 0)) > BIG_ROOM_MM) return true;
  return false;
}

export interface VersionPlan {
  /** Rows to write. */
  put: VersionRow[];
  /** Keys to delete. */
  del: string[];
}

/**
 * What a save should write into the ring.
 *
 * - `prevJson` is the project as it was before this save: it becomes the one-step-back row, overwritten each time,
 *   so a burst of edits still leaves exactly one way back to the state before it started.
 * - A snapshot is written when there is none yet, when the newest one is at least `gapMs` old (the gap is measured
 *   against the newest SNAPSHOT, so continuous editing still gets one every gap), or when the change since that
 *   snapshot is big.
 */
export function versionPlan(opts: {
  projectId: string;
  rows: VersionRow[];
  prevJson: string | null;
  newJson: string;
  ts: number;
  gapMs?: number;
  keep?: number;
}): VersionPlan {
  const { projectId, rows, prevJson, newJson, ts } = opts;
  const gapMs = opts.gapMs ?? SNAPSHOT_GAP_MS;
  const keep = opts.keep ?? KEEP_VERSIONS;
  const put: VersionRow[] = [];

  if (prevJson !== null && prevJson !== newJson) {
    put.push({ key: prevKey(projectId), projectId, ts, json: prevJson, kind: 'prev' });
  }

  const snaps = rows.filter((r) => !isPrev(r)).sort((a, b) => b.ts - a.ts);
  const newest = snaps[0];
  const take = !newest || ts - newest.ts >= gapMs || bigChange(newest.json, newJson);

  if (take && (!newest || newest.json !== newJson)) {
    put.push({ key: snapKey(projectId, ts), projectId, ts, json: newJson, kind: 'snap' });
  }

  const del = staleVersions([...rows, ...put], keep);
  return { put, del };
}
