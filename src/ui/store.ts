import { openDB, type IDBPDatabase } from 'idb';
import type { Vec } from '../core/geometry';
import type { LengthUnit } from '../core/wallEntry';
import type { Project } from '../core/types';
import { History } from '../model/history';
import { createProject, deserializeProject, newId, serializeProject } from '../model/project';
import { cornerProblem } from '../core/units';
import type { Lang } from '../i18n/messages';
import { isPrev, versionPlan, type VersionRow } from './versions';
import { pickBootProject } from './boot';


/* ---------- the version ring ----------
 * The pure part of the ring lives in `versions.ts` so it can be tested without a browser; this file only applies
 * its plan to IndexedDB. Re-exported here because the store is where the rest of the app looks for it.
 */
export { KEEP_VERSIONS, SNAPSHOT_GAP_MS, bigChange, isPrev, prevKey, snapKey, staleVersions, versionPlan } from './versions';
export type { VersionRow } from './versions';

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

export type Tab = 'room' | 'units' | 'elev' | 'materials' | '3d' | 'export';

export interface UiState {
  tab: Tab;
  /** Wall the unit catalogue adds to. Kept here so the heading, the highlight and the next unit cannot drift apart. */
  wall: number;
  lang: Lang;
  selUnit: string | null;
  /** The control a «إصلاح» button sent him to: scrolled to and ringed, so he lands on the field and not the tab. */
  focusField: string | null;
  selOpening: string | null;
  /** The wall the user picked on the plan: the drawing names it and lights it. */
  selWall: number | null;
  message: string;
  sheet: null | 'projects' | 'issues';
  /** The tape: on/off, and the two points it has taken so far (view state, never part of the document). */
  measure: { on: boolean; a: Vec | null; b: Vec | null };
  /**
   * The room being drawn by hand: the corners taken so far, or null when he is not drawing.
   *
   * It is view state, not the document, until the outline closes: a half-drawn room that was already the project would
   * put every unit on a wall that does not exist yet, and the undo stack would carry each tap.
   */
  drawRoom: Vec[] | null;
  /**
   * The wall he is entering right now: which way it goes, and what he has typed on the keypad.
   *
   * The wall is committed from here, not from a finger: the direction is an exact axis and the length is a typed
   * number of millimetres, so a wall is never a millimetre off and a corner is never 89.4°.
   */
  drawWall: DrawWall | null;
}

/** The keypad's own state: the direction, the digits, and the unit they are in. */
export interface DrawWall {
  dirDeg: number;
  text: string;
  unit: LengthUnit;
}

export interface ProjectMeta { id: string; name: string; updated: number }

type Cmd = (p: Project) => Project;

/** One store: History<Project> is the document; everything else here is view state that never enters it. */
export class Store {
  history: History<Project>;
  draft: Project | null = null;
  ui: UiState = { tab: 'room', wall: 0, lang: 'ar', selUnit: null, focusField: null, selOpening: null, selWall: null, message: '', sheet: null, measure: { on: false, a: null, b: null }, drawRoom: null, drawWall: null };
  projects: ProjectMeta[] = [];
  saveState: 'idle' | 'saving' | 'saved' | 'error' = 'idle';
  version = 0;
  private listeners = new Set<() => void>();
  private db: IDBPDatabase | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(initial: Project) {
    this.history = new History(initial);
  }

  get project(): Project {
    return this.draft ?? this.history.present;
  }

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  getVersion = (): number => this.version;
  private emit(): void {
    this.version++;
    this.listeners.forEach((l) => l());
  }

  /**
   * Every corner unit whose size cannot hold a front, with the Arabic reason, keyed by unit id.
   *
   * A 135 corner whose leg is not longer than the depth it meets has no chamfer to hang a door on: the two far
   * points of its plan fall on each other and the geometry that builds it has a zero-length edge. 600/600/600/600 is
   * exactly that case, and it is the size he builds, so the app has to say so in words instead of drawing nothing.
   */
  badCorners(p: Project): Map<string, string> {
    const out = new Map<string, string>();
    for (const u of p.units) {
      const why = cornerProblem(p.room, u);
      if (why) out.set(u.id, `${u.name}: ${why}`);
    }
    return out;
  }

  /** Every document edit goes through here as a pure command. */
  apply(cmd: Cmd): boolean {
    try {
      // The check runs on the RESULT, not on the field he typed in: a corner goes wrong from either side (the leg
      // gets shorter or the depth gets deeper), and a drag can make it wrong without a field at all. An edit that
      // would take a corner from sound to unsound is refused with the numbers, and the model keeps the old size.
      // A corner that was already unsound when the file came in stays editable, so he can type his way out of it.
      const next = cmd(this.history.present);
      const was = this.badCorners(this.history.present);
      for (const [id, why] of this.badCorners(next)) {
        if (was.has(id)) continue;
        this.ui.message = `${why} — التعديل اترفض، المقاس القديم زي ما هو.`;
        this.emit();
        return false;
      }
      this.history.apply(cmd);
      this.draft = null;
      this.ui.message = '';
      this.scheduleSave();
      this.emit();
      return true;
    } catch (e) {
      this.ui.message = e instanceof Error ? e.message : String(e);
      this.emit();
      return false;
    }
  }
  /**
   * Say something in the app's own line without touching the project. A command that refuses hands back the project
   * unchanged - the separator command does that when there is no room - and silence reads as a dead button.
   */
  note(text: string): void {
    this.ui.message = text;
    this.emit();
  }
  /** Live preview while dragging; nothing is recorded until apply(). */
  setDraft(cmd: Cmd | null): void {
    try {
      this.draft = cmd ? cmd(this.history.present) : null;
    } catch {
      this.draft = null;
    }
    this.emit();
  }
  undo(): void { this.history.undo(); this.draft = null; this.scheduleSave(); this.emit(); }
  redo(): void { this.history.redo(); this.draft = null; this.scheduleSave(); this.emit(); }

  setUi(patch: Partial<UiState>): void {
    this.ui = { ...this.ui, ...patch };
    this.emit();
  }

  /* ---------- storage (IndexedDB) ---------- */
  async init(): Promise<void> {
    try {
      this.db = await openDB('kcad', 2, {
        upgrade(db) {
          if (!db.objectStoreNames.contains('projects')) db.createObjectStore('projects', { keyPath: 'id' });
          if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta');
          // The local version ring. A project that has been damaged can be rolled back one step without a file.
          if (!db.objectStoreNames.contains('versions')) db.createObjectStore('versions', { keyPath: 'key' });
        },
      });
      try { await navigator.storage?.persist?.(); } catch { /* not supported */ }
      const all = (await this.db.getAll('projects')) as Array<{ id: string; json: string; updated: number }>;
      const cur = (await this.db.get('meta', 'current')) as string | undefined;
      this.projects = all.map((r) => ({ id: r.id, name: this.nameOf(r.json), updated: r.updated }));
      // Every saved project is repaired on the way in, and written back if the repair changed it. Reconciling on
      // read alone fixes the screen and leaves the file wrong: a backup taken from it carried the old colours, and
      // anything reading it from outside the app drew them. The owner's ruling, 25 Dec: repair the saved files, not
      // only the next save.
      let repaired = 0;
      for (const row of all) {
        try {
          const fixed = serializeProject(deserializeProject(row.json));
          if (fixed !== row.json) { await this.db.put('projects', { ...row, json: fixed }); repaired += 1; }
        } catch { /* a row that will not parse is left exactly as it is */ }
      }
      if (repaired) console.info(`repaired ${repaired} saved project(s)`);
      // Which project the app boots into is a rule, and it lives in `boot.ts` where it can be tested without a browser.
      const boot = pickBootProject(all, cur);
      if (boot.project) this.history = new History(boot.project);
      if (boot.broken) {
        await this.db.delete('meta', 'current');
        this.ui.message = `المشروع «${this.nameOf(boot.broken.json)}» مش بيفتح. `
          + (boot.row ? `فتحت اللي بعده: «${this.nameOf(boot.row.json)}».` : 'ومفيش مشروع تاني بيفتح — هتفتح مشروع جديد.');
      }
      const lang = (await this.db.get('meta', 'lang')) as Lang | undefined;
      if (lang) this.ui.lang = lang;
      // A file that came in with a corner the app cannot build opens and says which corner it is, instead of
      // drawing nothing and leaving him to guess.
      const bad = this.badCorners(this.history.present);
      if (bad.size) this.ui.message = [...bad.values()].join(' · ');
      await this.saveNow();
    } catch (e) {
      this.saveState = 'error';
      this.ui.message = 'IndexedDB: ' + (e instanceof Error ? e.message : String(e));
    }
    this.emit();
  }
  private nameOf(json: string): string {
    try { return (JSON.parse(json) as { name?: string }).name ?? ''; } catch { return ''; }
  }
  private scheduleSave(): void {
    this.saveState = 'saving';
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.saveNow(), 400);
  }
  /**
   * Write the pending edit now, for the moment the page is hidden or closed.
   *
   * Every edit is saved through a 400 ms debounce, so the last drag before he switches app or closes the tab sat in a
   * timer that never fired. Android kills a backgrounded page without a word, and that edit went with it.
   */
  flush(): void {
    if (this.timer) { clearTimeout(this.timer); this.timer = null; }
    if (!this.db) return;
    void this.saveNow();
  }
  /**
   * The way back when the screen falls over anyway.
   *
   * Drops the project the app boots into, opens the newest one that still opens, and keeps every other project
   * where it is. Nothing is deleted: the file that will not open stays in the list to be exported or repaired.
   */
  async recover(): Promise<boolean> {
    if (!this.db) return false;
    try {
      const all = (await this.db.getAll('projects')) as Array<{ id: string; json: string; updated: number }>;
      await this.db.delete('meta', 'current');
      const good = all.sort((a, b) => b.updated - a.updated).filter((r) => {
        try { deserializeProject(r.json); return true; } catch { return false; }
      })[0];
      this.history = new History(good ? deserializeProject(good.json) : createProject({ name: 'مطبخ جديد', width: 4100, length: 3600 }));
      this.ui.message = good ? `فتحت «${this.nameOf(good.json)}».` : 'مفيش مشروع سليم — فتحت مشروع جديد.';
      await this.saveNow();
      return true;
    } catch (e) {
      this.ui.message = 'الرجوع فشل: ' + (e instanceof Error ? e.message : String(e));
      this.emit();
      return false;
    }
  }

  async saveNow(): Promise<void> {
    if (!this.db) return;
    const p = this.history.present;
    try {
      const updated = Date.now();
      const json = serializeProject(p);
      // The state that is about to be replaced, read before the write: it becomes the one-step-back row.
      const before = (await this.db.get('projects', p.id)) as { json?: string } | undefined;
      await this.db.put('projects', { id: p.id, json, updated });
      await this.db.put('meta', p.id, 'current');
      await this.pushVersion(p.id, json, updated, before?.json ?? null);
      const i = this.projects.findIndex((m) => m.id === p.id);
      const meta = { id: p.id, name: p.name, updated };
      if (i >= 0) this.projects[i] = meta; else this.projects.push(meta);
      this.saveState = 'saved';
    } catch (e) {
      this.saveState = 'error';
      this.ui.message = 'Save failed: ' + (e instanceof Error ? e.message : String(e));
    }
    this.emit();
  }
  /**
   * Keep the ring for this project. Called from saveNow, so it follows the work with no button to press. What it
   * writes is decided by `versionPlan`: one row that always holds the state before this save, and snapshots spaced
   * at least three minutes apart (or at once, when the change is big enough to be worth keeping).
   */
  private async pushVersion(projectId: string, json: string, ts: number, prevJson: string | null): Promise<void> {
    if (!this.db) return;
    try {
      const all = (await this.db.getAll('versions')) as VersionRow[];
      const mine = all.filter((r) => r.projectId === projectId);
      const plan = versionPlan({ projectId, rows: mine, prevJson, newJson: json, ts });
      for (const row of plan.put) await this.db.put('versions', row);
      for (const key of plan.del) await this.db.delete('versions', key);
    } catch { /* a version ring that cannot be written must not stop the save */ }
  }

  /** The versions kept for the open project, newest first. */
  async versions(): Promise<VersionRow[]> {
    if (!this.db) return [];
    const id = this.history.present.id;
    const all = (await this.db.getAll('versions')) as VersionRow[];
    const mine = all.filter((r) => r.projectId === id);
    // The one-step-back row first, then the snapshots newest first: that is the order the list shows.
    return [...mine.filter(isPrev), ...mine.filter((r) => !isPrev(r)).sort((a, b) => b.ts - a.ts)];
  }

  /** Roll the open project back to one of its kept versions. */
  async restoreVersion(key: string): Promise<void> {
    const row = (await this.db?.get('versions', key)) as VersionRow | undefined;
    if (row) await this.openProject(deserializeProject(row.json));
  }

  /** What the app is using on the device, in bytes, for the storage line in the export tab. */
  async storageBytes(): Promise<number | null> {
    try {
      const est = await navigator.storage?.estimate?.();
      return typeof est?.usage === 'number' ? est.usage : null;
    } catch { return null; }
  }

  async setLang(lang: Lang): Promise<void> {
    this.ui.lang = lang;
    await this.db?.put('meta', lang, 'lang');
    this.emit();
  }

  /** Open any project (user file, new, sample) through one path: save the outgoing one, switch, save. */
  async openProject(p: Project): Promise<void> {
    await this.saveNow();
    this.history = new History(p);
    this.draft = null;
    this.ui = { ...this.ui, selUnit: null, selOpening: null, selWall: null, message: '', sheet: null };
    // A file that comes in with a corner the app cannot build opens anyway and names the corner: an import that
    // says «الركنة دي مقاسها غلط» is a file he can repair, a file that takes the screen down is not.
    const bad = this.badCorners(this.history.present);
    if (bad.size) this.ui.message = [...bad.values()].join(' · ');
    await this.saveNow();
  }
  async openById(id: string): Promise<void> {
    const r = (await this.db?.get('projects', id)) as { json: string } | undefined;
    if (r) await this.openProject(deserializeProject(r.json));
  }
  /** A brand-new project: empty room, no units, and a name that is not already in the list. */
  async newBlank(name: string): Promise<void> {
    const base = name.trim() || 'مطبخ';
    let unique = base;
    for (let i = 2; this.projects.some((m) => m.name === unique); i++) unique = `${base} ${i}`;
    await this.openProject(createProject({ name: unique, width: 4100, length: 3600 }));
  }
  async duplicate(): Promise<void> {
    const p = this.history.present;
    await this.openProject({ ...p, id: newId('prj'), name: p.name + ' (copy)' });
  }
  async remove(id: string): Promise<void> {
    await this.db?.delete('projects', id);
    this.projects = this.projects.filter((m) => m.id !== id);
    if (id === this.history.present.id) {
      const next = this.projects[0];
      if (next) await this.openById(next.id); else await this.newBlank('مطبخ');
    }
    this.emit();
  }
  async importText(text: string): Promise<void> {
    const p = deserializeProject(text);
    await this.openProject({ ...p, id: this.projects.some((m) => m.id === p.id) ? newId('prj') : p.id });
  }
}
